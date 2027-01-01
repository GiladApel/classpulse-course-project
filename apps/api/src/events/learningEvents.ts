import type { AttendanceRecord } from '../attendance/types.js';
import type { Assignment, HomeworkReport } from '../content/types.js';
import type { LostSignal, Poll } from '../engagement/types.js';
import type { LearningEvent } from './types.js';

const lesson = (id: string) => ({ type: 'lesson' as const, id });

/** Every learning event the system records, each built from the action it describes. */
export const learningEvents = {
  checkedIn: (r: Pick<AttendanceRecord, 'sessionId' | 'studentNumber'>, at: Date): LearningEvent => ({
    at,
    actor: r.studentNumber,
    verb: 'checked-in',
    object: lesson(r.sessionId),
    context: { sessionId: r.sessionId },
  }),

  removed: (r: Pick<AttendanceRecord, 'sessionId' | 'studentNumber'>, at: Date): LearningEvent => ({ ...learningEvents.checkedIn(r, at), verb: 'removed' }),

  lost: (s: Pick<LostSignal, 'sessionId' | 'studentNumber' | 'at'>): LearningEvent => ({
    at: s.at,
    actor: s.studentNumber,
    verb: 'lost',
    object: lesson(s.sessionId),
    context: { sessionId: s.sessionId },
  }),

  answered: (poll: Pick<Poll, 'id' | 'sessionId' | 'correctIndex'>, studentNumber: string, optionIndex: number, at: Date): LearningEvent => ({
    at,
    actor: studentNumber,
    verb: 'answered',
    object: { type: 'poll', id: poll.id },
    context: { sessionId: poll.sessionId },
    result: { correct: poll.correctIndex === null ? null : optionIndex === poll.correctIndex },
  }),

  /** A question to the Course Copilot; its text stays out of the event. */
  asked: (q: { courseId: string; studentNumber: string; at: Date }): LearningEvent => ({
    at: q.at,
    actor: q.studentNumber,
    verb: 'asked',
    object: { type: 'course', id: q.courseId },
    context: { courseId: q.courseId },
  }),

  /** An answer in the daily practice: to a question of the course's bank, or to a poll of a past lesson. */
  practiced: (courseId: string, studentNumber: string, item: string, correct: boolean, at: Date): LearningEvent => {
    const [kind, id] = item.split(':');
    return { at, actor: studentNumber, verb: 'practiced', object: { type: kind === 'poll' ? 'poll' : 'question', id }, context: { courseId }, result: { correct } };
  },

  /** A practice check, or (`graded`) the hand-in. */
  reviewed: (verb: 'checked' | 'graded', assignment: Pick<Assignment, 'id' | 'courseId'>, studentNumber: string, review: { report: HomeworkReport; total: number }, at: Date): LearningEvent => ({
    at,
    actor: studentNumber,
    verb,
    object: { type: 'homework', id: assignment.id },
    context: { courseId: assignment.courseId },
    result: { score: review.total / 100, sections: Object.fromEntries(review.report.marks.map((m) => [m.id, m.score / 100])) },
  }),
};
