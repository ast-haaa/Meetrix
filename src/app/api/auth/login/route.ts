import { NextResponse } from 'next/server';
import { retiredGuestEmail } from '@/lib/workspaceSession';
import { prisma } from '@/lib/db/prisma';
import { adminCookie, adminMaxAge, createAdminSession, matchesAdminPassword } from '@/lib/adminSession';

export async function POST(request: Request) {
  try {
    let body: any;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request payload' }, { status: 400 });
    }

    const email = body?.email ? String(body.email).trim().toLowerCase() : '';
    const password = body?.password ? String(body.password) : '';
    const name = body?.name ? String(body.name).trim() : '';

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password required' }, { status: 400 });
    }

    const configuredAdminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const isInitialAdminEmail = email === (configuredAdminEmail || 'admin@meetrix.ai');
    if (email === retiredGuestEmail) {
      return NextResponse.json({ error: 'Sign in with your own Meetrix account.' }, { status: 403 });
    }
    const displayName = name || email.split('@')[0];

    let userData = {
      id: 'usr-101',
      email: email,
      name: displayName,
      role: 'member',
    };

    try {
      let user = await prisma.user.findUnique({
        where: { email },
      });

      if ((isInitialAdminEmail || user?.role === 'ADMIN') && !matchesAdminPassword(password)) {
        return NextResponse.json({ error: 'Invalid administrator credentials' }, { status: 401 });
      }

      if (!user) {
        let org = await prisma.organization.findFirst();
        if (!org) {
          org = await prisma.organization.create({
            data: {
              name: 'Meetrix Workspace',
              slug: 'meetrix-workspace',
            },
          });
        }

        const assignedRole = isInitialAdminEmail ? 'ADMIN' : 'MEMBER';

        const owner = await prisma.owner.create({
          data: {
            name: displayName,
            email: email,
            organizationId: org.id,
            role: assignedRole,
          },
        });

        user = await prisma.user.create({
          data: {
            email,
            name: displayName,
            role: assignedRole,
          },
        });

        await prisma.owner.update({
          where: { id: owner.id },
          data: { userId: user.id },
        });
      } else if (isInitialAdminEmail && user.role !== 'ADMIN') {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { role: 'ADMIN' },
        });
        await prisma.owner.updateMany({
          where: { email },
          data: { role: 'ADMIN' },
        });
      }

      userData = {
        id: user.id,
        email: user.email,
        name: user.name || displayName,
        role: user.role.toLowerCase(),
      };
    } catch (dbErr) {
      if (isInitialAdminEmail) return NextResponse.json({ error: 'Admin sign-in is unavailable' }, { status: 503 });
      console.warn('Prisma DB lookup warning, proceeding with session auth:', dbErr);
    }

    const isAdminUser = userData.role === 'admin';
    const targetRedirect = isAdminUser ? '/admin/dashboard' : '/dashboard';

    const response = NextResponse.json({
      success: true,
      user: userData,
      redirectUrl: targetRedirect,
    });

    response.cookies.set('session_user', JSON.stringify(userData), {
      httpOnly: false,
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
      sameSite: 'lax',
    });

    if (isAdminUser) {
      response.cookies.set(adminCookie, createAdminSession(userData.id), {
        httpOnly: true,
        secure: new URL(request.url).protocol === 'https:',
        sameSite: 'strict',
        path: '/',
        maxAge: adminMaxAge,
      });
    } else {
      response.cookies.delete(adminCookie);
    }

    return response;
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Login failed' }, { status: 500 });
  }
}
