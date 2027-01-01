import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { RateLimitError } from '../shared/errors.js';
import { FixedClock } from './Clock.js';
import { RateLimiter } from './RateLimiter.js';

describe('RateLimiter', () => {
  const clock = () => new FixedClock(new Date('2027-01-01T10:00:00Z'));
  const tries = (limiter: RateLimiter, n: number, key = 'a') =>
    Array.from({ length: n }, () => {
      try {
        limiter.take(key);
        return true;
      } catch (e) {
        expect(e).toBeInstanceOf(RateLimitError);
        return false;
      }
    }).filter(Boolean).length;

  it('allows a burst, then a little at a time, and each key has its own', () => {
    const time = clock();
    const limiter = new RateLimiter(time, 3, 60_000);
    expect(tries(limiter, 5)).toBe(3);
    expect(tries(limiter, 1, 'b')).toBe(1);
    time.advance(19_999);
    expect(tries(limiter, 1)).toBe(0);
    time.advance(1);
    expect(tries(limiter, 2)).toBe(1);
    expect(new RateLimitError(1).message).toBe('יותר מדי בקשות. נסו שוב בעוד רגע');
    expect(new RateLimitError(121).message).toContain('בעוד 3 דקות');
  });

  it('says how long to wait, and waiting that long is enough', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 50 }), fc.integer({ min: 1000, max: 86_400_000 }), fc.integer({ min: 0, max: 5000 }), (burst, windowMs, pause) => {
        const time = clock();
        const limiter = new RateLimiter(time, burst, windowMs);
        tries(limiter, burst);
        time.advance(Math.min(pause, windowMs / burst / 2));
        let wait = 0;
        try {
          limiter.take('a');
        } catch (e) {
          wait = (e as RateLimitError).retryAfterSec;
        }
        expect(wait).toBeGreaterThan(0);
        time.advance(wait * 1000);
        expect(tries(limiter, 1)).toBe(1);
      }),
    );
  });

  it('never allows more than two bursts in one window', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 3000 }), { maxLength: 200 }), (gaps) => {
        const time = clock();
        const limiter = new RateLimiter(time, 5, 60_000);
        let elapsed = 0;
        let allowed = 0;
        for (const gap of gaps) {
          if (elapsed + gap > 60_000) break;
          elapsed += gap;
          time.advance(gap);
          allowed += tries(limiter, 1);
        }
        expect(allowed).toBeLessThanOrEqual(10);
      }),
    );
  });
});
