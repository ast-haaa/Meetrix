import { getAdmin } from '@/lib/adminSession';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { readWorkspaceSession } from '@/lib/workspaceSession';
import { prisma } from '@/lib/db/prisma';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const session = readWorkspaceSession((await cookies()).get('session_user')?.value);
    if (!session) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });

    const user = await prisma.user.findUnique({ where: { email: session.email } });
    const role = (await getAdmin()) ? 'admin' : 'member';
    const displayName = user?.name || session.name || session.email.split('@')[0];
    const initials = displayName.charAt(0).toUpperCase();

    return NextResponse.json({
      user: {
        id: user?.id || session.id,
        name: displayName,
        email: user?.email || session.email,
        role,
        initials: initials,
        organization: 'Meetrix Workspace',
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const { name } = body;

    const session = readWorkspaceSession((await cookies()).get('session_user')?.value);
    if (!session) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
    if (typeof name !== 'string' || !name.trim()) {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 });
    }

    try {
      await prisma.user.update({
        where: { email: session.email },
        data: { name: name.trim() },
      });
    } catch {
      // DB might not have this user yet — that's fine, still update cookie
    }

    // ✅ Update the session cookie with the new name
    const updatedSession = {
      ...session,
      name: name.trim(),
    };

    const response = NextResponse.json({ success: true, message: 'Profile updated successfully' });

    response.cookies.set('session_user', JSON.stringify(updatedSession), {
      httpOnly: false,
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
      sameSite: 'lax',
    });

    return response;
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
