import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app.js';
import type { RequestLog } from './http/operations.js';
import { makeTestPorts } from './test/testContainer.js';

describe('HTTP: operations', () => {
  let t: ReturnType<typeof makeTestPorts>;
  let app: ReturnType<typeof createApp>;
  let logged: RequestLog[];
  const get = (path: string, headers: Record<string, string> = {}) => app.request(path, { headers });
  const lect = { Authorization: 'Bearer lect' };

  beforeEach(() => {
    t = makeTestPorts();
    logged = [];
    app = createApp(t.container, (r) => logged.push(r));
  });

  it('counts and logs a request by its route, without an address or a user', async () => {
    const reply = await get('/sessions/secret-id/confusion', lect);
    await get('/calendar/secret-key.ics');
    await get('/nothing/secret-place', lect);
    expect(logged.map((r) => r.route)).toEqual(['/sessions/:id/confusion', '/calendar/:key', 'unknown']);
    expect(logged[0].requestId).toBe(reply.headers.get('X-Request-Id'));
    const metrics = await (await get('/metrics')).text();
    expect(metrics).toContain('http_request_duration_seconds_count{method="GET",route="/calendar/:key",status="404"} 1');
    expect(metrics + JSON.stringify(logged)).not.toMatch(/secret|lect1/);
  });

  it('counts the calls to the AI by task', async () => {
    const homework = [{ id: 'a1', title: 'תרגיל', sections: [{ id: 'q1', text: 'ממשו State' }] }];
    await t.container.copilot['guard'].sectionAskedFor('מה זה State?', [], homework).catch(() => {});
    expect(await (await get('/metrics')).text()).toMatch(/ai_call_duration_seconds_count\{task="guard_homework",outcome="\w+"\} 1/);
  });

  it('a visitor from the internet does not find the numbers', async () => {
    for (const path of ['/metrics', '/objectives']) {
      expect((await get(path, { 'CF-Connecting-IP': '203.0.113.7' })).status).toBe(404);
      expect((await get(path)).status).toBe(200);
    }
  });

  it('a wave of failures breaks the objective and the server says so', async () => {
    t = makeTestPorts({ resolveUser: () => Promise.reject(new Error('the database is down')) });
    app = createApp(t.container);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await get('/objectives')).status).toBe(200);
    const failed = await get('/courses', lect);
    for (let i = 0; i < 2; i++) await get('/config', lect);
    expect(errors.mock.calls[0]).toEqual(['Request failed', { requestId: failed.headers.get('X-Request-Id') }, expect.any(Error)]);
    errors.mockRestore();
    const reply = await get('/objectives');
    expect(reply.status).toBe(503);
    expect(await reply.json()).toMatchObject({ ok: false, failed: 3, broken: ['3 of 3 requests failed'] });
  });
});
