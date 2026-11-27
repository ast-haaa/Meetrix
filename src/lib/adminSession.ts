import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';

export const adminCookie = 'meetrix_admin';
export const adminMaxAge = 60 * 60 * 24 * 7;

export function matchesAdminPassword(value: string) {
  const password = process.env.ADMIN_PASSWORD;
  const hash = (input: string) => createHash('sha256').update(input).digest();
  return Boolean(password && timingSafeEqual(hash(value), hash(password)));
}

function signature(payload: string, password: string) {
  return createHmac('sha256', password).update('meetrix-admin:' + payload).digest('base64url');
}

export function createAdminSession(id: string) {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) throw new Error('Admin authentication is unavailable');
  const payload = Buffer.from(JSON.stringify({ id, expires: Date.now() + adminMaxAge * 1000 })).toString('base64url');
  return payload + '.' + signature(payload, password);
}

export async function getAdmin() {
  const password = process.env.ADMIN_PASSWORD;
  const cookie = (await cookies()).get(adminCookie)?.value;
  if (!password || !cookie) return null;

  const [payload, token, extra] = cookie.split('.');
  if (!payload || !token || extra !== undefined) return null;
  const expected = Buffer.from(signature(payload, password));
  const supplied = Buffer.from(token);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;

  const { id, expires } = JSON.parse(Buffer.from(payload, 'base64url').toString());
  if (expires <= Date.now()) return null;

  return prisma.user.findFirst({
    where: { id, role: 'ADMIN' },
    select: { id: true, name: true, email: true },
  });
}

export function adminDenied() {
  return NextResponse.json({ error: 'Administrator access required' }, { status: 403 });
}
