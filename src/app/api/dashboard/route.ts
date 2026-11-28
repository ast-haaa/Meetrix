import { getWorkspaceSession } from '@/lib/workspaceSession';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';

export async function GET() {
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;

  try {
    const [meetings, decisions, tasks, user] = await prisma.$transaction([
      prisma.meeting.findMany({ where: { organizationId }, select: { id: true, title: true, status: true, createdAt: true, scheduledAt: true } }),
      prisma.decision.findMany({ where: { originMeeting: { organizationId } }, select: { id: true, title: true, status: true, createdAt: true } }),
      prisma.actionItem.findMany({ where: { meeting: { organizationId } }, select: { id: true, title: true, status: true, createdAt: true, dueDate: true, assigneeId: true, owner: { select: { userId: true } } } }),
      prisma.user.findUnique({ where: { id: workspace.id }, select: { id: true } }),
    ]);
    return NextResponse.json({ meetings, decisions, tasks, userId: user?.id });
  } catch (error) {
    console.error('[API GET /api/dashboard]', error);
    return NextResponse.json({ error: 'Workspace data is unavailable' }, { status: 500 });
  }
}
