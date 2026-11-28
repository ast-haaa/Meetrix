import { adminDenied, getAdmin } from '@/lib/adminSession';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { z } from 'zod';

const RevokeIntegrationSchema = z.object({
  provider: z.enum(['SLACK', 'JIRA', 'LINEAR']),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await getAdmin();
    if (!admin) return adminDenied();
    const body = await req.json();
    const validation = RevokeIntegrationSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json({ error: 'Invalid provider', details: validation.error.flatten() }, { status: 400 });
    }

    const { provider } = validation.data;

    await prisma.$transaction(async (tx) => {
      await tx.integrationSetting.updateMany({
        where: { provider, organizationId: admin.organizationId },
        data: {
          enabled: false,
          encryptedWebhookUrl: null,
          encryptedApiToken: null,
          encryptedHostUrl: null,
          encryptedUserEmail: null,
        },
    });

    // Record Admin Audit Log
    await tx.adminAuditLog.create({
      data: {
        organizationId: admin.organizationId,
          adminName: admin.name || admin.email,
        action: 'REVOKE_INTEGRATION',
        targetResource: `Provider: ${provider}`,
        details: `Revoked ${provider} integration credentials and disabled webhook dispatcher across organization.`,
      },
    });

    });

    return NextResponse.json({
      success: true,
      message: `Revoked ${provider} integration. Credentials cleared and webhook dispatching disabled.`,
    });
  } catch (error) {
    console.error('[API POST /api/admin/integrations/revoke] Error:', error);
    return NextResponse.json({ error: 'Failed to revoke integration' }, { status: 500 });
  }
}
