import { OpenAPIHono, z } from '@hono/zod-openapi';
import { createMiddleware } from 'hono/factory';
import { type AppEnv, requireLecturer } from './auth.js';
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
export const needsRole = (...roles: ('lecturer' | 'admin')[]) => [{ bearer: roles as string[] }];
export const signedIn = { security: needsRole() };
/** The handler still checks that the course or the lesson is theirs. */
export const lecturer = { middleware: requireLecturer, security: needsRole('lecturer') };

/** For a route whose JSON body is optional: a request that says JSON but carries nothing counts as one without a body. */
export const emptyBodyAllowed = createMiddleware<AppEnv>(async (c, next) => {
  const { body, headers } = c.req.raw;
  if (body === null || headers.get('content-length') === '0') headers.delete('content-type');
  await next();
});

export const ErrorBody = z.object({ code: z.string(), message: z.string() }).openapi('Error', { example: { code: 'SESSION_ENDED', message: 'השיעור כבר הסתיים' } });
const error = { description: 'A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule', content: { 'application/json': { schema: ErrorBody } } };

const success = <T extends z.ZodType>(schema: T, description: string) => ({ description, content: { 'application/json': { schema } } });
export const ok = <T extends z.ZodType>(schema: T) => ({ 200: success(schema, 'Done'), default: error });
export const created = <T extends z.ZodType>(schema: T) => ({ 201: success(schema, 'Created'), default: error });
/** The work goes on in the background. */
export const accepted = <T extends z.ZodType>(schema: T) => ({ 202: success(schema, 'Accepted; the work goes on in the background'), default: error });

export const json = <T extends z.ZodType>(schema: T) => ({ required: true, content: { 'application/json': { schema } } });
/** The handler reads and checks the files itself (type, size, count), so this only documents the form. */
export const form = <T extends z.ZodType>(schema: T) => ({ required: true, content: { 'multipart/form-data': { schema } } });
export const file = (description: string) => z.any().openapi({ type: 'string', format: 'binary', description });

export const Id = z.object({ id: z.string().openapi({ param: { name: 'id', in: 'path' }, example: 'l33k9bqelc24qhf' }) });

/** Required text, trimmed. Text of spaces only becomes '', which the services refuse with a message in Hebrew. */
export const text = (max: number) => z.string().min(1, 'is required').trim().max(max);
/** Trimmed text; missing, null and empty all mean ''. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v ?? '');
