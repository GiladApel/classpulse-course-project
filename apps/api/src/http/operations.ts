import { Hono, type MiddlewareHandler } from 'hono';
import { matchedRoutes } from 'hono/route';
import type { Metrics } from '../infra/Metrics.js';

export interface RequestLog {
  requestId: string;
  method: string;
  route: string;
  status: number;
  ms: number;
}

const OPERATIONS = ['/health', '/metrics', '/objectives'];

/** Counts, times and logs every request by its route. The log has no address and no user: an address can hold an ID or a secret key. */
export function measured(metrics: Metrics, log?: (r: RequestLog) => void): MiddlewareHandler {
  return async (c, next) => {
    const start = performance.now();
    await next();
    const route = matchedRoutes(c).find((r) => !r.path.endsWith('*'))?.path ?? 'unknown';
    if (OPERATIONS.includes(route)) return; // the watch script asks every minute and would hide the failures of a quiet hour
    const ms = performance.now() - start;
    metrics.request(c.req.method, route, c.res.status, ms / 1000);
    log?.({ requestId: c.get('requestId'), method: c.req.method, route, status: c.res.status, ms: Math.round(ms) });
  };
}

/** For the server itself (NFR-13). Whatever came through Cloudflare carries its header and is told that nothing is here. */
export function operations(metrics: Metrics): Hono {
  const app = new Hono();
  const fromOutside: MiddlewareHandler = async (c, next) => (c.req.header('CF-Connecting-IP') ? c.json({ code: 'NOT_FOUND', message: 'Not found' }, 404) : next());
  app.get('/metrics', fromOutside, (c) => c.text(metrics.text(), 200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' }));
  app.get('/objectives', fromOutside, (c) => {
    const report = metrics.objectives();
    return c.json(report, report.ok ? 200 : 503);
  });
  return app;
}
