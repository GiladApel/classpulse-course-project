import type { CourseTutor } from '../ai/CourseTutor.js';
import type { FeedClusterer } from '../ai/FeedClusterer.js';
import type { HomeworkGuard } from '../ai/HomeworkGuard.js';
import type { CourseService } from '../attendance/CourseService.js';
import type { SessionRepository } from '../attendance/repositories.js';
import type { Course } from '../attendance/types.js';
import type { MaterialRepository } from '../content/repositories.js';
import type { Participant } from '../engagement/types.js';
import { learningEvents } from '../events/learningEvents.js';
import type { Clock } from '../infra/Clock.js';
import { KeyedLock } from '../infra/KeyedLock.js';
import { ConflictError, DomainError } from '../shared/errors.js';
import type { RetrievalService } from './CourseLibrary.js';
import type { OpenHomework } from './OpenHomework.js';
import type { CopilotQuestionRepository } from './repositories.js';
import type { AnswerSource, CopilotAnswer, Passage } from './types.js';

export const PASSAGES_PER_QUESTION = 6;
/** Per student per day: each question costs two or three calls to the model (risk R-13). */
export const DAILY_QUESTIONS = 40;
/** Questions of fewer students than this in a week are not grouped: the lecturer could guess who asked. */
export const MIN_STUDENTS_FOR_TOPICS = 3;
const DAY_MS = 24 * 3600_000;
/** A question this short may be a follow-up ("and in Java?") that means little without the question before it. */
const SHORT_QUESTION_WORDS = 6;

export interface WeeklyTopics {
  questions: number;
  topics: { title: string; summary: string; questions: number }[];
}

/** Answers a course member's question from the course's published material (F11). */
export class CourseCopilot {
  /** One question of a student at a time, so questions sent together cannot pass the daily limit. */
  private readonly asking = new KeyedLock();
  private readonly topicsOf = new Map<string, { newest: string; result: WeeklyTopics }>();

  constructor(
    private readonly library: RetrievalService,
    private readonly guard: Pick<HomeworkGuard, 'sectionAskedFor'>,
    private readonly tutor: Pick<CourseTutor, 'answer'>,
    private readonly questions: CopilotQuestionRepository,
    private readonly homework: Pick<OpenHomework, 'of'>,
    private readonly membership: Pick<CourseService, 'requireMember'>,
    private readonly sessions: Pick<SessionRepository, 'get'>,
    private readonly materials: Pick<MaterialRepository, 'get'>,
    private readonly clusterer: Pick<FeedClusterer, 'cluster'>,
    private readonly clock: Clock,
  ) {}

  /** `student` is null for the course's lecturer, whose questions are neither limited nor kept. */
  ask(course: Course, student: Participant | null, question: string, earlier: string[]): Promise<CopilotAnswer> {
    return student ? this.asking.run(student.studentNumber, () => this.reply(course, student, question, earlier)) : this.reply(course, null, question, earlier);
  }

  private async reply(course: Course, student: Participant | null, question: string, earlier: string[]): Promise<CopilotAnswer> {
    const text = question.trim();
    if (!text) throw new DomainError('EMPTY_QUESTION', 'כתבו שאלה');
    const now = this.clock.now();
    if (student) {
      await this.membership.requireMember(course.id, student.studentNumber);
      const today = await this.questions.countByStudentSince(student.studentNumber, new Date(now.getTime() - DAY_MS));
      if (today >= DAILY_QUESTIONS) throw new ConflictError('DAILY_LIMIT', `אפשר לשאול עד ${DAILY_QUESTIONS} שאלות ביום. נסו שוב מחר`);
    }
    // If the guard cannot decide, its error goes to the student: answering without it could hand out a solution.
    const [homework, passages] = await Promise.all([
      this.homework.of(course.id, student?.studentNumber ?? null).then((open) => this.guard.sectionAskedFor(text, earlier, open)),
      this.find(course.id, text, earlier.at(-1)),
    ]);
    const answer = await this.compose(text, earlier, passages, homework !== null);
    if (student) {
      const row = { courseId: course.id, studentNumber: student.studentNumber, text, outcome: answer.outcome, at: now };
      await this.questions.createWithEvent(row, learningEvents.asked(row));
    }
    return answer;
  }

  /** A short question is searched alone and together with the one before it, because only its meaning tells whether it follows it. */
  private async find(courseId: string, question: string, before?: string): Promise<Passage[]> {
    const search = (text: string) => this.library.search(courseId, text, PASSAGES_PER_QUESTION);
    if (!before || question.split(/\s+/).length > SHORT_QUESTION_WORDS) return search(question);
    const [alone, together] = await Promise.all([search(question), search(`${before} ${question}`)]);
    const mixed = alone.flatMap((p, i) => [p, ...together.slice(i, i + 1)]).concat(together);
    return [...new Map(mixed.map((p) => [p.key, p])).values()].slice(0, PASSAGES_PER_QUESTION);
  }

  private async compose(question: string, earlier: string[], passages: Passage[], homework: boolean): Promise<CopilotAnswer> {
    if (passages.length > 0) {
      const sources = await Promise.all(passages.map((p) => this.source(p)));
      const reply = await this.tutor.answer(
        question,
        earlier,
        passages.map((p, i) => ({ text: p.text, label: CourseCopilot.label(sources[i]) })),
        homework ? 'guide' : 'answer',
      );
      if (reply) return { outcome: homework ? 'guided' : 'answered', text: reply.text, sources: CourseCopilot.distinct(reply.cited.map((i) => sources[i])) };
    }
    return homework
      ? { outcome: 'guided', text: 'זו שאלה מהמטלה הפתוחה, אז לא אפתור אותה. אפשר לשאול אותי על הנושאים שהיא בנויה עליהם.', sources: [] }
      : { outcome: 'uncovered', text: '', sources: [] };
  }

  private async source({ sessionId, kind, startSec, materialId, page }: Passage): Promise<AnswerSource> {
    const [lesson, file] = await Promise.all([this.sessions.get(sessionId), materialId ? this.materials.get(materialId) : null]);
    return { sessionId, kind, startSec, materialId, page, lessonTitle: lesson?.title ?? '', fileTitle: file?.title };
  }

  private static label(s: AnswerSource): string {
    if (s.fileTitle) return `${s.lessonTitle}, ${s.fileTitle}, page ${s.page}`;
    return s.startSec === undefined ? s.lessonTitle : `${s.lessonTitle}, minute ${Math.floor(s.startSec / 60)}`;
  }

  /** Two passages of the same minute or page are one source to the student. */
  private static distinct(sources: AnswerSource[]): AnswerSource[] {
    const seen = new Set<string>();
    return sources.filter((s) => {
      const place = `${s.sessionId}|${s.materialId ?? s.kind}|${s.page ?? (s.startSec === undefined ? '' : Math.floor(s.startSec / 60))}`;
      return !seen.has(place) && seen.add(place);
    });
  }

  /** What the course asked in the last seven days, grouped into topics, without names (FR-CP-06). */
  async weeklyTopics(courseId: string): Promise<WeeklyTopics> {
    const week = await this.questions.listByCourseSince(courseId, new Date(this.clock.now().getTime() - 7 * DAY_MS));
    if (new Set(week.map((q) => q.studentNumber)).size < MIN_STUDENTS_FOR_TOPICS) return { questions: week.length, topics: [] };
    const newest = `${week.length}:${week.at(-1)!.id}`;
    const known = this.topicsOf.get(courseId);
    if (known?.newest === newest) return known.result;
    const themes = await this.clusterer.cluster(week);
    const result = { questions: week.length, topics: themes.map((t) => ({ title: t.title, summary: t.summary, questions: t.postIds.length })).sort((a, b) => b.questions - a.questions) };
    this.topicsOf.set(courseId, { newest, result });
    return result;
  }
}
