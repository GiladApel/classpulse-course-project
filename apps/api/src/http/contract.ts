import { OpenAPIHono, z } from '@hono/zod-openapi';
import { createMiddleware } from 'hono/factory';
import { AI_LIMITS } from '../infra/RateLimiter.js';
import { type AppEnv, limitAi, requireLecturer, requireStaff } from './auth.js';
import { ValidationError } from './errors.js';

/** Building blocks for the routes of the API contract (FR-API-01): every route is described where it is handled. */

/** A router whose invalid requests fail like every other error: `{code: "VALIDATION", message}` with status 400. */
export const createRouter = () =>
  new OpenAPIHono<AppEnv>({
    defaultHook: (result) => {
      if (result.success) return;
      const issue = result.error.issues[0];
      throw new ValidationError(issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message);
    },
  });

/** Who may call a route. OpenAPI 3.1 lists the needed role next to the security scheme. */
export const needsRole = (...roles: ('lecturer' | 'assistant' | 'head' | 'admin')[]) => [{ bearer: roles as string[] }];
export const signedIn = { security: needsRole() };
export const lecturer = { middleware: requireLecturer, security: needsRole('lecturer') };
/** The lecturer of a course or its teaching assistant. The handler still checks that this course or lesson is theirs. */
export const staff = { middleware: requireStaff, security: needsRole('lecturer', 'assistant') };

/** In the contract too: what marks a route that calls the AI. */
const usesAi = { description: `Calls the AI: at most ${AI_LIMITS.per10Minutes} times in 10 minutes and ${AI_LIMITS.perDay} a day for one user, over all such routes.` };
export const signedInAi = { ...signedIn, ...usesAi, middleware: limitAi };
export const staffAi = { ...staff, ...usesAi, middleware: [requireStaff, limitAi] };

/** For a route whose JSON body is optional: a request that says JSON but carries nothing counts as one without a body. */
export const emptyBodyAllowed = createMiddleware<AppEnv>(async (c, next) => {
  const { body, headers } = c.req.raw;
  if (body === null || headers.get('content-length') === '0') headers.delete('content-type');
  await next();
});

export const ErrorBody = z.object({ code: z.string(), message: z.string() }).openapi('Error', { example: { code: 'SESSION_ENDED', message: 'השיעור כבר הסתיים' } });
const error = { description: 'A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds)', content: { 'application/json': { schema: ErrorBody } } };

const success = <T extends z.ZodType>(schema: T, description: string) => ({ description, content: { 'application/json': { schema } } });
export const ok = <T extends z.ZodType>(schema: T) => ({ 200: success(schema, 'Done'), default: error });
export const created = <T extends z.ZodType>(schema: T) => ({ 201: success(schema, 'Created'), default: error });
/** The work goes on in the background. */
export const accepted = <T extends z.ZodType>(schema: T) => ({ 202: success(schema, 'Accepted; the work goes on in the background'), default: error });

export const json = <T extends z.ZodType>(schema: T) => ({ required: true, content: { 'application/json': { schema } } });
type Field = { type: 'string'; format?: string; description?: string } | { type: 'array'; items: Field; description?: string };
export const file = (description: string): Field => ({ type: 'string', format: 'binary', description });
/**
 * A multipart form, as plain OpenAPI and not a zod schema: the router then leaves the body unread, and the handler reads
 * it only after it has checked that the course or the homework exists and is the caller's.
 */
export const formSchema = (properties: Record<string, Field>, ...required: string[]) => ({ type: 'object' as const, properties, ...(required.length ? { required } : {}) });
export const form = (properties: Record<string, Field>, ...required: string[]) => ({ required: true, content: { 'multipart/form-data': { schema: formSchema(properties, ...required) } } });

export const Id = z.object({ id: z.string().openapi({ param: { name: 'id', in: 'path' }, example: 'l33k9bqelc24qhf' }) });

/** Required text, trimmed. Text of spaces only becomes '': every service that takes one refuses it with a message in Hebrew. */
export const text = (max: number) => z.string().min(1, 'is required').trim().max(max);
/** Trimmed text; missing, null and empty all mean ''. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v ?? '');
