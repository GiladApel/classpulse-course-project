import type { UserRepository } from '../admin/types.js';
import type { CourseRepository, EnrollmentRepository, SessionRepository } from '../attendance/repositories.js';
import type { Session } from '../attendance/types.js';
import type { AssignmentRepository, SubmissionRepository } from '../content/repositories.js';
import type { LearningEvent } from '../events/types.js';
import type { Clock } from '../infra/Clock.js';
import type { ConceptMap, TaggedItem } from './ConceptMap.js';
import { type MasteryEstimator, SECTION_PASS } from './MasteryEstimator.js';
import type { LearningEventReader } from './repositories.js';
import { RISK, type RiskAssessor, type StudentRecord } from './RiskAssessor.js';
import { type Answer, type Concept, itemKey, type Mastery, type RiskReason } from './types.js';

/** How long a computed course is served before the events are read again. */
const FRESH_MS = 30_000;

export interface FlaggedStudent {
  studentNumber: string;
  name: string;
  reasons: RiskReason[];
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

interface Snapshot {
  at: number;
  revision: number;
  insights: ClassInsights;
  concepts: Concept[];
  mastery: Map<string, Map<string, Mastery>>;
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
 * What the learning events say about a course (F12, F13): each student's mastery of each concept, and who may need
 * attention. Nothing is stored: it is computed from the events when someone looks, and kept for half a minute.
 */
export class CourseInsights {
  private readonly snapshots = new Map<string, Promise<Snapshot>>();

  constructor(
    private readonly events: LearningEventReader,
    private readonly map: Pick<ConceptMap, 'ensure' | 'revision' | 'list' | 'items'>,
    private readonly courses: Pick<CourseRepository, 'listByLecturer'>,
    private readonly sessions: Pick<SessionRepository, 'listByCourse'>,
    private readonly enrollments: Pick<EnrollmentRepository, 'listByCourse'>,
    private readonly users: Pick<UserRepository, 'findByStudentNumber'>,
    private readonly assignments: Pick<AssignmentRepository, 'listByCourse'>,
    private readonly submissions: Pick<SubmissionRepository, 'listByAssignment'>,
    private readonly estimator: MasteryEstimator,
    private readonly risk: RiskAssessor,
    private readonly clock: Clock,
  ) {}

  async ofClass(courseId: string): Promise<ClassInsights> {
    return (await this.snapshot(courseId)).insights;
  }

  /** How many students need attention in each of the lecturer's courses, for the line on the home page. */
  async attention(lecturerId: string): Promise<{ courseId: string; flagged: number }[]> {
    const courses = await this.courses.listByLecturer(lecturerId);
    return Promise.all(courses.map(async ({ id }) => ({ courseId: id, flagged: (await this.ofClass(id)).flagged.length })));
  }

  /** The student's own map, in the order the concepts were taught. It never says that the student was flagged (FR-MS-06). */
  async ofStudent(courseId: string, studentNumber: string): Promise<OwnConcept[]> {
    const { concepts, mastery } = await this.snapshot(courseId);
    const own = mastery.get(studentNumber);
    return concepts.map(({ id, name, explanation }) => {
      const m = own?.get(id);
      return { id, name, explanation, level: enough(m) ? m.level : null };
    });
  }

  private async snapshot(courseId: string): Promise<Snapshot> {
    this.map.ensure(courseId);
    const known = this.snapshots.get(courseId);
    if (known) {
      const snapshot = await known.catch(() => null);
      if (snapshot && snapshot.revision === this.map.revision(courseId) && this.clock.now().getTime() - snapshot.at < FRESH_MS) return snapshot;
      // Someone else may have started a new one while this one waited.
      if (this.snapshots.get(courseId) !== known) return this.snapshots.get(courseId)!;
    }
    const computing = this.compute(courseId);
    this.snapshots.set(courseId, computing);
    return computing;
  }

  private async compute(courseId: string): Promise<Snapshot> {
    const now = this.clock.now();
    const revision = this.map.revision(courseId);
    const [events, allConcepts, items, sessions, homework] = await Promise.all([
      this.events.listByCourse(courseId),
      this.map.list(courseId),
      this.map.items(courseId),
      this.sessions.listByCourse(courseId),
      this.assignments.listByCourse(courseId),
    ]);
    const lessons = sessions.sort(byTime((s) => s.startedAt));
    const taughtAt = new Map(lessons.map((l) => [l.id, l.startedAt]));
    const concepts = allConcepts
      .filter((c) => c.status === 'accepted')
      .sort(byTime((c) => taughtAt.get(c.sessionId ?? '') ?? now));

    const answers = answersByStudent(events, items);
    const mastery = new Map([...answers].map(([student, list]) => [student, this.estimator.estimate(list)]));
    const attendance = attendanceByLesson(events);
    const students = await this.students(courseId, attendance, taughtAt);

    const held = lessons.filter((l) => l.status === 'ended' && attendance.get(l.id)?.size);
    const due = await Promise.all(
      homework
        .filter((a) => a.dueAt && a.dueAt <= now)
        .sort(byTime((a) => a.dueAt!))
        .reverse()
        .map(async (a) => ({ ...a, handIns: new Map((await this.submissions.listByAssignment(a.id)).filter((s) => s.handedInAt).map((s) => [s.studentNumber, s.finalTotal])) })),
    );
    const record = (s: Student): StudentRecord => ({
      lessons: held.filter((l) => l.startedAt >= s.joinedAt).map((l) => ({ attended: attendance.get(l.id)!.has(s.studentNumber) })),
      concepts: concepts.flatMap((c) => {
        const m = mastery.get(s.studentNumber)?.get(c.id);
        const since = taughtAt.get(c.sessionId ?? '');
        return m && since ? [{ name: c.name, ...m, taughtAt: since }] : [];
      }),
      homework: due.filter((a) => a.dueAt! >= s.joinedAt).map((a) => ({ title: a.title, handedIn: a.handIns.has(s.studentNumber), total: a.handIns.get(s.studentNumber) ?? null })),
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
    return {
      at: now.getTime(),
      revision,
      concepts,
      mastery,
      insights: { students: students.length, flagged, concepts: classConcepts, proposed: allConcepts.filter((c) => c.status === 'proposed').length },
    };
  }

  /**
   * The class: the roster, or everyone who attended when there is none. A roster row whose student never signed in has
   * no events to judge by, so it is left out. A student counts from the roster date or the first lesson attended,
   * whichever came first.
   */
  private async students(courseId: string, attendance: Map<string, Set<string>>, startedAt: Map<string, Date>): Promise<Student[]> {
    const firstSeen = new Map<string, Date>();
    for (const [lesson, present] of attendance) {
      const at = startedAt.get(lesson);
      if (!at) continue;
      for (const s of present) if (!firstSeen.has(s) || at < firstSeen.get(s)!) firstSeen.set(s, at);
    }
    const roster = (await this.enrollments.listByCourse(courseId)).filter((e) => e.studentNumber);
    if (roster.length > 0) {
      return roster.map((e) => {
        const seen = firstSeen.get(e.studentNumber);
        return { studentNumber: e.studentNumber, name: e.name || e.email, joinedAt: seen && seen < e.addedAt ? seen : e.addedAt };
      });
    }
    return Promise.all([...firstSeen].map(async ([studentNumber, joinedAt]) => ({ studentNumber, joinedAt, name: (await this.users.findByStudentNumber(studentNumber))?.name ?? studentNumber })));
  }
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

/** Poll answers and homework sections, each with the concepts its question was tagged with. */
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
    if (e.verb === 'answered' && typeof e.result?.correct === 'boolean') add(e, itemKey.poll(e.object.id), e.result.correct);
    if (e.verb === 'checked' || e.verb === 'graded') {
      for (const [section, score] of Object.entries(e.result?.sections ?? {})) add(e, itemKey.section(e.object.id, section), score >= SECTION_PASS);
    }
  }
  return result;
}
