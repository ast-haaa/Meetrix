import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';

const taskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  ownerId: z.string().min(1).optional(),
  ownerName: z.string().trim().min(1).max(120).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
  dueDate: z.iso.date().optional(),
  notes: z.string().trim().max(4000).optional(),
}).refine(task => task.ownerId || task.ownerName, 'An assignee is required');

const scheduleSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(4000).default(''),
  team: z.string().trim().min(1).max(120).default('Engineering'),
  scheduledAt: z.iso.datetime({ offset: true }).optional(),
  durationMinutes: z.number().int().min(1).max(600).default(45),
  locationOrLink: z.string().trim().max(500).default(''),
  tasks: z.array(taskSchema).max(50).default([]),
});

function sessionRole(request: NextRequest) {
  const session = request.cookies.get('session_user')?.value;
  if (!session) return null;
  try {
    const user = JSON.parse(session);
    if (typeof user.email !== 'string' || !user.email) return null;
    return user.role === 'guest' || user.email.includes('guest') ? 'guest' : 'member';
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const role = sessionRole(request);
  if (!role) return NextResponse.json({ error: 'Sign in to schedule a meeting.' }, { status: 401 });
  if (role === 'guest') return NextResponse.json({ owners: [] });
  try {
    const organization = await prisma.organization.findFirst({ select: { id: true } });
    const owners = organization ? await prisma.owner.findMany({
      where: { organizationId: organization.id },
      select: { id: true, name: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    }) : [];
    return NextResponse.json({ owners });
  } catch (cause) {
    console.error('Could not load scheduling assignees', cause);
    return NextResponse.json({ error: 'Could not load workspace owners.' }, { status: 500 });
  }
}

class UnknownAssigneeError extends Error {}

export async function POST(request: NextRequest) {
  const role = sessionRole(request);
  if (!role) return NextResponse.json({ error: 'Sign in to schedule a meeting.' }, { status: 401 });
  if (role === 'guest') return NextResponse.json({
    code: 'GUEST_READ_ONLY', error: 'Guest mode is view-only. Sign in to schedule a meeting.',
  }, { status: 403 });

  const parsed = scheduleSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Check the meeting details and task assignments.' }, { status: 400 });
  }
  const { title, team, description, scheduledAt, durationMinutes, locationOrLink, tasks } = parsed.data;
  const start = scheduledAt ? new Date(scheduledAt) : new Date(Date.now() + 2 * 60 * 60_000);

  try {
    const meeting = await prisma.$transaction(async tx => {
      const organization = await tx.organization.findFirst() ?? await tx.organization.upsert({
        where: { slug: 'meetrix-workspace' },
        update: {},
        create: { name: 'Meetrix Workspace', slug: 'meetrix-workspace' },
      });
      const created = await tx.meeting.create({
        data: {
          title,
          description: [description, 'Team: ' + team, 'Location: ' + (locationOrLink || 'Meetrix Live Room')].filter(Boolean).join('\n\n'),
          scheduledAt: start, durationSeconds: durationMinutes * 60, organizationId: organization.id, status: 'SCHEDULED',
        },
      });

      for (const task of tasks) {
        let owner;
        if (task.ownerId) {
          owner = await tx.owner.findFirst({ where: { id: task.ownerId, organizationId: organization.id } });
          if (!owner) throw new UnknownAssigneeError();
        } else {
          const name = task.ownerName!;
          owner = await tx.owner.findFirst({ where: { name, organizationId: organization.id } }) ??
            await tx.owner.create({ data: { name, organizationId: organization.id } });
        }
        const decision = await tx.decision.create({
          data: {
            originMeetingId: created.id, title: 'Work Allotment: ' + task.title, status: 'ACTIVE',
            context: 'Assigned to ' + owner.name + ' during "' + title + '". ' + (task.notes ?? ''),
            impactScore: task.priority === 'URGENT' ? 5 : task.priority === 'HIGH' ? 4 : 3,
          },
        });
        const defaultDue = new Date(+start + 4 * 86_400_000);
        await tx.actionItem.create({
          data: {
            meetingId: created.id, decisionId: decision.id, ownerId: owner.id, assigneeId: owner.userId, title: task.title,
            description: task.notes || undefined, priority: task.priority, status: 'OPEN',
            dueDate: task.dueDate ? new Date(task.dueDate) : defaultDue,
          },
        });
      }
      return created;
    }, { timeout: 15000 });

    return NextResponse.json({
      success: true, meetingId: meeting.id, meeting, tasksCreated: tasks.length,
      message: 'Meeting scheduled successfully.',
    }, { status: 201 });
  } catch (cause) {
    if (cause instanceof UnknownAssigneeError) {
      return NextResponse.json({ error: 'A selected assignee is no longer available. Reload the form and choose another owner.' }, { status: 400 });
    }
    console.error('Could not schedule meeting', cause);
    return NextResponse.json({ error: 'The meeting could not be saved. Please try again.' }, { status: 500 });
  }
}
