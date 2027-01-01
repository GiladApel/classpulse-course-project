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
  constructor(private readonly sources: { events: LearningEvent[] }[]) {}

  async listByCourse(courseId: string, sessionIds: string[]) {
    return this.sources
      .flatMap((s) => s.events)
      .filter((e) => ('courseId' in e.context ? e.context.courseId === courseId : sessionIds.includes(e.context.sessionId)) && e.verb !== 'lost' && e.verb !== 'asked');
  }

  async listByStudent(studentNumber: string, courseId: string, sessionIds: string[]) {
    return (await this.listByCourse(courseId, sessionIds)).filter((e) => e.actor === studentNumber);
  }
}
