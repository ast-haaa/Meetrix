import { getWorkspaceSession } from '@/lib/workspaceSession';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { CreateActionItemSchema } from '@/lib/validations';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status');
    const priority = searchParams.get('priority');
    const meetingId = searchParams.get('meetingId');
    const decisionId = searchParams.get('decisionId');

    const where: import('@prisma/client').Prisma.ActionItemWhereInput = { meeting: { organizationId } };
    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (meetingId) where.meetingId = meetingId;
    if (decisionId) where.decisionId = decisionId;

    const actionItems = await prisma.actionItem.findMany({
      where,
      include: {
        meeting: { select: { title: true } },
        decision: { select: { title: true } },
        assignee: { select: { id: true, name: true, email: true } },
        owner: true,
      },
      orderBy: { createdAt: 'desc' },
    });

return NextResponse.json({ actionItems, count: actionItems.length, isMock: false }, { status: 200 });
  } catch (error) {
    console.warn('[API GET /api/action-items] Database query fallback:', error);
    return NextResponse.json({ error: 'Workspace data is unavailable' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;
  try {
    const body = await req.json();
    const validation = CreateActionItemSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Invalid action item input parameters', details: validation.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { meetingId, decisionId, assigneeId, ownerId, title, description, status, priority, dueDate } = validation.data;

    // Verify parent meeting exists
    const meeting = await prisma.meeting.findUnique({ where: { id: meetingId, organizationId } });
    if (!meeting) {
      return NextResponse.json({ error: `Meeting with ID "${meetingId}" not found` }, { status: 404 });
    }

    const { assigneeId: requestedAssignee, ownerId: requestedOwner } = validation.data;
    if ((requestedAssignee && !await prisma.userOrganization.findUnique({
      where: { userId_organizationId: { userId: requestedAssignee, organizationId } },
    })) || (requestedOwner && !await prisma.owner.findFirst({ where: { id: requestedOwner, organizationId } }))) {
      return NextResponse.json({ error: 'Assignee not found' }, { status: 404 });
    }
    if (decisionId && !await prisma.decision.findUnique({ where: { id: decisionId, originMeetingId: meetingId } })) {
      return NextResponse.json({ error: 'Decision not found' }, { status: 404 });
    }
    const actionItem = await prisma.actionItem.create({
      data: {
        meetingId,
        decisionId,
        assigneeId,
        ownerId,
        title,
        description,
        status,
        priority,
        dueDate: dueDate ? new Date(dueDate) : undefined,
      },
    });

    return NextResponse.json({ success: true, actionItem }, { status: 201 });
  } catch (error) {
    console.error('[API POST /api/action-items] Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
