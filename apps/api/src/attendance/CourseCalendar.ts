import { randomBytes } from 'node:crypto';
import type { AssignmentRepository } from '../content/repositories.js';
import type { Clock } from '../infra/Clock.js';
import { addDays, dayOf, weekTime } from '../infra/israelTime.js';
import { KeyedLock } from '../infra/KeyedLock.js';
import { NotFoundError } from '../shared/errors.js';
import type { CourseRepository, CourseSlotRepository } from './repositories.js';
import type { Course } from './types.js';

const KEY = /^[\w-]{32}$/;
/** How far ahead the meetings go when the lecturer set no end of term. */
const OPEN_TERM_DAYS = 180;

/** Israel's clock: summer time from the Friday before the last Sunday of March until the last Sunday of October. */
const TIMEZONE = [
  'BEGIN:VTIMEZONE',
  'TZID:Asia/Jerusalem',
  'BEGIN:DAYLIGHT',
  'DTSTART:20130329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=FR;BYMONTHDAY=23,24,25,26,27,28,29',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0300',
  'TZNAME:IDT',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'DTSTART:20131027T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'TZOFFSETFROM:+0300',
  'TZOFFSETTO:+0200',
  'TZNAME:IST',
  'END:STANDARD',
  'END:VTIMEZONE',
];

/**
 * A course's weekly meetings and homework due dates as an iCalendar feed (FR-IN-04). A calendar app cannot sign in, so
 * the address holds a random key that only the course's members are given, and the feed holds nothing about a person.
 */
export class CourseCalendar {
  private readonly lock = new KeyedLock();

  constructor(
    private readonly courses: Pick<CourseRepository, 'calendarKey' | 'setCalendarKey' | 'findByCalendarKey'>,
    private readonly slots: Pick<CourseSlotRepository, 'listByCourse'>,
    private readonly assignments: Pick<AssignmentRepository, 'listByCourse'>,
    private readonly clock: Clock,
  ) {}

  /** The course's key, made when somebody first asks for it. */
  key(courseId: string): Promise<string> {
    return this.lock.run(courseId, async () => {
      const existing = await this.courses.calendarKey(courseId);
      if (existing) return existing;
      const key = randomBytes(24).toString('base64url');
      await this.courses.setCalendarKey(courseId, key);
      return key;
    });
  }

  async feed(key: string): Promise<string> {
    const course = KEY.test(key) ? await this.courses.findByCalendarKey(key) : null;
    if (!course) throw new NotFoundError('Calendar');
    const stamp = `DTSTAMP:${utc(this.clock.now())}`;
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ClassPulse//Course calendar//HE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${escape(course.name)}`, 'X-WR-TIMEZONE:Asia/Jerusalem', ...TIMEZONE];
    for (const slot of await this.slots.listByCourse(course.id)) {
      const term = this.occurrences(course, slot.weekday);
      if (!term) continue;
      const at = (time: string) => `${term.first.replaceAll('-', '')}T${time.replace(':', '')}00`;
      lines.push(
        'BEGIN:VEVENT',
        `UID:slot-${slot.id}@classpulse`,
        stamp,
        `DTSTART;TZID=Asia/Jerusalem:${at(slot.starts)}`,
        `DTEND;TZID=Asia/Jerusalem:${at(slot.ends)}`,
        // The end is in UTC by the standard; this is midnight in Israel, in winter.
        `RRULE:FREQ=WEEKLY;UNTIL=${term.last.replaceAll('-', '')}T215959Z`,
        `SUMMARY:${escape(course.name)}`,
        ...(slot.room ? [`LOCATION:${escape(slot.room)}`] : []),
        'END:VEVENT',
      );
    }
    for (const { id, title, dueAt } of await this.assignments.listByCourse(course.id)) {
      if (dueAt) lines.push('BEGIN:VEVENT', `UID:homework-${id}@classpulse`, stamp, `DTSTART:${utc(dueAt)}`, `DTEND:${utc(dueAt)}`, `SUMMARY:${escape(`הגשה: ${title} · ${course.name}`)}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');
    }
    return [...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n');
  }

  /** The first and the last day of a weekly meeting, or null when the term has none. */
  private occurrences(course: Course, weekday: number): { first: string; last: string } | null {
    const from = dayOf(course.termStart ?? this.clock.now());
    const first = addDays(from, (weekday - weekTime(new Date(`${from}T12:00:00Z`)).weekday + 7) % 7);
    const last = course.termEnd ? dayOf(course.termEnd) : addDays(from, OPEN_TERM_DAYS);
    return first <= last ? { first, last } : null;
  }
}

const utc = (at: Date) => at.toISOString().replace(/[-:]|\.\d+/g, '');
const escape = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

/** A line may hold 75 bytes; the rest goes on in lines that start with a space. A letter is never cut in two. */
function fold(line: string): string {
  let out = '';
  let bytes = 0;
  for (const letter of line) {
    const size = Buffer.byteLength(letter);
    if (bytes + size > 75) {
      out += '\r\n ';
      bytes = 1;
    }
    out += letter;
    bytes += size;
  }
  return out;
}
