import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { MOCK_ACTION_ITEMS, MOCK_DECISIONS, MOCK_MEETINGS } from '@/lib/mockData';

export async function GET() {
  const session = (await cookies()).get('session_user')?.value;
  if (!session) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });

  let email: string;
  try {
    const value: unknown = JSON.parse(session);
    if (!value || typeof value !== 'object' || !('email' in value) || typeof value.email !== 'string') throw new Error();
    email = value.email;
  } catch {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  if (email.includes('guest')) {
    return NextResponse.json({
      meetings: MOCK_MEETINGS.map(m => ({ ...m, createdAt: m.scheduledAt })),
      decisions: MOCK_DECISIONS,
      tasks: MOCK_ACTION_ITEMS,
      preview: true,
    });
  }

  try {
    const [meetings, decisions, tasks, user] = await prisma.$transaction([
      prisma.meeting.findMany({ select: { id: true, title: true, status: true, createdAt: true, scheduledAt: true } }),
      prisma.decision.findMany({ select: { id: true, title: true, status: true, createdAt: true } }),
      prisma.actionItem.findMany({ select: { id: true, title: true, status: true, createdAt: true, dueDate: true, assigneeId: true, owner: { select: { userId: true } } } }),
      prisma.user.findUnique({ where: { email }, select: { id: true } }),
    ]);
    return NextResponse.json({ meetings, decisions, tasks, userId: user?.id, preview: false });
  } catch (error) {
    console.error('[API GET /api/dashboard]', error);
    return NextResponse.json({ error: 'Workspace data is unavailable' }, { status: 500 });
  }
}
