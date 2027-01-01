export class DomainError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class NotFoundError extends DomainError {
  constructor(what: string) {
    super('NOT_FOUND', `${what} not found`);
  }
}

export class ForbiddenError extends DomainError {
  constructor(message = 'Forbidden') {
    super('FORBIDDEN', message);
  }
}

export class ConflictError extends DomainError {}

/** The caller asks too often. */
export class RateLimitError extends DomainError {
  constructor(public readonly retryAfterSec: number) {
    super('TOO_MANY_REQUESTS', retryAfterSec > 90 ? `יותר מדי בקשות. אפשר לנסות שוב בעוד ${Math.ceil(retryAfterSec / 60)} דקות` : 'יותר מדי בקשות. נסו שוב בעוד רגע');
  }
}
