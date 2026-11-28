import { readFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/lib/password.ts';

const [, , email, organizationId, role] = process.argv;
const datasourceUrl = process.env.MEETRIX_DATABASE_URL;
if (!datasourceUrl || !email || !organizationId || !['MEMBER', 'ADMIN'].includes(role)) {
  throw new Error('Set MEETRIX_DATABASE_URL and supply the verified user email, organization ID and role.');
}
if (process.stdin.isTTY) throw new Error('Provide the new password through private standard input.');
const password = readFileSync(0, 'utf8').replace(/\r?\n$/, '');
if (password.length < 12 || password.length > 256) throw new Error('Password must be 12–256 characters.');
const prisma = new PrismaClient({ datasourceUrl });
try {
  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async tx => {
    const user = await tx.user.update({ where: { email: email.trim().toLowerCase() }, data: { passwordHash } });
    await tx.userOrganization.upsert({
      where: { userId_organizationId: { userId: user.id, organizationId } },
      create: { userId: user.id, organizationId, role },
      update: { role },
    });
    await tx.workspaceSession.deleteMany({ where: { userId: user.id } });
  });
  console.log('Credential provisioned and existing sessions revoked.');
} finally {
  await prisma.$disconnect();
}
