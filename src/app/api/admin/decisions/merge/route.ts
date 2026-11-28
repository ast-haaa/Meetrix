import { adminDenied, getAdmin } from '@/lib/adminSession';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { z } from 'zod';

const MergeDecisionSchema = z.object({
  primaryDecisionId: z.string().min(1, 'Primary decision ID is required'),
  secondaryDecisionId: z.string().min(1, 'Secondary decision ID is required'),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await getAdmin();
    if (!admin) return adminDenied();
    const body = await req.json();
    const validation = MergeDecisionSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json({ error: 'Invalid merge parameters', details: validation.error.flatten() }, { status: 400 });
    }

    const { primaryDecisionId, secondaryDecisionId } = validation.data;

    if (primaryDecisionId === secondaryDecisionId) {
      return NextResponse.json({ error: 'Select two different decisions' }, { status: 400 });
    }

    const merged = await prisma.$transaction(async (tx) => {
      const primary = await tx.decision.findUnique({ where: { id: primaryDecisionId, originMeeting: { organizationId: admin.organizationId } } });
      const secondary = await tx.decision.findUnique({ where: { id: secondaryDecisionId, originMeeting: { organizationId: admin.organizationId } } });
      if (!primary || !secondary) return null;

      const existingReviews = await tx.followThroughTracking.findMany({
        where: { decisionId: primaryDecisionId, reviewMeeting: { organizationId: admin.organizationId } },
        select: { reviewMeetingId: true },
      });
      await tx.followThroughTracking.updateMany({
        where: { decisionId: secondaryDecisionId, reviewMeeting: { organizationId: admin.organizationId }, reviewMeetingId: { notIn: existingReviews.map(review => review.reviewMeetingId) } },
        data: { decisionId: primaryDecisionId },
      });
      await tx.actionItem.updateMany({
        where: { decisionId: secondaryDecisionId, meeting: { organizationId: admin.organizationId } },
        data: { decisionId: primaryDecisionId },
      });
      await tx.decision.delete({ where: { id: secondaryDecisionId, originMeeting: { organizationId: admin.organizationId } } });
      await tx.adminAuditLog.create({
        data: {
          organizationId: admin.organizationId,
          adminName: admin.name || admin.email,
          action: 'MERGE_DECISION',
          targetResource: primary.title,
          details: 'Merged "' + secondary.title + '" into "' + primary.title + '". Existing primary reviews were retained when both decisions had a review for the same meeting.',
        },
      });
      return { primary, secondary };
    });

    if (!merged) {
      return NextResponse.json({ error: 'One or both decisions were not found in database' }, { status: 404 });
    }
    const { primary, secondary } = merged;

    return NextResponse.json({
      success: true,
      message: `Successfully merged "${secondary.title}" into "${primary.title}".`,
      primaryDecision: primary,
    });
  } catch (error) {
    console.error('[API POST /api/admin/decisions/merge] Error:', error);
    return NextResponse.json({ error: 'Failed to merge decisions' }, { status: 500 });
  }
}
