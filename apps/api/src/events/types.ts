/** What a student did, as the past-tense verb of an xAPI statement. `removed` takes back an earlier check-in. */
export type LearningVerb = 'checked-in' | 'removed' | 'lost' | 'answered' | 'checked' | 'graded' | 'asked' | 'practiced';

export type LearningObject = { type: 'lesson' | 'poll' | 'homework' | 'course' | 'question'; id: string };

export interface LearningResult {
  /** Poll and practice answers: null when the poll has no correct answer (an opinion poll). */
  correct?: boolean | null;
  /** 0–1, as in xAPI's `score.scaled`. */
  score?: number;
  /** Homework: the score (0–1) of each section, by its id in the rubric. */
  sections?: Record<string, number>;
}

/**
 * One learning action (ADR-019). A repository writes it in the same transaction as the record of the action itself, so
 * an action without its event, or an event without its action, cannot exist.
 */
export interface LearningEvent {
  at: Date;
  /** The student key. */
  actor: string;
  verb: LearningVerb;
  object: LearningObject;
  /** Where it happened: a lesson (which knows its course), or a course for homework. */
  context: { sessionId: string } | { courseId: string };
  result?: LearningResult;
}
