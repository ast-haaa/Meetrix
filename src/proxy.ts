import { NextResponse, type NextRequest } from 'next/server';
import { readWorkspaceSession, workspaceCookie } from '@/lib/workspaceSession';

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const origin = request.headers.get('origin');
  if (pathname.startsWith('/api/') && !['GET', 'HEAD', 'OPTIONS'].includes(request.method)
    && origin && origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: 'Cross-origin write denied' }, { status: 403 });
  }
  if (pathname === '/api/auth/login' || pathname === '/api/auth/logout') return NextResponse.next();
  const session = await readWorkspaceSession(request.cookies.get(workspaceCookie)?.value);
  if (!session) {
    const response = pathname.startsWith('/api/')
      ? NextResponse.json({ error: 'Sign in required' }, { status: 401 })
      : NextResponse.redirect(new URL('/login', request.url));
    if (request.cookies.has(workspaceCookie)) response.cookies.delete(workspaceCookie);
    return response;
  }
  if (pathname.startsWith('/admin') && session.role !== 'admin') {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }
  if (pathname.startsWith('/uploads/')) {
    const target = new URL('/api/meetings/audio', request.url);
    target.searchParams.set('legacy', pathname.slice('/uploads/'.length));
    return NextResponse.rewrite(target);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/meetings/:path*', '/decisions/:path*', '/action-items/:path*',
    '/accountability/:path*', '/admin/:path*', '/settings/:path*', '/api/:path*', '/uploads/:path*'],
};
