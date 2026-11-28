import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { hashPassword, verifyPassword } from '@/lib/password';
import { createWorkspaceSession, retiredGuestEmail, revokeWorkspaceSession, sessionCookieOptions, sessionMaxAge, workspaceCookie } from '@/lib/workspaceSession';

const credentials = z.object({
  email: z.email().trim().max(254).transform(value => value.toLowerCase()),
  password: z.string().min(1).max(256),
  name: z.string().trim().max(120).optional(),
  mode: z.enum(['signin', 'signup']).default('signin'),
});

export async function POST(request: NextRequest) {
  const parsed = credentials.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid email or password' }, { status: 400 });
  const { email, password, name, mode } = parsed.data;
  if (email === retiredGuestEmail) return NextResponse.json({ error: 'Sign in with your own Meetrix account.' }, { status: 403 });

  try {
    if (mode === 'signup') {
      if (password.length < 6) return NextResponse.json({ error: 'Use a password of at least 6 characters.' }, { status: 400 });
      const passwordHash = await hashPassword(password);
      const displayName = name || email.split('@')[0];
      await prisma.$transaction(async tx => {
        const organization = await tx.organization.create({ data: { name: 'Meetrix Workspace', slug: randomUUID() } });
        const user = await tx.user.create({ data: { email, name: displayName, passwordHash } });
        await tx.userOrganization.create({ data: { userId: user.id, organizationId: organization.id } });
        await tx.owner.create({ data: { userId: user.id, organizationId: organization.id, name: displayName, email } });
      });
    }
    const user = await prisma.user.findUnique({ where: { email }, include: { organizations: { orderBy: { organizationId: 'asc' }, take: 1 } } });

    // Specific, non-leaking error for accounts whose password was never set (null hash after migration)
    if (user && user.passwordHash === null && mode === 'signin') {
      return NextResponse.json({ error: 'Your account password has not been set. Please contact your administrator to provision access.' }, { status: 401 });
    }

    if (!user || !user.organizations[0] || !await verifyPassword(password, user?.passwordHash)) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    const membership = user.organizations[0];
    await revokeWorkspaceSession(request.cookies.get(workspaceCookie)?.value);
    const token = await createWorkspaceSession(user.id, membership.organizationId);
    const role = membership.role.toLowerCase();
    const response = NextResponse.json({ success: true, user: { id: user.id, email, name: user.name, role },
      redirectUrl: role === 'admin' ? '/admin/dashboard' : '/dashboard' });
    response.cookies.set(workspaceCookie, token, { ...sessionCookieOptions(request), maxAge: sessionMaxAge });
    return response;
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
      return NextResponse.json({ error: 'Could not register this account.' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Authentication is unavailable.' }, { status: 503 });
  }
}
