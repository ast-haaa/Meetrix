import { NextResponse } from 'next/server';
import { adminDenied, getAdmin } from '@/lib/adminSession';

export async function POST() {
  if (!(await getAdmin())) return adminDenied();
  return NextResponse.json({ error: 'Automatic retries are unavailable. Upload the original recording to process it again.' }, { status: 409 });
}
