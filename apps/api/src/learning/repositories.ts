import type { LearningEvent } from '../events/types.js';
import type { Repository } from '../infra/Repository.js';
import type { Concept, ConceptTag } from './types.js';

export interface ConceptRepository extends Repository<Concept> {
  listByCourse(courseId: string): Promise<Concept[]>;
  delete(id: string): Promise<void>;
}

export interface ConceptTagRepository extends Repository<ConceptTag> {
  listByCourse(courseId: string): Promise<ConceptTag[]>;
  delete(id: string): Promise<void>;
}

/** The learning events a learner model may use. An anonymous "I'm lost" tap is never among them (ADR-018). */
export interface LearningEventReader {
  listByCourse(courseId: string): Promise<LearningEvent[]>;
}
