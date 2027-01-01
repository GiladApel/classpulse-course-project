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
    // The contract's own two pages are not part of the API.
    for (const own of ['GET /openapi.json', 'GET /docs']) expect(served.delete(own)).toBe(true);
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
        expect((await call({})).status, name).toBe(200);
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

  it('refuses a broken body, a missing field and a wrong type the same way', async () => {
    const post = (body: string) => app.request('/courses', { method: 'POST', headers: { Authorization: 'Bearer lect', 'Content-Type': 'application/json' }, body });
    for (const body of ['{"code": ', '{"name": "x"}', '{"code": 5, "name": "x"}', '[]']) {
      const res = await post(body);
      expect(res.status, body).toBe(400);
      expect(await res.json(), body).toMatchObject({ code: 'VALIDATION', message: expect.any(String) });
    }
  });
});
