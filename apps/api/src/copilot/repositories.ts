import type { EventfulRepository } from '../infra/Repository.js';
import type { CopilotQuestion, Passage, PassageDraft } from './types.js';

export interface PassageRepository {
  listByCourse(courseId: string): Promise<Passage[]>;
  create(data: Omit<Passage, 'id'>): Promise<Passage>;
  saveVector(id: string, vector: number[]): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface CopilotQuestionRepository extends Pick<EventfulRepository<CopilotQuestion>, 'createWithEvent'> {
  countByStudentSince(studentNumber: string, since: Date): Promise<number>;
  listByCourseSince(courseId: string, since: Date): Promise<CopilotQuestion[]>;
}

export interface PublishedMaterial {
  /**
   * Everything a course has published, as passages, and the ids of its files. A file in `filesRead` is not read again,
   * because its content never changes: it is only listed in `files`.
   */
  published(courseId: string, filesRead: ReadonlySet<string>): Promise<{ drafts: PassageDraft[]; files: Set<string> }>;
}
