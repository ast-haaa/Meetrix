import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { PrismaClient } from '@prisma/client';

const base = process.env.MEETRIX_QA_URL;
const datasourceUrl = process.env.MEETRIX_DATABASE_URL;

test('credentials, revocable sessions, and two-organization isolation', {
  skip: !base || !datasourceUrl,
  timeout: 60_000,
}, async () => {
  assert.match(base, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
  assert.match(datasourceUrl, /meetrix-qa-db-/);
  const prisma = new PrismaClient({ datasourceUrl });
  async function request(path, status, { method = 'GET', cookie, body } = {}) {
    const headers = new Headers();
    if (cookie) headers.set('cookie', cookie);
    if (body) headers.set('content-type', 'application/json');
    const response = await fetch(base + path, { method, headers, body: body && JSON.stringify(body), redirect: 'manual' });
    assert.equal(response.status, status, method + ' ' + path);
    return { body: await response.json(), headers: response.headers };
  }
  async function register() {
    const email = `qa-${randomUUID()}@example.test`;
    const password = randomUUID();
    const result = await request('/api/auth/login', 200, { method: 'POST', body: { email, password, mode: 'signup' } });
    const sessionHeader = result.headers.getSetCookie().find(value => value.startsWith('session_user='));
    assert.match(sessionHeader, /HttpOnly/i);
    assert.match(sessionHeader, /SameSite=lax/i);
    const user = await prisma.user.findUnique({ where: { email }, include: { organizations: true } });
    assert.match(user.passwordHash, /^scrypt-v1:/);
    assert.ok(!JSON.stringify(result.body).includes(user.passwordHash));
    return { email, password, user, org: user.organizations[0].organizationId, cookie: sessionHeader.split(';')[0] };
  }
  try {
    const first = await register();
    const second = await register();
    assert.notEqual(first.org, second.org);
    await request('/api/auth/login', 401, { method: 'POST', body: { email: first.email, password: second.password } });
    await request('/api/auth/login', 409, { method: 'POST', body: { email: first.email, password: second.password, mode: 'signup' } });
    const signedIn = await request('/api/auth/login', 200, { method: 'POST', body: { email: first.email, password: first.password } });
    assert.equal(signedIn.body.user.id, first.user.id);
    const replacement = first.cookie.endsWith('A') ? 'B' : 'A';
    await request('/api/dashboard', 401, { cookie: first.cookie.slice(0, -1) + replacement });

    const meeting = (await request('/api/meetings', 201, { method: 'POST', cookie: first.cookie,
      body: { title: 'Private QA meeting', organizationId: second.org } })).body.meeting;
    assert.equal(meeting.organizationId, first.org);
    const decision = (await request('/api/decisions', 201, { method: 'POST', cookie: first.cookie,
      body: { originMeetingId: meeting.id, title: 'Private QA decision', context: 'QA fixture' } })).body.decision;
    await request('/api/action-items', 404, { method: 'POST', cookie: first.cookie,
      body: { meetingId: meeting.id, title: 'Invalid assignee', assigneeId: second.user.id } });
    await request('/api/decisions', 404, { method: 'POST', cookie: second.cookie,
      body: { originMeetingId: meeting.id, title: 'Invalid meeting', context: 'QA fixture' } });
    await request('/api/meetings/' + meeting.id, 404, { cookie: second.cookie });
    await request('/api/meetings/live/stream?meetingId=' + meeting.id, 404, { cookie: second.cookie });
    await request('/api/decisions/' + decision.id, 404, { cookie: second.cookie });
    await request('/api/decisions/' + decision.id, 404, { method: 'PATCH', cookie: second.cookie, body: { status: 'FULFILLED' } });
    assert.equal((await prisma.decision.findUnique({ where: { id: decision.id } })).status, 'ACTIVE');
    const dashboard = await request('/api/dashboard', 200, { cookie: second.cookie });
    assert.deepEqual(dashboard.body.meetings, []);
    assert.deepEqual(dashboard.body.decisions, []);
    await request('/api/settings/integrations', 403, { cookie: second.cookie });
    await request('/api/admin/stats', 403, { cookie: second.cookie });
    const firstMember = await prisma.userOrganization.findUnique({
      where: { userId_organizationId: { userId: first.user.id, organizationId: first.org } },
    });
    await prisma.userOrganization.update({ where: { id: firstMember.id }, data: { role: 'ADMIN' } });
    await request('/api/admin/stats', 200, { cookie: first.cookie });
    await request('/api/admin/meetings/' + meeting.id, 403, { method: 'DELETE', cookie: second.cookie });

    const token = second.cookie.split('=')[1];
    await prisma.workspaceSession.update({
      where: { tokenHash: createHash('sha256').update(token).digest('hex') },
      data: { expiresAt: new Date(0) },
    });
    await request('/api/dashboard', 401, { cookie: second.cookie });
    await request('/api/auth/logout', 200, { method: 'POST', cookie: first.cookie });
    await request('/api/dashboard', 401, { cookie: first.cookie });
  } finally {
    await prisma.$disconnect();
  }
});
