import { getWorkspaceSession } from '@/lib/workspaceSession';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';

export async function POST(req: NextRequest) {
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;
  try {
    const body = await req.json();
    const title = body.title?.trim() || `Live Meeting (${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })})`;
    const description = body.description?.trim() || 'Real-time live audio recording session';

    // Create Meeting record with status RECORDING
    const meeting = await prisma.meeting.create({
      data: {
        title,
        description,
        organizationId,
        status: 'RECORDING',
      },
    });

    return NextResponse.json({
      success: true,
      meetingId: meeting.id,
      meeting,
    }, { status: 201 });
  } catch (error) {
    console.error('[API POST /api/meetings/live/start] Error:', error);
    return NextResponse.json({ error: 'Failed to start live meeting session' }, { status: 500 });
  }
}
