import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { test, after } from 'node:test';

const base = process.env.MEETRIX_QA_URL ?? 'http://localhost:3000';
const apiRoot = join(process.cwd(), 'src', 'app', 'api');
const evidence = [];
function routes(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return routes(path);
    return entry.name === 'route.ts' ? [path] : [];
  });
}
function check(name, path, method, status, body, headers) {
  test(name, async () => {
    const response = await fetch(new URL(path, base), {
      method, body, headers, redirect: 'manual', signal: AbortSignal.timeout(30_000),
    });
    evidence.push({ name, expected: status, actual: response.status });
    await response.arrayBuffer();
    assert.equal(response.status, status);
  });
}

for (const path of routes(apiRoot).sort()) {
  const endpoint = '/api/' + relative(apiRoot, path).split(sep).slice(0, -1).join('/').replace(/\[[^\]]+\]/g, 'qa-nonexistent');
  if (endpoint.startsWith('/api/auth/')) continue;
  const code = readFileSync(path, 'utf8');
  for (const match of code.matchAll(/export async function (GET|POST|PUT|PATCH|DELETE)\(/g)) {
    check(`${match[1]} ${endpoint} requires sign-in`, endpoint, match[1], 401);
  }
}
for (const page of ['/', '/login', '/login?mode=signup', '/welcome']) check(`Public page ${page}`, page, 'GET', 200);
for (const page of ['/dashboard', '/meetings', '/meetings/qa-nonexistent', '/meetings/upload', '/meetings/live', '/meetings/schedule', '/decisions', '/action-items', '/accountability', '/settings/integrations', '/admin/dashboard']) {
  check(`Protected page ${page}`, page, 'GET', 307);
}

const json = { 'content-type': 'application/json' };
check('Login rejects invalid JSON', '/api/auth/login', 'POST', 400, '{', json);
check('Login rejects missing fields', '/api/auth/login', 'POST', 400, '{}', json);
check('Retired guest login is rejected', '/api/auth/login', 'POST', 403, JSON.stringify({ email: 'guest@meetrix.ai', password: 'qa-placeholder' }), json);
test('Logout expires the workspace cookie', async () => {
  const response = await fetch(new URL('/api/auth/logout', base), { method: 'POST' });
  evidence.push({ name: 'Logout expires the workspace cookie', expected: 200, actual: response.status });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('set-cookie') ?? '', /session_user=;[^,]*Max-Age=0/i);
  assert.equal((await response.json()).success, true);
});

after(() => writeFileSync(join(tmpdir(), 'meetrix-qa-http.json'), JSON.stringify(evidence, null, 2)));
