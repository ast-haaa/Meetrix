import { adminDenied, getAdmin } from '@/lib/adminSession';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getAdmin();
    if (!admin) return adminDenied();
    const { id } = await params;

    // Check if meeting exists
    const existingMeeting = await prisma.meeting.findUnique({
      where: { id, organizationId: admin.organizationId },
    });

    if (!existingMeeting) {
      return NextResponse.json({ error: 'Meeting not found in database' }, { status: 404 });
    }

    // Delete meeting with cascading deletes on related tables
    await prisma.$transaction([
      prisma.meeting.delete({ where: { id, organizationId: admin.organizationId } }),
      prisma.adminAuditLog.create({
        data: {
          organizationId: admin.organizationId,
          adminName: admin.name || admin.email,
          action: 'DELETE_MEETING',
          targetResource: existingMeeting.title,
          details: 'Deleted the meeting and its related records.',
        },
      }),
    ]);

    console.log(`[API DELETE /api/admin/meetings/${id}] Real database deletion completed.`);

    return NextResponse.json({
      success: true,
      message: `Meeting "${existingMeeting.title}" and all related decisions/action items deleted from database.`,
      deletedMeetingId: id,
    });
  } catch (error) {
    console.error('[API DELETE /api/admin/meetings/[id]] Error:', error);
    return NextResponse.json({ error: 'Failed to delete meeting from database' }, { status: 500 });
  }
}
