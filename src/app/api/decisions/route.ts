import { getWorkspaceSession } from '@/lib/workspaceSession';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { CreateDecisionSchema } from '@/lib/validations';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status');
    const projectId = searchParams.get('projectId');
    const originMeetingId = searchParams.get('originMeetingId');

    const where: import('@prisma/client').Prisma.DecisionWhereInput = { originMeeting: { organizationId } };
    if (status) where.status = status;
    if (projectId) where.projectId = projectId;
    if (originMeetingId) where.originMeetingId = originMeetingId;

    const decisions = await prisma.decision.findMany({
      where,
      include: {
        originMeeting: { select: { title: true } },
        actionItems: { where: { meeting: { organizationId } } },
        followThroughs: { where: { reviewMeeting: { organizationId } },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

return NextResponse.json({ decisions, count: decisions.length, isMock: false }, { status: 200 });
  } catch (error) {
    console.warn('[API GET /api/decisions] Database fetch fallback:', error);
    return NextResponse.json({ error: 'Workspace data is unavailable' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;
  try {
    const body = await req.json();
    const validation = CreateDecisionSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { originMeetingId, projectId, title, context, rationale, status, impactScore } = validation.data;

    // Check origin meeting exists
    const meeting = await prisma.meeting.findUnique({ where: { id: originMeetingId, organizationId } });
    if (!meeting) {
      return NextResponse.json(
        { error: `Origin meeting with ID "${originMeetingId}" does not exist` },
        { status: 404 }
      );
    }

    if (projectId && !await prisma.project.findFirst({ where: { id: projectId, organizationId } })) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }
    const decision = await prisma.decision.create({
      data: {
        originMeetingId,
        projectId: projectId || meeting.projectId,
        title,
        context,
        rationale,
        status,
        impactScore,
      },
    });

    return NextResponse.json({ success: true, decision }, { status: 201 });
  } catch (error) {
    console.error('[API POST /api/decisions] Creation error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
