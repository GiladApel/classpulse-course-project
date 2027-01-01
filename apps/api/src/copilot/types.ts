/** Where a passage comes from: what the student opens to check the answer. */
export interface PassageSource {
  sessionId: string;
  kind: 'transcript' | 'summary' | 'file' | 'practice' | 'poll';
  /** Seconds into the lecture, for a transcript or a summary's chapter. */
  startSec?: number;
  /** The file and its page (from 1). */
  materialId?: string;
  page?: number;
}

/** A piece of published course material, small enough to read at a glance and to cite. */
export interface PassageDraft extends PassageSource {
  /** Stable within the course: the same piece of the same material keeps its key. */
  key: string;
  text: string;
}

export interface Passage extends PassageDraft {
  id: string;
  courseId: string;
  /** Unit length; empty while the embedding service was unavailable (keyword search still finds the passage). */
  vector: number[];
}

export type CopilotOutcome = 'answered' | 'uncovered' | 'guided';

/** Kept for the lecturer's weekly topics and the daily limit; its author is never shown. */
export interface CopilotQuestion {
  id: string;
  courseId: string;
  studentNumber: string;
  text: string;
  outcome: CopilotOutcome;
  at: Date;
}

/** A source as the student sees it: a link to the lesson at a minute, or to a page of a file. */
export interface AnswerSource extends PassageSource {
  lessonTitle: string;
  /** The file's name. */
  fileTitle?: string;
}

export interface CopilotAnswer {
  outcome: CopilotOutcome;
  /** Empty when the material does not cover the question. */
  text: string;
  sources: AnswerSource[];
}
