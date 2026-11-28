import { getWorkspaceSession } from '@/lib/workspaceSession';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { UpdateActionItemSchema } from '@/lib/validations';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;
  try {
    const { id } = await params;

    const item = await prisma.actionItem.findUnique({
      where: { id, meeting: { organizationId } },
      include: {
        meeting: true,
        decision: true,
        assignee: { select: { id: true, name: true, email: true } },
        owner: true,
      },
    });

    if (!item) return NextResponse.json({ error: 'Action item not found' }, { status: 404 });

    return NextResponse.json({ actionItem: item, isMock: false }, { status: 200 });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;
  try {
    const { id } = await params;
    const body = await req.json();

    const validation = UpdateActionItemSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        { error: 'Invalid update payload', details: validation.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const existing = await prisma.actionItem.findUnique({ where: { id, meeting: { organizationId } } });
    if (!existing) return NextResponse.json({ error: 'Action item not found' }, { status: 404 });

    const data: any = { ...validation.data };
    if (data.dueDate) data.dueDate = new Date(data.dueDate);

    const { assigneeId: requestedAssignee, ownerId: requestedOwner } = validation.data;
    if ((requestedAssignee && !await prisma.userOrganization.findUnique({
      where: { userId_organizationId: { userId: requestedAssignee, organizationId } },
    })) || (requestedOwner && !await prisma.owner.findFirst({ where: { id: requestedOwner, organizationId } }))) {
      return NextResponse.json({ error: 'Assignee not found' }, { status: 404 });
    }
    const updated = await prisma.actionItem.update({
      where: { id, meeting: { organizationId } },
      data,
    });

    return NextResponse.json({ success: true, actionItem: updated }, { status: 200 });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;
  try {
    const { id } = await params;

    const existing = await prisma.actionItem.findUnique({ where: { id, meeting: { organizationId } } });
    if (!existing) return NextResponse.json({ error: 'Action item not found' }, { status: 404 });

    await prisma.actionItem.delete({ where: { id, meeting: { organizationId } } });
    return NextResponse.json({ success: true, message: `Action item ${id} deleted` }, { status: 200 });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
