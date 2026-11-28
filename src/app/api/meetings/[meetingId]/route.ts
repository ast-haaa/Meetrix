import { getWorkspaceSession } from '@/lib/workspaceSession';
import { adminDenied } from '@/lib/adminSession';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';

export async function GET(req: NextRequest, { params }: { params: Promise<{ meetingId: string }> }) {
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;
  try {
    const { meetingId } = await params;

    const meeting = await prisma.meeting.findUnique({
      where: { id: meetingId, organizationId },
      include: {
        speakers: { include: { owner: true } },
        transcriptUtterances: { orderBy: { sequence: 'asc' } },
        decisions: { include: { actionItems: { where: { meeting: { organizationId } } }, followThroughs: { where: { reviewMeeting: { organizationId } } } } },
        actionItems: true,
      },
    });

    if (!meeting) return NextResponse.json({ error: 'Meeting not found' }, { status: 404 });

    return NextResponse.json({ meeting, isMock: false }, { status: 200 });
  } catch (error) {
    console.error('[API GET /api/meetings/[meetingId]] Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ meetingId: string }> }) {
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;
  try {
    if (workspace.role !== 'admin') return adminDenied();
    const { meetingId } = await params;

    const existing = await prisma.meeting.findUnique({ where: { id: meetingId, organizationId } });
    if (!existing) return NextResponse.json({ error: 'Meeting not found' }, { status: 404 });

    await prisma.meeting.delete({ where: { id: meetingId, organizationId } });
    return NextResponse.json({ success: true, message: `Meeting ${meetingId} deleted` }, { status: 200 });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
