#!/usr/bin/env node
/**
 * Meetrix – Secure Password Provisioning CLI
 * ─────────────────────────────────────────
 * Provisions a scrypt password hash for an existing user account.
 * Reuses the production hashPassword() implementation from src/lib/password.ts.
 *
 * Usage (interactive – recommended):
 *   node scripts/set-password.mjs --email user@example.com
 *
 * Usage (piped – for automation):
 *   echo "MyStr0ngPassw0rd!" | node scripts/set-password.mjs --email user@example.com
 *
 * Safety guarantees:
 *   - Never stores plaintext passwords
 *   - Refuses to overwrite an existing valid hash without --force
 *   - Requires password ≥ 6 characters
 *   - Revokes all existing sessions after provisioning
 *   - Ensures the user has at least one UserOrganization membership
 *   - Does NOT introduce defaults, bypasses, or demo credentials
 */

import { createInterface } from 'node:readline';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

// ── Inline scrypt implementation (mirrors src/lib/password.ts exactly) ──────
const SCRYPT_OPTIONS = { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 };

function derive(password, salt) {
  return new Promise((resolve, reject) =>
    scrypt(password, salt, 32, SCRYPT_OPTIONS, (err, key) => (err ? reject(err) : resolve(key)))
  );
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return ['scrypt-v1', salt.toString('hex'), key.toString('hex')].join(':');
}

function isValidHash(stored) {
  return typeof stored === 'string' && /^scrypt-v1:[a-f0-9]{32}:[a-f0-9]{64}$/.test(stored);
}

// ── Argument parsing ─────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const getArg = (flag) => {
  const idx = args.indexOf(flag);
  return idx !== -1 ? args[idx + 1] : undefined;
};
const hasFlag = (flag) => args.includes(flag);

const emailArg = getArg('--email');
const force    = hasFlag('--force');
const help     = hasFlag('--help') || hasFlag('-h');

if (help || !emailArg) {
  console.log(`
  Meetrix Password Provisioning CLI
  ──────────────────────────────────
  node scripts/set-password.mjs --email <email> [--force]

  Options:
    --email <email>   Required. Email of the existing Meetrix account.
    --force           Overwrite an existing valid password hash (use with care).
    --help, -h        Show this help message.

  The script will securely prompt for the new password if stdin is a terminal,
  or read it from stdin if piped.
  `);
  process.exit(0);
}

const email = emailArg.trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('❌  Invalid email address format.');
  process.exit(1);
}

// ── Lazy-load Prisma (avoids import errors if Prisma is not generated) ───────
let PrismaClient;
try {
  ({ PrismaClient } = await import('@prisma/client'));
} catch {
  console.error('❌  Could not load @prisma/client. Run: npx prisma generate');
  process.exit(1);
}

const prisma = new PrismaClient();

// ── Look up the user ─────────────────────────────────────────────────────────
let user;
try {
  user = await prisma.user.findUnique({
    where: { email },
    include: {
      organizations: {
        orderBy: { organizationId: 'asc' },
        take: 1,
        include: { organization: { select: { id: true, name: true } } },
      },
    },
  });
} catch (err) {
  console.error('❌  Database error while looking up user:', err.message);
  await prisma.$disconnect();
  process.exit(1);
}

if (!user) {
  console.error(`❌  No user found with email: ${email}`);
  console.error('    Use the signup flow to create a new account.');
  await prisma.$disconnect();
  process.exit(1);
}

console.log(`\n  Found user: ${user.name ?? '(no name)'} <${user.email}>`);
console.log(`  User ID   : ${user.id}`);
console.log(`  Role      : ${user.role}`);

// Warn if hash already exists and --force was not provided
if (isValidHash(user.passwordHash) && !force) {
  console.error(`\n⚠️   This account already has a valid password hash.`);
  console.error(`    Pass --force to overwrite it deliberately.\n`);
  await prisma.$disconnect();
  process.exit(1);
}

if (isValidHash(user.passwordHash) && force) {
  console.warn(`\n⚠️   --force: overwriting existing password hash for ${email}`);
}

// ── Determine organization membership ────────────────────────────────────────
let orgId   = user.organizations[0]?.organizationId ?? null;
let orgName = user.organizations[0]?.organization?.name ?? null;

if (!orgId) {
  // User has no org membership – find any organisation to link them to
  // (In a real multi-tenant setup you'd prompt; here we pick the first one)
  const anyOrg = await prisma.organization.findFirst({ orderBy: { createdAt: 'asc' } });
  if (!anyOrg) {
    console.error('❌  No organisations exist in the database. Create one via signup first.');
    await prisma.$disconnect();
    process.exit(1);
  }
  orgId   = anyOrg.id;
  orgName = anyOrg.name;
  console.warn(`\n⚠️   No UserOrganization membership found for this user.`);
  console.warn(`    Will upsert membership in: "${orgName}" (${orgId})`);
}

console.log(`  Org       : ${orgName} (${orgId})\n`);

// ── Securely read password ───────────────────────────────────────────────────
let password;

if (process.stdin.isTTY) {
  // Interactive terminal: use readline with muted echo
  password = await new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout });

    // Mute echo
    process.stdout.write('  Enter new password (≥6 chars, hidden): ');
    process.stdin.setRawMode?.(true);

    let pwd = '';
    const onData = (char) => {
      const c = char.toString();
      if (c === '\r' || c === '\n') {
        process.stdin.setRawMode?.(false);
        process.stdout.write('\n');
        process.stdin.removeListener('data', onData);
        process.stdin.pause();
        resolve(pwd);
      } else if (c === '\u0003') {
        // Ctrl+C
        process.stdin.setRawMode?.(false);
        process.stdout.write('\n');
        console.log('  Cancelled.');
        process.exit(130);
      } else if (c === '\u007f' || c === '\b') {
        if (pwd.length > 0) pwd = pwd.slice(0, -1);
      } else {
        pwd += c;
      }
    };

    process.stdin.setEncoding('utf8');
    process.stdin.on('data', onData);
    process.stdin.resume();
  });

  // Confirm
  const confirm = await new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    process.stdout.write('  Confirm password                      : ');
    process.stdin.setRawMode?.(true);

    let pwd = '';
    const onData = (char) => {
      const c = char.toString();
      if (c === '\r' || c === '\n') {
        process.stdin.setRawMode?.(false);
        process.stdout.write('\n');
        process.stdin.removeListener('data', onData);
        process.stdin.pause();
        resolve(pwd);
      } else if (c === '\u0003') {
        process.stdin.setRawMode?.(false);
        process.stdout.write('\n');
        console.log('  Cancelled.');
        process.exit(130);
      } else if (c === '\u007f' || c === '\b') {
        if (pwd.length > 0) pwd = pwd.slice(0, -1);
      } else {
        pwd += c;
      }
    };
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', onData);
    process.stdin.resume();
  });

  if (password !== confirm) {
    console.error('\n❌  Passwords do not match. No changes made.');
    await prisma.$disconnect();
    process.exit(1);
  }
} else {
  // Piped/non-interactive: read from stdin
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  password = Buffer.concat(chunks.map(c => Buffer.isBuffer(c) ? c : Buffer.from(c))).toString('utf8').replace(/\r?\n$/, '');
}

// ── Validate password strength ───────────────────────────────────────────────
if (password.length < 6) {
  console.error('❌  Password must be at least 6 characters long.');
  await prisma.$disconnect();
  process.exit(1);
}
if (password.length > 256) {
  console.error('❌  Password must not exceed 256 characters.');
  await prisma.$disconnect();
  process.exit(1);
}

// ── Hash and persist ─────────────────────────────────────────────────────────
console.log('\n  Hashing password with scrypt (this takes a moment)...');
let passwordHash;
try {
  passwordHash = await hashPassword(password);
} catch (err) {
  console.error('❌  Password hashing failed:', err.message);
  await prisma.$disconnect();
  process.exit(1);
}

try {
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { email },
      data: { passwordHash },
    });

    const membership = await tx.userOrganization.upsert({
      where: { userId_organizationId: { userId: updated.id, organizationId: orgId } },
      create: { userId: updated.id, organizationId: orgId, role: updated.role === 'ADMIN' ? 'ADMIN' : 'MEMBER' },
      update: {},
    });

    // Revoke all existing sessions so the user must log in fresh
    const revoked = await tx.workspaceSession.deleteMany({ where: { userId: updated.id } });

    return { updated, membership, revoked };
  });

  console.log(`\n  ✅  Password provisioned for: ${result.updated.email}`);
  console.log(`  ✅  Org membership confirmed : ${orgName} (role: ${result.membership.role})`);
  console.log(`  ✅  Sessions revoked         : ${result.revoked.count}`);
  console.log(`\n  The user can now sign in at /login with their email and new password.\n`);
} catch (err) {
  if (err.code === 'P2025') {
    console.error(`❌  User not found during update (was the account deleted concurrently?)`);
  } else {
    console.error('❌  Database transaction failed:', err.message);
  }
  await prisma.$disconnect();
  process.exit(1);
} finally {
  await prisma.$disconnect();
}
