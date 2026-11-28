import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/db/prisma';

export const retiredGuestEmail = 'guest@meetrix.ai';
export const workspaceCookie = 'session_user';
export const sessionMaxAge = 7 * 24 * 60 * 60;

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const validToken = (token: string | undefined): token is string => Boolean(token && /^[A-Za-z0-9_-]{43}$/.test(token));

export function sessionCookieOptions(request: Request) {
  const url = new URL(request.url);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  return { httpOnly: true, path: '/', sameSite: 'lax' as const,
    secure: url.protocol === 'https:' || !loopback || process.env.MEETRIX_SECURE_COOKIES === 'true' };
}

export async function createWorkspaceSession(userId: string, organizationId: string) {
  const token = randomBytes(32).toString('base64url');
  await prisma.workspaceSession.create({ data: {
    tokenHash: hash(token), userId, organizationId, expiresAt: new Date(Date.now() + sessionMaxAge * 1000),
  } });
  return token;
}

export async function revokeWorkspaceSession(token?: string) {
  if (validToken(token)) await prisma.workspaceSession.deleteMany({ where: { tokenHash: hash(token) } });
}

export async function readWorkspaceSession(token?: string) {
  if (!validToken(token)) return null;
  const record = await prisma.workspaceSession.findFirst({
    where: { tokenHash: hash(token), expiresAt: { gt: new Date() } },
    select: { organizationId: true, user: { select: { id: true, email: true, name: true, passwordHash: true } } },
  });
  if (!record?.user.passwordHash || record.user.email === retiredGuestEmail) return null;
  const membership = await prisma.userOrganization.findUnique({
    where: { userId_organizationId: { userId: record.user.id, organizationId: record.organizationId } },
    select: { role: true, organization: { select: { name: true } } },
  });
  if (!membership) return null;
  return { id: record.user.id, email: record.user.email, name: record.user.name,
    organizationId: record.organizationId, organization: membership.organization.name, role: membership.role.toLowerCase() };
}

export async function getWorkspaceSession() {
  return readWorkspaceSession((await cookies()).get(workspaceCookie)?.value);
}
