import { adminDenied, getAdmin } from '@/lib/adminSession';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const admin = await getAdmin();
    if (!admin) return adminDenied();
    const logs = await prisma.adminAuditLog.findMany({
      where: { organizationId: admin.organizationId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return NextResponse.json({
      success: true,
      logs: logs.map((l) => ({
        id: l.id,
        adminName: l.adminName,
        action: l.action,
        targetResource: l.targetResource,
        details: l.details,
        createdAt: l.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('[API GET /api/admin/logs] Error:', error);
    return NextResponse.json({ error: 'Failed to fetch admin audit logs' }, { status: 500 });
  }
}
