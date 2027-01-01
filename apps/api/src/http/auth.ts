import { createMiddleware } from 'hono/factory';
import type { UserIdentity } from '../infra/pb/pbClient.js';
import { ForbiddenError } from '../shared/errors.js';

export type AppEnv = { Variables: { user: UserIdentity; assistsACourse: () => Promise<boolean> } };
export type UserResolver = (token: string) => Promise<UserIdentity | null>;

export const requireUser = (resolve: UserResolver, assistsAnyCourse: (userId: string) => Promise<boolean>) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const token = c.req.header('Authorization')?.replace(/^Bearer\s+/i, '');
    const user = token ? await resolve(token) : null;
    if (!user) return c.json({ code: 'UNAUTHENTICATED', message: 'Sign in required' }, 401);
    c.set('user', user);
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
