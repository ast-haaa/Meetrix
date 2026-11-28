import { NextResponse } from 'next/server';
import { adminDenied, getAdmin } from '@/lib/adminSession';
import { prisma } from '@/lib/db/prisma';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const admin = await getAdmin();
    if (!admin) return adminDenied();
    const [users, meetings, decisions, integrations] = await Promise.all([
      prisma.user.findMany({ where: { organizations: { some: { organizationId: admin.organizationId } } }, select: { id: true, name: true, email: true, role: true, createdAt: true }, orderBy: { createdAt: 'desc' } }),
      prisma.meeting.findMany({ where: { organizationId: admin.organizationId }, select: { id: true, title: true, status: true, processingError: true, durationSeconds: true, createdAt: true }, orderBy: { createdAt: 'desc' } }),
      prisma.decision.findMany({ where: { originMeeting: { organizationId: admin.organizationId } }, select: { id: true, title: true, originMeeting: { select: { title: true } } }, orderBy: { createdAt: 'desc' } }),
      prisma.integrationSetting.groupBy({ where: { organizationId: admin.organizationId }, by: ['provider', 'enabled'], _count: true, orderBy: { provider: 'asc' } }),
    ]);

    return NextResponse.json({ success: true, users, meetings, decisions, integrations });
  } catch (error) {
    console.error('[API GET /api/admin/stats]', error);
    return NextResponse.json({ error: 'Failed to fetch admin stats' }, { status: 500 });
  }
}
