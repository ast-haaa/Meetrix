import { NextResponse, type NextRequest } from 'next/server';
import { isRetiredGuest, parseWorkspaceSession } from '@/lib/workspaceSession';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = parseWorkspaceSession(request.cookies.get('session_user')?.value);
  const retiredGuest = isRetiredGuest(session);

  if (pathname.startsWith('/api/')) {
    if (!retiredGuest || pathname.startsWith('/api/auth/')) return NextResponse.next();
    const response = NextResponse.json({ error: 'Sign in required' }, { status: 401 });
    response.cookies.delete('session_user');
    return response;
  }

  if (!session || retiredGuest) {
    const loginUrl = new URL('/login', request.url);
    const response = NextResponse.redirect(loginUrl);
    if (retiredGuest) response.cookies.delete('session_user');
    return response;
  }

  if (pathname.startsWith('/admin') && session.role.toLowerCase() !== 'admin') {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/meetings/:path*',
    '/decisions/:path*',
    '/action-items/:path*',
    '/accountability/:path*',
    '/admin/:path*',
    '/settings/:path*',
    '/api/:path*',
  ],
};
