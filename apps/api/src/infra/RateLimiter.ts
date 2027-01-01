import { RateLimitError } from '../shared/errors.js';
import type { Clock } from './Clock.js';

/** For one user. A lecturer's open lesson page asks about 30 times a minute. */
export const REQUESTS_PER_MINUTE = 300;
/** For one user, over all the routes that call the AI. */
export const AI_LIMITS = { per10Minutes: 20, perDay: 100 };

const MAX_KEYS = 10_000;

/**
 * A token bucket per key: `burst` requests at once, and `burst` more over every `windowMs`, a little at a time.
 * In memory, like `KeyedLock`: valid because the API runs as a single instance.
 */
export class RateLimiter {
  private readonly buckets = new Map<string, { tokens: number; at: number }>();

  constructor(
    private readonly clock: Clock,
    private readonly burst: number,
    private readonly windowMs: number,
  ) {}

  /** Uses one token, or throws with the time until there is one. */
  take(key: string): void {
    const now = this.clock.now().getTime();
    const tokens = this.tokensAt(key, now);
    if (tokens < 1) throw new RateLimitError(Math.ceil(((1 - tokens) * this.windowMs) / this.burst / 1000));
    if (this.buckets.size >= MAX_KEYS && !this.buckets.has(key)) this.forgetFull(now);
    this.buckets.set(key, { tokens: tokens - 1, at: now });
  }

  private tokensAt(key: string, now: number): number {
    const b = this.buckets.get(key);
    return b ? Math.min(this.burst, b.tokens + (Math.max(0, now - b.at) * this.burst) / this.windowMs) : this.burst;
  }

  /** A full bucket says the same as no bucket. */
  private forgetFull(now: number): void {
    for (const key of this.buckets.keys()) if (this.tokensAt(key, now) >= this.burst) this.buckets.delete(key);
  }
}
