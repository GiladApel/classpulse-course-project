import type { SessionRepository } from '../../attendance/repositories.js';
import type { LearningEvent } from '../../events/types.js';
import type { ConceptRepository, ConceptTagRepository, LearningEventReader } from '../../learning/repositories.js';
import type { Concept, ConceptTag } from '../../learning/types.js';
import { InMemoryRepository } from '../InMemoryRepository.js';

export class InMemoryConceptRepository extends InMemoryRepository<Concept> implements ConceptRepository {
  async listByCourse(courseId: string) {
    return this.all().filter((c) => c.courseId === courseId);
  }

  async delete(id: string) {
    this.items.delete(id);
  }
}

export class InMemoryConceptTagRepository extends InMemoryRepository<ConceptTag> implements ConceptTagRepository {
  async listByCourse(courseId: string) {
    return this.all().filter((t) => t.courseId === courseId);
  }

  async delete(id: string) {
    this.items.delete(id);
  }
}

/** Reads the events the other in-memory repositories wrote. */
export class InMemoryLearningEventReader implements LearningEventReader {
  constructor(
    private readonly sources: { events: LearningEvent[] }[],
    private readonly sessions: Pick<SessionRepository, 'get'>,
  ) {}

  async listByCourse(courseId: string) {
    const result: LearningEvent[] = [];
    for (const e of this.sources.flatMap((s) => s.events)) {
      const course = 'courseId' in e.context ? e.context.courseId : (await this.sessions.get(e.context.sessionId))?.courseId;
      if (course === courseId && e.verb !== 'lost' && e.verb !== 'asked') result.push(e);
    }
    return result;
  }
}
