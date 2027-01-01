import type { UserRepository } from '../admin/types.js';
import type { AttendanceRepository, CourseRepository, EnrollmentRepository, SessionRepository } from '../attendance/repositories.js';
import type { Session } from '../attendance/types.js';
import type { AssignmentRepository, SubmissionRepository } from '../content/repositories.js';
import type { PollRepository } from '../engagement/repositories.js';
import type { LearningEvent } from '../events/types.js';
import type { Clock } from '../infra/Clock.js';
import { isStaff } from '../attendance/CourseStaff.js';
import type { QuizQuestionRepository } from '../practice/repositories.js';
import type { ConceptMap, TaggedItem } from './ConceptMap.js';
import { CourseCache } from './CourseCache.js';
import { type MasteryEstimator, SECTION_PASS } from './MasteryEstimator.js';
import type { LearningEventReader } from './repositories.js';
import { RISK, type RiskAssessor, type StudentRecord } from './RiskAssessor.js';
import { type Answer, type Concept, itemKey, type Mastery, type RiskReason } from './types.js';

/** How long a computed class is served before it is computed again, when nothing in its questions changed. */
const CLASS_FRESH_MS = 2 * 60_000;
/** Concepts, tags and questions are read again only after a change, which the revision tells; this is a safety net. */
const MAP_FRESH_MS = 10 * 60_000;

export interface FlaggedStudent {
  studentNumber: string;
  name: string;
  reasons: RiskReason[];
}

/** The whole class in numbers, without a student in them; a percentage is null while there is nothing to count. */
export interface CourseNumbers {
  students: number;
  /** Lessons that were held: ended, with somebody present. */
  lessons: number;
  /** Average share of the class present in a lesson. */
  attendance: number | null;
  /** Share of those present who answered a poll, in the lessons that had one. */
  participation: number | null;
  /** Share of the due homework that was handed in. */
  homework: number | null;
}

/** One concept of the class. `level` is the mean over the students with enough answers, null when there are none. */
export interface ClassConcept {
  id: string;
  name: string;
  explanation: string;
  level: number | null;
  students: number;
  weak: number;
}

export interface ClassInsights {
  students: number;
  flagged: FlaggedStudent[];
  concepts: ClassConcept[];
  /** Concepts the AI proposed that wait for the lecturer. */
  proposed: number;
}

/** A concept on a student's own map. `level` is null until there are enough answers to say anything. */
export interface OwnConcept {
  id: string;
  name: string;
  explanation: string;
  level: number | null;
}

/** What is measured in a course; the same for everyone who looks. */
interface CourseMap {
  /** Accepted, in the order they were taught. */
  concepts: Concept[];
  proposed: number;
  items: Pick<TaggedItem, 'key' | 'conceptIds' | 'guess'>[];
  sessionIds: string[];
  taughtAt: Map<string, Date>;
}

interface Student {
  studentNumber: string;
  name: string;
  /** Nothing before this counts against the student. */
  joinedAt: Date;
}

const enough = (m: Mastery | undefined): m is Mastery => m !== undefined && m.answers >= RISK.minAnswers;
const byTime = <T>(time: (x: T) => Date) => (a: T, b: T) => time(a).getTime() - time(b).getTime();

/**
 * What the learning events say about a course (F12): each student's mastery of each concept, and who may need
 * attention. Nothing is stored: it is computed from the events when someone looks, and the class is kept for two
 * minutes. A student's own map reads only that student's events.
 */
export class CourseInsights {
  private readonly classes: CourseCache<{ insights: ClassInsights; numbers: CourseNumbers }>;
  private readonly maps: CourseCache<CourseMap>;

  constructor(
    private readonly events: LearningEventReader,
    private readonly map: Pick<ConceptMap, 'ensure' | 'revision' | 'list' | 'items'>,
    private readonly courses: Pick<CourseRepository, 'get' | 'listByStaff'>,
    private readonly sessions: Pick<SessionRepository, 'listByCourse'>,
    private readonly enrollments: Pick<EnrollmentRepository, 'listByCourse'>,
    private readonly attendance: Pick<AttendanceRepository, 'listBySession'>,
    private readonly users: Pick<UserRepository, 'listByStudentNumbers'>,
    private readonly assignments: Pick<AssignmentRepository, 'listByCourse'>,
    private readonly submissions: Pick<SubmissionRepository, 'listHandIns'>,
    private readonly quiz: Pick<QuizQuestionRepository, 'listByCourse'>,
    private readonly polls: Pick<PollRepository, 'lessonsWithPoll'>,
    private readonly estimator: MasteryEstimator,
    private readonly risk: RiskAssessor,
    private readonly clock: Clock,
  ) {
    const revision = (courseId: string) => map.revision(courseId);
    this.classes = new CourseCache((id) => this.compute(id), revision, CLASS_FRESH_MS, clock);
    this.maps = new CourseCache((id) => this.readMap(id), revision, MAP_FRESH_MS, clock);
  }

  async ofClass(courseId: string): Promise<ClassInsights> {
    this.map.ensure(courseId);
    return (await this.classes.get(courseId)).insights;
  }

  async numbers(courseId: string): Promise<CourseNumbers> {
    return (await this.classes.get(courseId)).numbers;
  }

  /** How many students need attention in each of the lecturer's courses, for the line on the home page. */
  async attention(userId: string): Promise<{ courseId: string; flagged: number }[]> {
    const result = [];
    // One course at a time: a lecturer's whole semester at once is too much for a small server.
    for (const { id } of await this.courses.listByStaff(userId)) result.push({ courseId: id, flagged: (await this.ofClass(id)).flagged.length });
    return result;
  }

  /**
   * The student's own map, in the order the concepts were taught. It never says that the student was flagged (FR-MS-06),
   * and it leaves out hand-ins: their grade is a draft that only the lecturer sees, and the map would give it away.
   */
  async ofStudent(courseId: string, studentNumber: string): Promise<OwnConcept[]> {
    const own = await this.masteryOf(courseId, studentNumber);
    const { concepts } = await this.maps.get(courseId);
    return concepts.map(({ id, name, explanation }) => {
      const m = own.get(id);
      return { id, name, explanation, level: enough(m) ? m.level : null };
    });
  }

  /** One student's mastery of each concept, by concept id, as that student may know it. `read` are that student's events, if the caller has them. */
  async masteryOf(courseId: string, studentNumber: string, read?: LearningEvent[]): Promise<Map<string, Mastery>> {
    this.map.ensure(courseId);
    const { items, sessionIds } = await this.maps.get(courseId);
    const events = (read ?? (await this.events.listByStudent(studentNumber, courseId, sessionIds))).filter((e) => e.verb !== 'graded');
    return this.estimator.estimate(answersByStudent(events, items).get(studentNumber) ?? []);
  }

  private async readMap(courseId: string): Promise<CourseMap> {
    const [all, tagged, quiz, sessions] = await Promise.all([this.map.list(courseId), this.map.items(courseId), this.quiz.listByCourse(courseId), this.sessions.listByCourse(courseId)]);
    const taughtAt = new Map(sessions.map((l) => [l.id, l.startedAt]));
    const taught = (c: Concept) => taughtAt.get(c.sessionId ?? '')?.getTime() ?? Infinity;
    const order = (a: Concept, b: Concept) => (taught(a) === taught(b) ? 0 : taught(a) - taught(b));
    return {
      concepts: all.filter((c) => c.status === 'accepted').sort(order),
      proposed: all.filter((c) => c.status === 'proposed').length,
      items: [...tagged, ...quiz.map((q) => ({ key: itemKey.quiz(q.id), conceptIds: [q.conceptId], guess: 1 / q.options.length }))],
      sessionIds: sessions.map((l) => l.id),
      taughtAt,
    };
  }

  private async compute(courseId: string): Promise<{ insights: ClassInsights; numbers: CourseNumbers }> {
    const now = this.clock.now();
    const { concepts, proposed, items, taughtAt } = await this.maps.get(courseId);
    const lessons = (await this.sessions.listByCourse(courseId)).sort(byTime((s) => s.startedAt));
    const events = await this.events.listByCourse(courseId, lessons.map((l) => l.id));
    const answers = answersByStudent(events, items);
    const mastery = new Map([...answers].map(([student, list]) => [student, this.estimator.estimate(list)]));
    const attendance = attendanceByLesson(events);
    const students = await this.students(courseId, attendance, lessons);
    const held = lessons.filter((l) => l.status === 'ended' && attendance.get(l.id)?.size);
    const due = await this.dueHomework(courseId, now);

    const record = (s: Student): StudentRecord => ({
      lessons: held.filter((l) => l.startedAt >= s.joinedAt).map((l) => ({ attended: attendance.get(l.id)!.has(s.studentNumber) })),
      concepts: concepts.flatMap((c) => {
        const m = mastery.get(s.studentNumber)?.get(c.id);
        const since = taughtAt.get(c.sessionId ?? '');
        return m && since ? [{ name: c.name, ...m, taughtAt: since }] : [];
      }),
      homework: due.filter((a) => a.dueAt >= s.joinedAt).map((a) => ({ title: a.title, handedIn: a.totals.has(s.studentNumber), total: a.totals.get(s.studentNumber) ?? null })),
    });
    const flagged = students
      .map((s) => ({ studentNumber: s.studentNumber, name: s.name, reasons: this.risk.assess(record(s), now) }))
      .filter((s) => s.reasons.length > 0)
      .sort((a, b) => b.reasons.length - a.reasons.length || a.name.localeCompare(b.name, 'he'));

    const classConcepts = concepts.map((c): ClassConcept => {
      const levels = students.flatMap((s) => {
        const m = mastery.get(s.studentNumber)?.get(c.id);
        return enough(m) ? [m.level] : [];
      });
      const level = levels.length ? levels.reduce((a, b) => a + b, 0) / levels.length : null;
      return { id: c.id, name: c.name, explanation: c.explanation, level, students: levels.length, weak: levels.filter((l) => l < RISK.weakMastery).length };
    });
    return { insights: { students: students.length, flagged, concepts: classConcepts, proposed }, numbers: numbersOf(students, held, attendance, await this.polls.lessonsWithPoll(courseId, held.map((l) => l.id)), pollsAnswered(events), due) };
  }

  /**
   * Homework past its due date, the latest first. Homework that nobody handed in here is nobody's missing work: its
   * rubric failed, or it is handed in somewhere else.
   */
  private async dueHomework(courseId: string, now: Date): Promise<{ title: string; dueAt: Date; totals: Map<string, number | null> }[]> {
    const result = [];
    for (const { id, title, dueAt, guideStatus } of await this.assignments.listByCourse(courseId)) {
      if (!dueAt || dueAt > now || guideStatus !== 'ready') continue;
      const totals = new Map((await this.submissions.listHandIns(id)).map((h) => [h.studentNumber, h.total]));
      if (totals.size > 0) result.push({ title, dueAt, totals });
    }
    return result.sort(byTime((a) => a.dueAt)).reverse();
  }

  /**
   * The class: the roster, or everyone who attended when there is none. A roster row whose student never signed in and
   * never attended has nothing to judge by, so it is left out; so are the lecturer and the assistants, who may have tried the check-in. A
   * student counts from the roster date or the first lesson attended, whichever came first.
   */
  private async students(courseId: string, attendance: Map<string, Set<string>>, lessons: Session[]): Promise<Student[]> {
    const first = new Map<string, Session>();
    for (const lesson of lessons) for (const s of attendance.get(lesson.id) ?? []) if (!first.has(s)) first.set(s, lesson);
    const rows = (await this.enrollments.listByCourse(courseId)).filter((e) => e.studentNumber);
    const accounts = new Map((await this.users.listByStudentNumbers([...new Set([...first.keys(), ...rows.map((e) => e.studentNumber)])])).map((u) => [u.studentNumber, u]));
    const course = await this.courses.get(courseId);
    const isStudent = (number: string) => !course || !isStaff(course, accounts.get(number)?.id ?? '');

    const roster = rows.filter((e) => isStudent(e.studentNumber) && (accounts.has(e.studentNumber) || first.has(e.studentNumber)));
    if (roster.length > 0) {
      return roster.map((e) => {
        const seen = first.get(e.studentNumber)?.startedAt;
        return { studentNumber: e.studentNumber, name: e.name || e.email, joinedAt: seen && seen < e.addedAt ? seen : e.addedAt };
      });
    }
    const attended = [...first].filter(([number]) => isStudent(number));
    // A student the lecturer added by hand may have no account; the attendance list has the name.
    const names = new Map<string, string>();
    for (const id of new Set(attended.filter(([number]) => !accounts.get(number)?.name).map(([, lesson]) => lesson.id))) {
      for (const r of await this.attendance.listBySession(id)) names.set(r.studentNumber, r.studentName);
    }
    return attended.map(([number, lesson]) => ({ studentNumber: number, joinedAt: lesson.startedAt, name: accounts.get(number)?.name || names.get(number) || number }));
  }
}

/** Counts pairs (a student and a lesson or a homework), so a lesson before a student joined is not held against the class. */
function numbersOf(students: Student[], held: Session[], attendance: Map<string, Set<string>>, polled: Set<string>, answered: Map<string, Set<string>>, due: { dueAt: Date; totals: Map<string, unknown> }[]): CourseNumbers {
  const share = (pairs: boolean[]) => (pairs.length ? Math.round((100 * pairs.filter(Boolean).length) / pairs.length) : null);
  const present = (l: Session, s: Student) => attendance.get(l.id)!.has(s.studentNumber);
  return {
    students: students.length,
    lessons: held.length,
    attendance: share(held.flatMap((l) => students.filter((s) => s.joinedAt <= l.startedAt).map((s) => present(l, s)))),
    participation: share(held.filter((l) => polled.has(l.id)).flatMap((l) => students.filter((s) => present(l, s)).map((s) => answered.get(l.id)?.has(s.studentNumber) ?? false))),
    homework: share(due.flatMap((h) => students.filter((s) => s.joinedAt <= h.dueAt).map((s) => h.totals.has(s.studentNumber)))),
  };
}

/** Who answered a poll in each lesson. */
function pollsAnswered(events: LearningEvent[]): Map<Session['id'], Set<string>> {
  const result = new Map<string, Set<string>>();
  for (const e of events) {
    if (e.verb !== 'answered' || !('sessionId' in e.context)) continue;
    const { sessionId } = e.context;
    result.set(sessionId, (result.get(sessionId) ?? new Set()).add(e.actor));
  }
  return result;
}

/** Who was present in each lesson: the last check-in or removal decides. */
export function attendanceByLesson(events: LearningEvent[]): Map<Session['id'], Set<string>> {
  const present = new Map<string, Set<string>>();
  for (const e of [...events].sort(byTime((x) => x.at))) {
    if (e.verb !== 'checked-in' && e.verb !== 'removed') continue;
    const lesson = present.get(e.object.id) ?? new Set<string>();
    present.set(e.object.id, lesson);
    if (e.verb === 'checked-in') lesson.add(e.actor);
    else lesson.delete(e.actor);
  }
  return present;
}

/** The item a poll answer or a practice answer is about; null for every other event. */
export const answeredItem = (e: LearningEvent): string | null => {
  if (e.verb !== 'answered' && e.verb !== 'practiced') return null;
  return e.object.type === 'poll' ? itemKey.poll(e.object.id) : itemKey.quiz(e.object.id);
};

/** Poll and practice answers and homework sections, each with the concepts its question was tagged with. */
export function answersByStudent(events: LearningEvent[], items: Pick<TaggedItem, 'key' | 'conceptIds' | 'guess'>[]): Map<string, Answer[]> {
  const itemOf = new Map(items.map((i) => [i.key, i]));
  const result = new Map<string, Answer[]>();
  const add = (e: LearningEvent, key: string, correct: boolean) => {
    const item = itemOf.get(key);
    if (!item?.conceptIds.length) return;
    const list = result.get(e.actor) ?? [];
    result.set(e.actor, list);
    list.push({ at: e.at, conceptIds: item.conceptIds, correct, guess: item.guess });
  };
  for (const e of events) {
    const answered = answeredItem(e);
    if (answered && typeof e.result?.correct === 'boolean') add(e, answered, e.result.correct);
    if (e.verb === 'checked' || e.verb === 'graded') {
      for (const [section, score] of Object.entries(e.result?.sections ?? {})) {
        // 0 is a section that was not attempted (an answer scores 1 or more): a practice check may be of half the
        // homework, and says nothing about the other half. In the hand-in it is a wrong answer.
        if (score === 0 && e.verb === 'checked') continue;
        add(e, itemKey.section(e.object.id, section), score >= SECTION_PASS);
      }
    }
  }
  return result;
}
