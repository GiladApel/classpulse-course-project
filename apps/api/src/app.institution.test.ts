import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { makeTestPorts } from './test/testContainer.js';

const DAY = 24 * 3600_000;
const STUDENTS = ['111111111', '222222222', '333333333', '444444444', '555555555'];

describe('HTTP: department, Moodle and calendar', () => {
  let t: ReturnType<typeof makeTestPorts>;
  let app: ReturnType<typeof createApp>;
  const raw = (who: string, method: string, path: string, body?: unknown) =>
    app.request(path, { method, headers: { ...(who ? { Authorization: `Bearer ${who}` } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const call = async (who: string, method: string, path: string, body?: unknown) => {
    const res = await raw(who, method, path, body);
    return { status: res.status, body: await res.json() };
  };
  const enroll = (studentNumber: string) => call('lect', 'POST', '/courses/c1/enrollments', { studentNumber, name: `סטודנט ${studentNumber[0]}` });
  /** Homework with a grade per student; null is a hand-in that is not graded yet. */
  const homework = async (title: string, grades: Record<string, number | null>, dueAt?: Date) => {
    const now = t.clock.now();
    const a = await t.ports.assignmentRepo.create({ courseId: 'c1', title, guideStatus: 'ready', createdAt: now, dueAt } as never);
    for (const [studentNumber, finalTotal] of Object.entries(grades))
      await t.ports.submissionRepo.create({ assignmentId: a.id, studentNumber, studentName: '', status: 'done', checkCount: 0, submittedAt: now, handedInAt: now, finalStatus: finalTotal === null ? 'processing' : 'done', finalTotal, finalReport: finalTotal === null ? undefined : ({ total: finalTotal, sections: [] } as never) } as never);
    t.clock.advance(1000);
  };

  beforeEach(() => {
    t = makeTestPorts();
    app = createApp(t.container);
  });

  describe('department', () => {
    const appoint = (department: string) => call('boss', 'PUT', '/admin/users/u4/department', { department });
    const lesson = async (present: string[], answering?: string[]) => {
      const { id } = (await call('lect', 'POST', '/sessions', { courseId: 'c1', title: '' })).body;
      for (const s of present) await call('lect', 'POST', `/sessions/${id}/attendance`, { studentNumber: s, studentName: 'שם' });
      if (answering) {
        const poll = (await call('lect', 'POST', `/sessions/${id}/polls`, { question: 'ש', options: ['א', 'ב'], correctIndex: 0, open: true })).body;
        for (const s of answering) await t.container.polls.vote(poll.id, { studentNumber: s, studentId: s } as never, 0);
      }
      await call('lect', 'POST', `/sessions/${id}/end`);
      t.clock.advance(DAY);
    };

    it('the head sees each course in numbers and not a single student', async () => {
      await appoint('מדעי המחשב');
      expect((await call('rina', 'GET', '/me')).body).toEqual({ admin: false, department: 'מדעי המחשב' });
      expect((await call('rina', 'GET', '/department')).body).toEqual({ department: 'מדעי המחשב', courses: [] });

      for (const s of STUDENTS) await enroll(s);
      await lesson(STUDENTS, ['111111111', '222222222']);
      await lesson(STUDENTS.slice(0, 2), []); // a poll nobody answered counts too
      await homework('תרגיל 1', { '111111111': 90 }, new Date(t.clock.now().getTime() + DAY));
      t.clock.advance(2 * DAY);

      expect((await call('lect', 'GET', '/departments')).body).toEqual(['מדעי המחשב']);
      expect((await call('lect', 'PUT', '/courses/c1/department', { department: 'מדעי המחשב' })).status).toBe(200);
      const report = (await call('rina', 'GET', '/department')).body;
      expect(report.courses).toEqual([{ id: 'c1', code: 'I2SE', name: 'הנדסת תוכנה', lecturer: 'ד״ר לוי', numbers: { students: 5, lessons: 2, attendance: 70, participation: 29, homework: 20 } }]);
      expect(JSON.stringify(report)).not.toMatch(/\d{9}|סטודנט/);
      // The numbers open nothing in the course itself.
      expect((await call('rina', 'GET', '/courses/c1/insights')).status).toBe(403);
    });

    it('a class of fewer than five students shows no numbers', async () => {
      await appoint('מתמטיקה');
      for (const s of STUDENTS.slice(0, 4)) await enroll(s);
      await lesson(STUDENTS.slice(0, 4));
      await call('lect', 'PUT', '/courses/c1/department', { department: 'מתמטיקה' });
      expect((await call('rina', 'GET', '/department')).body.courses[0].numbers).toBeNull();
    });

    it('only the lecturer puts a course in a department, only in one that exists, and can take it out', async () => {
      expect((await call('lect', 'PUT', '/courses/c1/department', { department: 'אין כזאת' })).body.code).toBe('NO_DEPARTMENT');
      await appoint('מתמטיקה');
      await call('lect', 'POST', '/courses/c1/assistants', { email: 'a@x' });
      expect((await call('avi', 'PUT', '/courses/c1/department', { department: 'מתמטיקה' })).status).toBe(403);
      await call('lect', 'PUT', '/courses/c1/department', { department: 'מתמטיקה' });
      expect((await call('rina', 'GET', '/department')).body.courses).toHaveLength(1);
      await call('lect', 'PUT', '/courses/c1/department', { department: '' });
      expect((await call('rina', 'GET', '/department')).body.courses).toEqual([]);
    });

    it('only an admin appoints a head, and only a head opens the page', async () => {
      expect((await call('lect', 'PUT', '/admin/users/u4/department', { department: 'x' })).status).toBe(403);
      expect((await call('rina', 'GET', '/department')).status).toBe(403);
      await appoint('מתמטיקה');
      expect((await call('boss', 'GET', '/admin/users?q=r@x')).body.users[0].department).toBe('מתמטיקה');
      await appoint('');
      expect((await call('rina', 'GET', '/department')).status).toBe(403);
      expect((await call('boss', 'PUT', '/admin/users/nope/department', { department: 'x' })).status).toBe(404);
    });
  });

  describe('grades for Moodle', () => {
    const csv = async () => (await (await raw('lect', 'GET', '/courses/c1/grades')).text()).replace('﻿', '').split('\r\n');

    it('has a row per student with Moodle’s own headers, a column per homework, and no generated key', async () => {
      await enroll('111111111');
      await enroll('333333333');
      await homework('תרגיל 1', { '111111111': 90, '123456789012': 70 });
      await homework('תרגיל 2, חלק ב', { '111111111': 100, '333333333': null });
      await homework('עוד לא נבדק', { '333333333': null });
      expect(await csv()).toEqual(['Email address,ID number,תרגיל 1,"תרגיל 2, חלק ב"', 'd@x,111111111,90,100', ',,70,', ',333333333,,']);
    });

    it('leaves out the course’s own staff, who may have tried the homework', async () => {
      await homework('תרגיל 1', { '111111111': 90, '444444444': 60 });
      await call('lect', 'POST', '/courses/c1/assistants', { email: 'r@x' }); // refused: they handed in
      expect(await csv()).toHaveLength(3);
      await t.ports.courseRepo.update('c1', { assistantIds: ['u4'] }); // added before they handed in
      expect(await csv()).toEqual(['Email address,ID number,תרגיל 1', 'd@x,111111111,90']);
    });

    it('is for the course’s staff, and says so when there is nothing to export', async () => {
      expect((await call('lect', 'GET', '/courses/c1/grades')).body.code).toBe('NO_GRADES');
      expect((await call('dana', 'GET', '/courses/c1/grades')).status).toBe(403);
      expect((await call('boss', 'GET', '/courses/c1/grades')).status).toBe(403);
    });
  });

  describe('calendar', () => {
    it('a member gets one lasting address; the feed opens without signing in and names nobody', async () => {
      expect((await call('dana', 'POST', '/courses/c1/calendar')).body.code).toBe('NOT_IN_COURSE');
      await enroll('111111111');
      const [mine, theirs] = await Promise.all([call('dana', 'POST', '/courses/c1/calendar'), call('lect', 'POST', '/courses/c1/calendar')]);
      expect(mine.body.path).toMatch(/^\/calendar\/[\w-]{32}\.ics$/);
      expect(theirs.body).toEqual(mine.body);

      await call('lect', 'PUT', '/courses/c1/timetable', { slots: [{ weekday: 2, starts: '10:15', ends: '12:00', room: 'בניין 7, חדר 101' }], termStart: '2026-10-18', termEnd: '2027-01-22' });
      await homework('תרגיל 1', {}, new Date('2026-12-24T21:59:00Z'));
      const res = await raw('', 'GET', mine.body.path);
      expect(res.headers.get('content-type')).toContain('text/calendar');
      const text = await res.text();
      const feed = text.replaceAll('\r\n ', '').split('\r\n');
      expect(feed).toEqual(
        expect.arrayContaining([
          'DTSTART;TZID=Asia/Jerusalem:20261020T101500', // the first Tuesday of the term
          'DTEND;TZID=Asia/Jerusalem:20261020T120000',
          'RRULE:FREQ=WEEKLY;UNTIL=20270122T215959Z',
          'LOCATION:בניין 7\\, חדר 101',
          'DTSTART:20261224T215900Z',
          'SUMMARY:הגשה: תרגיל 1 · הנדסת תוכנה',
        ]),
      );
      expect(text.split('\r\n').every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
      expect(text).not.toMatch(/דנה|לוי|111111111|@x/);
    });

    it('a wrong or empty key finds nothing, even a course that has no key yet', async () => {
      for (const key of ['', '.ics', 'x', 'a'.repeat(32)]) expect((await raw('', 'GET', `/calendar/${key}`)).status, key).not.toBe(200);
    });

    it('without term dates the meetings start this week and do not go on for ever; an ended term has none', async () => {
      const { path } = (await call('lect', 'POST', '/courses/c1/calendar')).body;
      const slots = [{ weekday: 0, starts: '09:00', ends: '10:00', room: '' }];
      await call('lect', 'PUT', '/courses/c1/timetable', { slots });
      expect(await (await raw('', 'GET', path)).text()).toMatch(/RRULE:FREQ=WEEKLY;UNTIL=\d{8}T215959Z/);
      await call('lect', 'PUT', '/courses/c1/timetable', { slots, termStart: '2026-10-19', termEnd: '2026-10-20' });
      expect(await (await raw('', 'GET', path)).text()).not.toContain('FREQ=WEEKLY;UNTIL');
    });
  });
});
