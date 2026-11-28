import { getWorkspaceSession } from '@/lib/workspaceSession';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;
  try {
    const { id: decisionId } = await params;

    const decision = await prisma.decision.findUnique({
      where: { id: decisionId, originMeeting: { organizationId } },
      include: {
        originMeeting: true,
        actionItems: { where: { meeting: { organizationId } }, include: { assignee: { select: { id: true, name: true, email: true } } } },
        followThroughs: { where: { reviewMeeting: { organizationId } },
          include: { reviewMeeting: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!decision) return NextResponse.json({ error: 'Decision not found' }, { status: 404 });

    return NextResponse.json(
      {
        decisionId: decision.id,
        title: decision.title,
        status: decision.status,
        impactScore: decision.impactScore,
        originMeeting: decision.originMeeting,
        actionItems: decision.actionItems,
        followThroughHistory: decision.followThroughs,
        isMock: false,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
