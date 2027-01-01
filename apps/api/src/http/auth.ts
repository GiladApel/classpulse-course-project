import { createMiddleware } from 'hono/factory';
import type { UserIdentity } from '../infra/pb/pbClient.js';
import type { RateLimiter } from '../infra/RateLimiter.js';
import { ForbiddenError } from '../shared/errors.js';

export type AppEnv = { Variables: { user: UserIdentity; assistsACourse: () => Promise<boolean>; spendAi: () => void } };
/** How often one user may call the API, and how often a request of theirs may call the AI. */
export interface RequestLimits {
  requests: RateLimiter;
  ai: RateLimiter[];
}
export type UserResolver = (token: string) => Promise<UserIdentity | null>;

export const requireUser = (resolve: UserResolver, assistsAnyCourse: (userId: string) => Promise<boolean>, limits: RequestLimits) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const token = c.req.header('Authorization')?.replace(/^Bearer\s+/i, '');
    const user = token ? await resolve(token) : null;
    if (!user) return c.json({ code: 'UNAUTHENTICATED', message: 'Sign in required' }, 401);
    limits.requests.take(user.id);
    c.set('user', user);
    c.set('spendAi', () => limits.ai.forEach((l) => l.take(user.id)));
    c.set('assistsACourse', () => assistsAnyCourse(user.id));
    await next();
  });

export const requireAdmin = (isAdmin: (email: string) => boolean) =>
  createMiddleware<AppEnv>(async (c, next) => {
    if (!isAdmin(c.get('user').email)) throw new ForbiddenError('Admins only');
    await next();
  });

export const requireLecturer = createMiddleware<AppEnv>(async (c, next) => {
  if (c.get('user').role !== 'lecturer') throw new ForbiddenError('Lecturers only');
  await next();
});

/** A lecturer, or a teaching assistant of some course. Whether this course is theirs is for the handler to check. */
export const requireStaff = createMiddleware<AppEnv>(async (c, next) => {
  if (c.get('user').role !== 'lecturer' && !(await c.get('assistsACourse')())) throw new ForbiddenError('Course staff only');
  await next();
});

/** For a route that calls the AI: its quota is shared by everybody, so one user gets a part of it. */
export const limitAi = createMiddleware<AppEnv>(async (c, next) => {
  c.get('spendAi')();
  await next();
});
