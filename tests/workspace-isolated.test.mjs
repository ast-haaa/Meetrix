import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { PrismaClient } from '@prisma/client';

const base = process.env.MEETRIX_QA_URL;
const datasourceUrl = process.env.MEETRIX_DATABASE_URL;

test('local account, dashboard, upload validation, and workspace persistence', {
  skip: !base || !datasourceUrl,
  timeout: 60_000,
}, async () => {
  assert.match(base, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
  assert.match(datasourceUrl, /meetrix-qa-db-/);
  const prisma = new PrismaClient({ datasourceUrl });
  const email = `qa-${randomUUID()}@example.test`;
  const title = 'QA workspace persistence';
  let cookie;
  async function request(path, method, expected, body) {
    const headers = new Headers();
    if (cookie) headers.set('cookie', cookie);
    if (body && !(body instanceof FormData)) {
      headers.set('content-type', 'application/json');
      body = JSON.stringify(body);
    }
    const response = await fetch(base + path, { method, headers, body, redirect: 'manual' });
    assert.equal(response.status, expected, method + ' ' + path);
    return response;
  }
  try {
    const login = await request('/api/auth/login', 'POST', 200, { email, password: randomUUID(), name: 'QA account', mode: 'signup' });
    cookie = login.headers.getSetCookie().find(value => value.startsWith('session_user='))?.split(';')[0];
    assert.ok(cookie);
    assert.equal((await login.json()).redirectUrl, '/dashboard');
    assert.ok(await prisma.user.findUnique({ where: { email } }));
    const dashboard = await request('/api/dashboard', 'GET', 200);
    assert.ok(Array.isArray((await dashboard.json()).meetings));

    const before = await prisma.meeting.count();
    for (const file of [new File([], 'empty.wav'), new File(['text'], 'invalid.txt')]) {
      const form = new FormData();
      form.set('file', file);
      const response = await request('/api/meetings/upload', 'POST', 400, form);
      assert.ok((await response.json()).error);
    }
    assert.equal(await prisma.meeting.count(), before);

    const created = await request('/api/meetings', 'POST', 201, { title });
    const { meeting } = await created.json();
    assert.equal((await prisma.meeting.findUnique({ where: { id: meeting.id } })).title, title);
    const decisionResponse = await request('/api/decisions', 'POST', 201, {
      originMeetingId: meeting.id, title: 'Verify workspace persistence', context: 'QA fixture',
    });
    const { decision } = await decisionResponse.json();
    await request('/api/decisions/' + decision.id, 'PATCH', 400, { status: 'invalid' });
    await request('/api/decisions/' + decision.id, 'PATCH', 200, { status: 'FULFILLED' });
    assert.equal((await prisma.decision.findUnique({ where: { id: decision.id } })).status, 'FULFILLED');
    const taskResponse = await request('/api/action-items', 'POST', 201, {
      meetingId: meeting.id, decisionId: decision.id, title: 'QA follow-through task',
    });
    const { actionItem } = await taskResponse.json();
    await request('/api/action-items/' + actionItem.id, 'PATCH', 200, { status: 'COMPLETED' });
    assert.equal((await prisma.actionItem.findUnique({ where: { id: actionItem.id } })).status, 'COMPLETED');
    await request('/api/chat', 'POST', 400, { query: '' });
    const refreshed = await request('/api/dashboard', 'GET', 200);
    assert.equal((await refreshed.json()).meetings.some(item => item.id === meeting.id), true);

    const logout = await request('/api/auth/logout', 'POST', 200);
    assert.match(logout.headers.get('set-cookie'), /session_user=;[^,]*Max-Age=0/i);
    cookie = undefined;
    await request('/api/dashboard', 'GET', 401);
  } finally {
    await prisma.$disconnect();
  }
});
