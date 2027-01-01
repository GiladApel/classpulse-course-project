import type { SessionRepository } from '../attendance/repositories.js';
import type { Participant } from '../engagement/types.js';
import { learningEvents } from '../events/learningEvents.js';
import type { LearningEvent } from '../events/types.js';
import type { Clock } from '../infra/Clock.js';
import { dayOf } from '../infra/israelTime.js';
import { KeyedLock } from '../infra/KeyedLock.js';
import { answeredItem, type CourseInsights } from '../learning/CourseInsights.js';
import type { LearningEventReader } from '../learning/repositories.js';
import { ConflictError, DomainError } from '../shared/errors.js';
import { DAILY_QUESTIONS, type DailySet, type PracticeScheduler } from './PracticeScheduler.js';
import type { QuizBank } from './QuizBank.js';
import type { PracticeAnswerRepository } from './repositories.js';
import type { PracticeAnswer, PracticeItem, Review } from './types.js';

export interface Today extends DailySet {
  /** Questions answered today. */
  done: number;
}

export interface PracticeResult {
  /** The option that counts: the first one the student sent for this question today. */
  chosenIndex: number;
  correct: boolean;
  correctIndex: number;
  explanation: string;
}

/** A student's practice for today (FR-AP-01, FR-AP-03). The schedule is not stored: it is replayed from the learning events. */
export class DailyPractice {
  private readonly answering = new KeyedLock();

  constructor(
    private readonly bank: Pick<QuizBank, 'practicable'>,
    private readonly answers: PracticeAnswerRepository,
    private readonly events: Pick<LearningEventReader, 'listByStudent'>,
    private readonly sessions: Pick<SessionRepository, 'listByCourse'>,
    private readonly insights: Pick<CourseInsights, 'masteryOf'>,
    private readonly scheduler: PracticeScheduler,
    private readonly clock: Clock,
  ) {}

  async today(courseId: string, studentNumber: string): Promise<Today> {
    const now = this.clock.now();
    const items = await this.bank.practicable(courseId);
    if (items.length === 0) return { items: [], nextDay: null, done: 0 };
    const events = await this.eventsOf(courseId, studentNumber);
    const mastery = await this.insights.masteryOf(courseId, studentNumber, events);
    const done = events.filter((e) => e.verb === 'practiced' && dayOf(e.at) === dayOf(now)).length;
    return { ...this.scheduler.select(items, reviewsOf(events), mastery, now, DAILY_QUESTIONS - done), done };
  }

  /**
   * Marks an answer and records it with its learning event. Sending the same question again on the same day returns the
   * first result. A question that is not due is refused: whoever knows its answer could raise their mastery every day.
   */
  async answer(courseId: string, student: Participant, key: string, optionIndex: number): Promise<PracticeResult> {
    const item = (await this.bank.practicable(courseId)).find((i) => i.key === key);
    if (!item) throw new ConflictError('QUESTION_GONE', 'השאלה הזאת כבר לא בתרגול');
    if (optionIndex >= item.options.length) throw new DomainError('INVALID_OPTION', 'אין תשובה כזאת');
    return this.answering.run(`${courseId}:${student.studentNumber}`, async () => {
      const now = this.clock.now();
      const day = dayOf(now);
      const today = await this.answers.listOfDay(courseId, student.studentNumber, day);
      const before = today.find((a) => a.item === key);
      if (before) return result(item, before);
      if (today.length >= DAILY_QUESTIONS) throw new ConflictError('PRACTICE_DONE', 'סיימת את התרגול להיום');
      const reviews = reviewsOf(await this.eventsOf(courseId, student.studentNumber)).filter((r) => r.item === key);
      if (reviews.length > 0 && this.scheduler.dueDay(reviews) > day) throw new ConflictError('NOT_DUE', 'השאלה הזאת תחזור ביום אחר');
      const correct = optionIndex === item.correctIndex;
      await this.answers.createWithEvent(
        { courseId, studentId: student.id, studentNumber: student.studentNumber, item: key, optionIndex, correct, day, answeredAt: now },
        learningEvents.practiced(courseId, student.studentNumber, key, correct, now),
      );
      return result(item, { optionIndex, correct });
    });
  }

  private async eventsOf(courseId: string, studentNumber: string): Promise<LearningEvent[]> {
    const lessons = (await this.sessions.listByCourse(courseId)).map((l) => l.id);
    return this.events.listByStudent(studentNumber, courseId, lessons);
  }
}

const result = ({ correctIndex, explanation }: PracticeItem, { optionIndex, correct }: Pick<PracticeAnswer, 'optionIndex' | 'correct'>): PracticeResult => ({ chosenIndex: optionIndex, correct, correctIndex, explanation });

/** Poll answers in a lesson count as a first review of that poll. */
const reviewsOf = (events: LearningEvent[]): Review[] =>
  events.flatMap((e) => {
    const item = answeredItem(e);
    return item && typeof e.result?.correct === 'boolean' ? [{ item, correct: e.result.correct, at: e.at }] : [];
  });
