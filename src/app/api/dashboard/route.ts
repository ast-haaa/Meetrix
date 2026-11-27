import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { readWorkspaceSession } from '@/lib/workspaceSession';

export async function GET() {
  const session = readWorkspaceSession((await cookies()).get('session_user')?.value);
  if (!session) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });

  try {
    const [meetings, decisions, tasks, user] = await prisma.$transaction([
      prisma.meeting.findMany({ select: { id: true, title: true, status: true, createdAt: true, scheduledAt: true } }),
      prisma.decision.findMany({ select: { id: true, title: true, status: true, createdAt: true } }),
      prisma.actionItem.findMany({ select: { id: true, title: true, status: true, createdAt: true, dueDate: true, assigneeId: true, owner: { select: { userId: true } } } }),
      prisma.user.findUnique({ where: { email: session.email }, select: { id: true } }),
    ]);
    return NextResponse.json({ meetings, decisions, tasks, userId: user?.id });
  } catch (error) {
    console.error('[API GET /api/dashboard]', error);
    return NextResponse.json({ error: 'Workspace data is unavailable' }, { status: 500 });
  }
}
