import type { CourseService } from '../attendance/CourseService.js';
import type { CourseRepository, CourseSlotRepository } from '../attendance/repositories.js';
import type { Course } from '../attendance/types.js';
import type { Participant } from '../engagement/types.js';
import type { Clock } from '../infra/Clock.js';
import { dayOf, weekTime } from '../infra/israelTime.js';
import { ConflictError, DomainError } from '../shared/errors.js';
import type { DailyPractice } from './DailyPractice.js';
import { isPushService, type PushSender } from './PushSender.js';
import type { PushSubscriptionRepository } from './repositories.js';
import type { PushSubscription } from './types.js';

/** The reminder goes out this long before the lesson. */
const BEFORE_MIN = 60;
/** A student with nothing waiting is looked at again only after this long. */
const RECHECK_MS = 15 * 60_000;
/** A busy push service is tried this many times. */
const TRIES = 3;
const AT_ONCE = 10;
const BROWSERS_PER_USER = 5;

const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Web-push reminders (FR-AP-04): before a weekly meeting, when practice is waiting, at most one a day, and only to who asked. */
export class PracticeReminder {
  /** Of `day` only: when to look at a browser again for a course, and how many sends to it failed. */
  private day = '';
  private readonly lookAgain = new Map<string, number>();
  private readonly failures = new Map<string, number>();

  constructor(
    private readonly subscriptions: PushSubscriptionRepository,
    private readonly slots: Pick<CourseSlotRepository, 'listByWeekday'>,
    private readonly courses: Pick<CourseRepository, 'get'>,
    private readonly members: Pick<CourseService, 'isMember'>,
    private readonly practice: Pick<DailyPractice, 'today'>,
    /** None when the server has no push keys; the reminder is then not offered. */
    private readonly sender: PushSender | undefined,
    private readonly clock: Clock,
  ) {}

  get publicKey(): string | null {
    return this.sender?.publicKey ?? null;
  }

  /** One row per browser, and the newest few per user. A browser that now belongs to another user moves to that user. */
  async subscribe(student: Participant, { endpoint, p256dh, auth }: Pick<PushSubscription, 'endpoint' | 'p256dh' | 'auth'>): Promise<void> {
    if (!this.sender) throw new ConflictError('PUSH_OFF', 'התזכורות לא זמינות בשרת הזה');
    if (!isPushService(endpoint)) throw new DomainError('INVALID_ENDPOINT', 'הדפדפן הזה לא נתמך');
    const data = { userId: student.id, studentNumber: student.studentNumber, endpoint, p256dh, auth };
    const known = await this.subscriptions.findByEndpoint(endpoint);
    if (known) await this.subscriptions.update(known.id, data);
    else await this.subscriptions.create({ ...data, createdAt: this.clock.now(), remindedDay: '' });
    const mine = (await this.subscriptions.listByUser(student.id)).filter((s) => s.endpoint !== endpoint).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    for (const old of mine.slice(BROWSERS_PER_USER - 1)) await this.subscriptions.delete(old.id);
  }

  /** Whether this browser gets this user's reminders. */
  async isOn(userId: string, endpoint: string): Promise<boolean> {
    return (await this.subscriptions.findByEndpoint(endpoint))?.userId === userId;
  }

  async unsubscribe(userId: string, endpoint: string): Promise<void> {
    const known = await this.subscriptions.findByEndpoint(endpoint);
    if (known?.userId === userId) await this.subscriptions.delete(known.id);
  }

  /** Called every minute. Returns how many reminders were sent. */
  async sendDue(): Promise<number> {
    if (!this.sender) return 0;
    const now = this.clock.now();
    const { weekday, minutes } = weekTime(now);
    const soon = (await this.slots.listByWeekday(weekday)).filter((s) => minutesOf(s.starts) > minutes && minutesOf(s.starts) - minutes <= BEFORE_MIN);
    if (soon.length === 0) return 0;
    if (this.day !== dayOf(now)) {
      this.day = dayOf(now);
      this.lookAgain.clear();
      this.failures.clear();
    }
    let waiting = await this.subscriptions.listNotReminded(this.day);
    let sent = 0;
    for (const { courseId, starts } of soon) {
      const course = waiting.length > 0 ? await this.courses.get(courseId) : null;
      if (!course || (course.termStart && now < course.termStart) || (course.termEnd && now.getTime() > course.termEnd.getTime() + 24 * 3600_000)) continue;
      const ready = waiting.filter((s) => (this.lookAgain.get(`${s.id}:${courseId}`) ?? 0) <= now.getTime());
      for (let i = 0; i < ready.length; i += AT_ONCE) {
        if (weekTime(this.clock.now()).minutes >= minutesOf(starts)) break; // slow sends: the lesson started meanwhile
        const batch = ready.slice(i, i + AT_ONCE);
        // One student's failure stops nobody else's reminder.
        const outcomes = await Promise.all(batch.map((s) => this.remind(s, course).catch((e) => (console.error('Reminder failed:', e), 'skipped' as const))));
        sent += outcomes.filter((o) => o === 'sent').length;
        const handled = new Set(batch.filter((_, n) => outcomes[n] !== 'skipped').map((s) => s.id));
        waiting = waiting.filter((s) => !handled.has(s.id));
      }
    }
    return sent;
  }

  /** `skipped` when there is nothing to remind this student of in this course. */
  private async remind(s: PushSubscription, course: Course): Promise<'sent' | 'gone' | 'failed' | 'skipped'> {
    const items = (await this.members.isMember(course.id, s.studentNumber)) ? (await this.practice.today(course.id, s.studentNumber)).items : [];
    if (items.length === 0) {
      this.lookAgain.set(`${s.id}:${course.id}`, this.clock.now().getTime() + RECHECK_MS);
      return 'skipped';
    }
    // Recorded before it is sent: if one of the two fails, a missing reminder is better than one every minute.
    await this.subscriptions.update(s.id, { remindedDay: this.day });
    const outcome = await this.sender!.send(s, {
      title: course.name,
      body: items.length === 1 ? 'שאלה אחת מחכה לך לפני השיעור' : `${items.length} שאלות קצרות מחכות לך לפני השיעור`,
      url: `/course/${course.id}?practice=1`,
    });
    if (outcome === 'gone') await this.subscriptions.delete(s.id);
    if (outcome === 'failed') {
      const failures = (this.failures.get(s.id) ?? 0) + 1;
      this.failures.set(s.id, failures);
      if (failures < TRIES) await this.subscriptions.update(s.id, { remindedDay: s.remindedDay });
    }
    return outcome;
  }
}
