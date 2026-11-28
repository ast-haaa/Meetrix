import { getWorkspaceSession } from '@/lib/workspaceSession';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';

export async function GET(req: NextRequest) {
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;
  try {
    const { searchParams } = new URL(req.url);
    const meetingId = searchParams.get('meetingId');

    if (!meetingId) {
      return NextResponse.json({ error: 'Missing meetingId parameter' }, { status: 400 });
    }

    if (!await prisma.meeting.findUnique({ where: { id: meetingId, organizationId }, select: { id: true } })) {
      return NextResponse.json({ error: 'Meeting not found' }, { status: 404 });
    }
    const utterances = await prisma.transcriptUtterance.findMany({
      where: { meetingId, meeting: { organizationId } },
      orderBy: { sequence: 'asc' },
      include: {
        speaker: {
          include: { owner: true },
        },
      },
    });

    const formattedUtterances = utterances.map((u: any) => ({
      id: u.id,
      speakerLabel: u.speaker?.speakerLabel || 'Speaker 0 (Priya)',
      speakerName: u.speaker?.owner?.name || u.speaker?.speakerLabel || 'Priya Sharma',
      startTime: u.startTime,
      endTime: u.endTime,
      sequence: u.sequence,
      text: u.text,
    }));

    return NextResponse.json({
      success: true,
      meetingId,
      utterances: formattedUtterances,
    }, { status: 200 });
  } catch (error) {
    console.error('[API GET /api/meetings/live/stream] Error:', error);
    return NextResponse.json({ error: 'Failed to fetch transcript stream' }, { status: 500 });
  }
}
