import { NextResponse } from 'next/server';
import { getWorkspaceSession } from '@/lib/workspaceSession';
import { prisma } from '@/lib/db/prisma';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const name = session.name || session.email.split('@')[0];
  return NextResponse.json({ user: {
    id: session.id, name, email: session.email, role: session.role, initials: name[0].toUpperCase(),
    organization: session.organization,
  } });
}

export async function PUT(request: Request) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (typeof body?.name !== 'string' || !body.name.trim() || body.name.trim().length > 120) {
    return NextResponse.json({ error: 'Enter a name of up to 120 characters' }, { status: 400 });
  }
  await prisma.user.update({ where: { id: session.id }, data: { name: body.name.trim() } });
  return NextResponse.json({ success: true, message: 'Profile updated successfully' });
}
