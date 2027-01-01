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

export interface PublishedFile {
  id: string;
  sessionId: string;
  /** Nothing more to read: all its passages are stored, or it is a kind of file without text. */
  indexed: boolean;
}

export interface PublishedMaterial {
  /** Everything a course has published, as passages, except its files, which are only listed. */
  published(courseId: string): Promise<{ drafts: PassageDraft[]; files: PublishedFile[] }>;
  /** A file's passages. Its content never changes, so once they are stored (`fileIndexed`) it is not read again. */
  readFile(file: PublishedFile): Promise<PassageDraft[]>;
  fileIndexed(id: string): Promise<void>;
}
