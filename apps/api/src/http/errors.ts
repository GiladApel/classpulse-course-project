import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { HTTPException } from 'hono/http-exception';
import { CheckInRejected } from '../attendance/AttendanceService.js';
import { TokenError } from '../attendance/QrTokenService.js';
import { LLMOutputError } from '../ai/LLMProvider.js';
import { DomainError, ForbiddenError, NotFoundError, RateLimitError } from '../shared/errors.js';

export class ValidationError extends DomainError {
  constructor(message: string) {
    super('VALIDATION', message);
  }
}

export function handleError(thrown: Error, c: Context) {
  // The request validator throws its own errors: a body that is not JSON (400), or one of another content type (415).
  const err = thrown instanceof HTTPException && thrown.status < 500 ? new ValidationError(thrown.message || 'Unsupported content type') : thrown;
  const status: ContentfulStatusCode =
    err instanceof ValidationError || err instanceof TokenError ? 400
    : err instanceof ForbiddenError ? 403
    : err instanceof NotFoundError ? 404
    : err instanceof CheckInRejected ? 422
    : err instanceof RateLimitError ? 429
    : err instanceof DomainError ? 409
    : 500;
  if (status === 500) {
    console.error('Request failed', { requestId: c.get('requestId') }, err);
    return c.json({ code: 'INTERNAL', message: 'Unexpected error' }, 500);
  }
  if (err instanceof RateLimitError) c.header('Retry-After', String(err.retryAfterSec));
  if (err instanceof LLMOutputError) {
    // Its message says what was wrong with the model's reply, for the log and not for the user.
    console.warn(err.message);
    return c.json({ code: err.code, message: 'ה-AI לא החזיר תשובה תקינה. נסו שוב.' }, status);
  }
  return c.json({ code: (err as DomainError).code, message: err.message }, status);
}
