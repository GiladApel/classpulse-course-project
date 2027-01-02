import { describe, expect, it } from 'vitest';
import { createApp, openApiDocument } from './app.js';
import { makeTestPorts } from './test/testContainer.js';

const app = createApp(makeTestPorts().container);
const doc = openApiDocument(app);
const operations = Object.entries(doc.paths ?? {}).flatMap(([path, item]) => Object.entries(item as Record<string, Operation>).map(([method, op]) => ({ name: `${method.toUpperCase()} ${path}`, path, method, op })));
interface Operation {
  summary?: string;
  security?: { bearer: string[] }[];
  parameters?: { in: string; name: string }[];
  responses: Record<string, { content?: unknown }>;
}

/** FR-API-01: the contract is complete, and it is the one the server enforces. */
describe('API contract', () => {
  it('describes every route the server answers, and nothing else', () => {
    const served = new Set(app.routes.filter((r) => r.method !== 'ALL').map((r) => `${r.method} ${r.path.replace(/:(\w+)/g, '{$1}')}`));
    // The contract's own two pages are not part of the API, nor the two that only the server itself can ask.
    for (const own of ['GET /openapi.json', 'GET /docs', 'GET /metrics', 'GET /objectives']) expect(served.delete(own)).toBe(true);
    expect(operations.map((o) => o.name).sort()).toEqual([...served].sort());
    expect(operations.length).toBeGreaterThan(70);
  });

  it('gives every operation a summary, its path parameters, a success and the error body', () => {
    for (const { name, path, op } of operations) {
      expect(op.summary, name).toBeTruthy();
      const inPath = [...path.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
      expect((op.parameters ?? []).filter((p) => p.in === 'path').map((p) => p.name), name).toEqual(inPath);
      expect(Object.keys(op.responses).some((s) => /^20[012]$/.test(s)), name).toBe(true);
      expect(op.responses.default?.content, name).toBeDefined();
    }
  });

  it('lists the role each route enforces: signed out is 401, and a student is refused exactly where a role is listed', async () => {
    for (const { name, path, method, op } of operations) {
      const url = path.replace(/\{\w+\}/g, 'nope');
      const call = (headers: Record<string, string>) => app.request(url, { method: method.toUpperCase(), headers });
      if (!op.security) {
        // Public; the calendar's secret is in its address, so a made-up one finds nothing.
        expect((await call({})).status, name).toBe(path === '/calendar/{key}' ? 404 : 200);
        continue;
      }
      expect((await call({})).status, name).toBe(401);
      const roles = op.security[0].bearer;
      const res = await call({ Authorization: 'Bearer dana' });
      if (roles.length) expect(res.status, name).toBe(403);
      else expect(res.status, name).not.toBe(403);
    }
  });

  it('is served without signing in, with a readable page', async () => {
    const res = await app.request('/openapi.json');
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ openapi: '3.1.0', info: { title: 'ClassPulse Campus API' } });
    const page = await app.request('/docs');
    expect(page.headers.get('content-type')).toContain('text/html');
    expect(await page.text()).toContain('data-url="openapi.json"');
  });

  it('a body of another content type is an invalid request, not a server error', async () => {
    const post = (path: string, type: string | undefined, body: string) =>
      app.request(path, { method: 'POST', headers: { Authorization: 'Bearer lect', ...(type ? { 'Content-Type': type } : {}) }, body });
    for (const type of [undefined, 'text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data']) {
      const res = await post('/courses', type, '{"code": "a", "name": "b"}');
      expect([res.status, ((await res.json()) as { code: string }).code], String(type)).toEqual([400, 'VALIDATION']);
    }
    const res = await post('/polls/drafts', 'application/json', '{}');
    expect([res.status, ((await res.json()) as { code: string }).code]).toEqual([400, 'VALIDATION']);
  });

  it('an upload is read only after access was checked: a broken form for unknown homework is 404', async () => {
    const headers = { Authorization: 'Bearer dana', 'Content-Type': 'multipart/form-data; boundary=x' };
    expect((await app.request('/assignments/nope/checks', { method: 'POST', headers, body: 'not a form' })).status).toBe(404);
  });

  it('text of spaces only is refused with a message in Hebrew, never a server error', async () => {
    const send = async (who: string, method: string, path: string, body: object) => {
      const res = await app.request(path, { method, headers: { Authorization: `Bearer ${who}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return { status: res.status, body: (await res.json()) as { id: string; code: string; message: string } };
    };
    const lesson = (await send('lect', 'POST', '/sessions', { courseId: 'c1' })).body.id;
    await send('lect', 'POST', `/sessions/${lesson}/attendance`, { studentNumber: '111111111', studentName: 'דנה' });
    for (const [who, method, path, body] of [
      ['lect', 'POST', '/courses', { code: '  ', name: 'x' }],
      ['lect', 'PUT', '/courses/c1', { code: 'x', name: '  ' }],
      ['lect', 'POST', `/sessions/${lesson}/attendance`, { studentNumber: '  ', studentName: 'x' }],
      ['lect', 'POST', `/sessions/${lesson}/attendance`, { studentNumber: '5', studentName: '  ' }],
      ['lect', 'POST', `/sessions/${lesson}/polls`, { question: '  ', options: ['א', 'ב'] }],
      ['lect', 'POST', `/sessions/${lesson}/practice`, { question: '  ' }],
      ['dana', 'POST', `/sessions/${lesson}/posts`, { text: '  ' }],
      ['dana', 'POST', '/courses/c1/posts', { text: '  ' }],
    ] as const) {
      const res = await send(who, method, path, body);
      expect(res.status, `${path} ${JSON.stringify(body)}`).toBe(409);
      expect(res.body.message, path).toMatch(/[א-ת]/);
    }
  });

  it('refuses a broken body, a missing field and a wrong type the same way', async () => {
    const post = (body: string) => app.request('/courses', { method: 'POST', headers: { Authorization: 'Bearer lect', 'Content-Type': 'application/json' }, body });
    for (const body of ['{"code": ', '{"name": "x"}', '{"code": 5, "name": "x"}', '[]']) {
      const res = await post(body);
      expect(res.status, body).toBe(400);
      expect(await res.json(), body).toMatchObject({ code: 'VALIDATION', message: expect.any(String) });
    }
  });
});
