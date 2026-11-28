import { getWorkspaceSession } from '@/lib/workspaceSession';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { UpdateDecisionSchema } from '@/lib/validations';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { organizationId } = workspace;
  try {
    const { id } = await params;

    const decision = await prisma.decision.findUnique({
      where: { id, originMeeting: { organizationId } },
      include: {
        originMeeting: true,
        actionItems: { where: { meeting: { organizationId } } },
        followThroughs: { where: { reviewMeeting: { organizationId } },
          include: { reviewMeeting: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!decision) return NextResponse.json({ error: 'Decision not found' }, { status: 404 });

    return NextResponse.json({ decision, isMock: false }, { status: 200 });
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

    const validation = UpdateDecisionSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        { error: 'Invalid update payload', details: validation.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const existing = await prisma.decision.findUnique({ where: { id, originMeeting: { organizationId } } });
    if (!existing) return NextResponse.json({ error: 'Decision not found' }, { status: 404 });

    const updated = await prisma.decision.update({
      where: { id, originMeeting: { organizationId } },
      data: validation.data,
    });

    return NextResponse.json({ success: true, decision: updated }, { status: 200 });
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

    const existing = await prisma.decision.findUnique({ where: { id, originMeeting: { organizationId } } });
    if (!existing) return NextResponse.json({ error: 'Decision not found' }, { status: 404 });

    await prisma.decision.delete({ where: { id, originMeeting: { organizationId } } });
    return NextResponse.json({ success: true, message: `Decision ${id} deleted` }, { status: 200 });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
