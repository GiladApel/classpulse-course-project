import type { Clock } from '../infra/Clock.js';

interface Kept<T> {
  at: number;
  revision: number;
  value: T;
}

/**
 * Keeps what was computed about a course until the course's concepts or questions change (`revision` grows), or until it
 * is older than `maxAgeMs`. Requests that arrive together share one computation.
 */
export class CourseCache<T> {
  private readonly kept = new Map<string, Promise<Kept<T>>>();

  constructor(
    private readonly compute: (courseId: string) => Promise<T>,
    private readonly revision: (courseId: string) => number,
    private readonly maxAgeMs: number,
    private readonly clock: Clock,
  ) {}

  async get(courseId: string): Promise<T> {
    const known = this.kept.get(courseId);
    if (known) {
      const last = await known.catch(() => null);
      if (last && last.revision === this.revision(courseId) && this.clock.now().getTime() - last.at < this.maxAgeMs) return last.value;
      // Someone else may have started a new one while this one waited.
      if (this.kept.get(courseId) !== known) return (await this.kept.get(courseId)!).value;
    }
    const [at, revision] = [this.clock.now().getTime(), this.revision(courseId)];
    const computing = this.compute(courseId).then((value) => ({ at, revision, value }));
    this.kept.set(courseId, computing);
    return (await computing).value;
  }
}
