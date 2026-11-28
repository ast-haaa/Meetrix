import { NextRequest, NextResponse } from 'next/server';
import { revokeWorkspaceSession, sessionCookieOptions, workspaceCookie } from '@/lib/workspaceSession';

export async function POST(request: NextRequest) {
  await revokeWorkspaceSession(request.cookies.get(workspaceCookie)?.value);
  const response = NextResponse.json({ success: true });
  response.cookies.set(workspaceCookie, '', { ...sessionCookieOptions(request), maxAge: 0 });
  response.cookies.delete('meetrix_admin');
  return response;
}
