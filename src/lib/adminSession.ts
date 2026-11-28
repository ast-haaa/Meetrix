import { NextResponse } from 'next/server';
import { getWorkspaceSession } from '@/lib/workspaceSession';

export async function getAdmin() {
  const session = await getWorkspaceSession();
  return session?.role === 'admin' ? session : null;
}

export function adminDenied() {
  return NextResponse.json({ error: 'Administrator access required' }, { status: 403 });
}
