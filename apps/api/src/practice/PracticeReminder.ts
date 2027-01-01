import type { CourseService } from '../attendance/CourseService.js';
import type { CourseRepository, CourseSlotRepository } from '../attendance/repositories.js';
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

const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Web-push reminders (FR-AP-04): before a weekly meeting, when practice is waiting, at most one a day, and only to who asked. */
export class PracticeReminder {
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

  /** One row per browser. A browser that now belongs to another user moves to that user. */
  async subscribe(student: Participant, { endpoint, p256dh, auth }: Pick<PushSubscription, 'endpoint' | 'p256dh' | 'auth'>): Promise<void> {
    if (!this.sender) throw new ConflictError('PUSH_OFF', 'התזכורות לא זמינות בשרת הזה');
    if (!isPushService(endpoint)) throw new DomainError('INVALID_ENDPOINT', 'הדפדפן הזה לא נתמך');
    const data = { userId: student.id, studentNumber: student.studentNumber, endpoint, p256dh, auth };
    const known = await this.subscriptions.findByEndpoint(endpoint);
    if (known) await this.subscriptions.update(known.id, data);
    else await this.subscriptions.create({ ...data, createdAt: this.clock.now(), remindedDay: '' });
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
    const waiting = new Map((await this.subscriptions.listNotReminded(dayOf(now))).map((s) => [s.id, s]));
    let sent = 0;
    for (const courseId of new Set(soon.map((s) => s.courseId))) {
      const course = waiting.size > 0 ? await this.courses.get(courseId) : null;
      if (!course || (course.termStart && now < course.termStart) || (course.termEnd && now.getTime() > course.termEnd.getTime() + 24 * 3600_000)) continue;
      for (const s of [...waiting.values()]) {
        if (!(await this.members.isMember(courseId, s.studentNumber))) continue;
        const { items } = await this.practice.today(courseId, s.studentNumber);
        if (items.length === 0) continue;
        waiting.delete(s.id);
        const outcome = await this.sender.send(s, {
          title: course.name,
          body: items.length === 1 ? 'שאלה אחת מחכה לך לפני השיעור' : `${items.length} שאלות קצרות מחכות לך לפני השיעור`,
          url: `/course/${courseId}?practice=1`,
        });
        if (outcome === 'gone') await this.subscriptions.delete(s.id);
        else await this.subscriptions.update(s.id, { remindedDay: dayOf(now) });
        if (outcome === 'sent') sent++;
      }
    }
    return sent;
  }
}
