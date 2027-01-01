import type { EventfulRepository, Repository } from '../infra/Repository.js';
import type { Assignment, AssignmentInsights, GuideOutline, GuideStatus, Material, PracticeQuestion, Recording, ReviewGuide, Submission } from './types.js';

export type FileInput = { data: Buffer; filename: string; mimeType: string };

export interface RecordingRepository extends Repository<Recording> {
  listByStatus(statuses: Recording['status'][]): Promise<Recording[]>;
  listBySessions(sessionIds: string[]): Promise<Recording[]>;
  /** The text of an uploaded transcript, a hidden field; '' for a recording, which is never kept. */
  saveTranscript(id: string, transcript: string): Promise<void>;
  getTranscript(id: string): Promise<string>;
}

export interface AssignmentRepository extends Repository<Assignment> {
  /** Stores the homework PDF alongside the record. */
  createWithFile(data: Omit<Assignment, 'id'>, file: FileInput): Promise<Assignment>;
  getFile(id: string): Promise<Buffer>;
  /** The guide is a hidden field; saving it marks the homework ready. */
  saveGuide(id: string, guide: ReviewGuide, outline: GuideOutline): Promise<Assignment>;
  getGuide(id: string): Promise<ReviewGuide | null>;
  listByGuideStatus(status: GuideStatus): Promise<Assignment[]>;
  listByCourse(courseId: string): Promise<Assignment[]>;
  /** Homework of the course without a due date, or due after `since`, whatever the state of its rubric. */
  listDueAfter(courseId: string, since: Date): Promise<Assignment[]>;
  delete(id: string): Promise<void>;
}

export interface SubmissionRepository extends Repository<Submission>, Pick<EventfulRepository<Submission>, 'updateWithEvent'> {
  findByAssignmentAndStudent(assignmentId: string, studentNumber: string): Promise<Submission | null>;
  listByAssignment(assignmentId: string): Promise<Submission[]>;
  /** Who handed in, and the grade of each (null until it is graded), without the reports. */
  listHandIns(assignmentId: string): Promise<{ studentNumber: string; total: number | null }[]>;
  /** API-only (hidden field). */
  saveFingerprint(id: string, fingerprint: number[]): Promise<void>;
  getFingerprints(assignmentId: string): Promise<Map<string, number[]>>;
  listByStatus(status: Submission['status']): Promise<Submission[]>;
  listByFinalStatus(status: Submission['status']): Promise<Submission[]>;
  /** Stores the handed-in files with the hand-in fields. */
  handIn(id: string, data: Partial<Omit<Submission, 'id'>>, files: FileInput[]): Promise<Submission>;
  getFiles(id: string): Promise<FileInput[]>;
}

export interface InsightsRepository {
  upsert(data: Omit<AssignmentInsights, 'id'>): Promise<AssignmentInsights>;
  findByAssignment(assignmentId: string): Promise<AssignmentInsights | null>;
}

export interface PracticeQuestionRepository extends Repository<PracticeQuestion> {
  listBySession(sessionId: string): Promise<PracticeQuestion[]>;
  delete(id: string): Promise<void>;
}

export interface MaterialRepository extends Repository<Material> {
  /** Stores the uploaded file alongside the record. */
  createWithFile(data: Omit<Material, 'id'>, file: FileInput): Promise<Material>;
  listBySession(sessionId: string): Promise<Material[]>;
  getFile(id: string): Promise<FileInput>;
  /** Files whose text the Course Copilot has fully read (hidden field). */
  listIndexed(sessionIds: string[]): Promise<Set<string>>;
  markIndexed(id: string): Promise<void>;
  delete(id: string): Promise<void>;
}
