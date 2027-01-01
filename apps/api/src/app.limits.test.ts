import { beforeEach, describe, expect, it } from 'vitest';
import { createApp, openApiDocument } from './app.js';
import { AI_LIMITS, REQUESTS_PER_MINUTE } from './infra/RateLimiter.js';
import { makeTestPorts } from './test/testContainer.js';

describe('HTTP: rate limits', () => {
  let t: ReturnType<typeof makeTestPorts>;
  let app: ReturnType<typeof createApp>;
  const call = (who: string, method: string, path: string, body?: unknown) =>
    app.request(path, { method, headers: { Authorization: `Bearer ${who}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });

  beforeEach(() => {
    t = makeTestPorts();
    app = createApp(t.container);
  });

  it('one user who asks too often waits, and nobody else does', async () => {
    for (let i = 0; i < REQUESTS_PER_MINUTE; i++) expect((await call('dana', 'GET', '/config')).status).toBe(200);
    const refused = await call('dana', 'GET', '/config');
    expect(refused.status).toBe(429);
    expect(refused.headers.get('Retry-After')).toBe('1');
    expect(await refused.json()).toEqual({ code: 'TOO_MANY_REQUESTS', message: 'יותר מדי בקשות. נסו שוב בעוד רגע' });
    expect((await call('avi', 'GET', '/config')).status).toBe(200);
    t.clock.advance(1000);
    expect((await call('dana', 'GET', '/config')).status).toBe(200);
  });

  it('one user gets a part of the AI quota, over all the routes that use it', async () => {
    const routes = Object.entries(openApiDocument(app).paths!).flatMap(([path, item]) => Object.entries(item as Record<string, { description?: string }>).flatMap(([method, op]) => (op.description?.startsWith('Calls the AI') ? [{ method: method.toUpperCase(), path: path.replace(/\{\w+\}/g, 'nope') }] : [])));
    expect(routes).toHaveLength(16);
    for (let i = 0; i < AI_LIMITS.per10Minutes; i++) expect((await call('lect', 'POST', '/sessions/nope/themes')).status).toBe(404);
    for (const { method, path } of routes) expect((await call('lect', method, path)).status, `${method} ${path}`).toBe(429);
    expect((await call('lect', 'GET', '/courses/c1/assistants')).status).toBe(200); // everything else works
    expect((await call('boss', 'POST', '/sessions/nope/themes')).status).toBe(404);

    let allowed = AI_LIMITS.per10Minutes;
    for (let i = 0; i < 20; i++) {
      t.clock.advance(600_000);
      for (let j = 0; j < AI_LIMITS.per10Minutes; j++) if ((await call('lect', 'POST', '/sessions/nope/themes')).status === 404) allowed++;
    }
    expect(allowed).toBeGreaterThanOrEqual(AI_LIMITS.perDay);
    expect(allowed).toBeLessThan(AI_LIMITS.perDay * 1.2); // the day's part comes back little by little
  });

  it('a student is not asked to wait for a route that is not theirs', async () => {
    for (let i = 0; i < AI_LIMITS.per10Minutes + 1; i++) expect((await call('dana', 'POST', '/sessions/nope/themes')).status).toBe(403);
    expect((await call('dana', 'POST', '/courses/c1/copilot', { question: 'מה זה DIP?' })).status).not.toBe(429);
  });
});
