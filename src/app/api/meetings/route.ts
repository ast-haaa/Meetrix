import { getWorkspaceSession } from '@/lib/workspaceSession';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { CreateMeetingSchema } from '@/lib/validations';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status');
    const projectId = searchParams.get('projectId');

    const where: import('@prisma/client').Prisma.MeetingWhereInput = { organizationId };
    if (status) where.status = status;
    if (projectId) where.projectId = projectId;

    const meetings = await prisma.meeting.findMany({
      where,
      include: {
        speakers: { include: { owner: true } },
        decisions: true,
        actionItems: true,
        transcriptUtterances: {
          orderBy: { sequence: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

return NextResponse.json({ meetings, count: meetings.length, isMock: false }, { status: 200 });
  } catch (error) {
    console.warn('[API GET /api/meetings] Error fetching meetings:', error);
    return NextResponse.json({ error: 'Workspace data is unavailable' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;
  try {
    const body = await req.json();
    const validation = CreateMeetingSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Invalid input parameters', details: validation.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { title, description, projectId, scheduledAt, durationSeconds, audioUrl } = validation.data;

    if (projectId && !await prisma.project.findFirst({ where: { id: projectId, organizationId } })) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }
    const meeting = await prisma.meeting.create({
      data: {
        title,
        description,
        organizationId,
        projectId,
        scheduledAt: scheduledAt ? new Date(scheduledAt) : new Date(),
        durationSeconds: durationSeconds || 0,
        audioUrl,
        status: 'UPLOADING',
      },
    });

    return NextResponse.json({ success: true, meeting }, { status: 201 });
  } catch (error) {
    console.error('[API POST /api/meetings] Failed to create meeting:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
