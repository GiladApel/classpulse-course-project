import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app.js';
import type { PushMessage, PushSender } from './practice/PushSender.js';
import { makeTestPorts } from './test/testContainer.js';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const DANA = { studentNumber: '111111111', studentName: 'דנה כהן' };
const AVI = { studentNumber: '222222222', studentName: 'אבי' };
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/dana';

class FakePush implements PushSender {
  readonly publicKey = 'public-key';
  readonly sent: { endpoint: string; message: PushMessage }[] = [];
  outcome: 'sent' | 'gone' | 'failed' = 'sent';
  async send(to: { endpoint: string }, message: PushMessage) {
    this.sent.push({ endpoint: to.endpoint, message });
    return this.outcome;
  }
}

describe('HTTP: daily practice', () => {
  let t: ReturnType<typeof makeTestPorts>;
  let app: ReturnType<typeof createApp>;
  let push: FakePush;
  let strategy: string;
  const call = async (who: string, method: string, path: string, body?: unknown) => {
    const res = await app.request(path, { method, headers: { Authorization: `Bearer ${who}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  const today = async (who = 'dana') => (await call(who, 'GET', '/courses/c1/daily')).body;
  const answer = (key: string, optionIndex: number, who = 'dana') => call(who, 'POST', '/courses/c1/daily', { key, optionIndex });
  const question = (n: number, over = {}) => ({ question: `שאלה ${n}`, options: ['נכון', 'לא', 'אולי', 'אף אחד'], correctIndex: 0, explanation: 'כי ככה', ...over });
  const publish = async (n: number, concept = strategy) => (await call('lect', 'POST', `/concepts/${concept}/quiz`, question(n))).body.id as string;

  /** A lesson with Dana and Avi in it, whose published summary teaches two concepts. */
  beforeEach(async () => {
    push = new FakePush();
    t = makeTestPorts({ pushSender: push });
    app = createApp(t.container);
    const { id } = (await call('lect', 'POST', '/sessions', { courseId: 'c1', title: 'הרצאה 1' })).body;
    for (const s of [DANA, AVI]) await call('lect', 'POST', `/sessions/${id}/attendance`, s);
    const concepts = ['Strategy', 'State'].map((term) => ({ term, explanation: `${term} מחליף התנהגות` }));
    const r = await t.ports.recordingRepo.create({ sessionId: id, kind: 'transcript', filename: 'a.vtt', mimeType: 'text/vtt', sizeBytes: 1, offsetSec: 0, status: 'done', error: '', summary: { tldr: 't', chapters: [], questions: [], concepts }, coaching: null, coachingError: '', published: false, createdAt: t.clock.now() });
    await call('lect', 'POST', `/recordings/${r.id}/publish`, { published: true });
    await t.container.concepts.idle();
    await call('lect', 'POST', '/courses/c1/concepts/accept');
    await t.container.concepts.idle();
    strategy = (await t.container.concepts.list('c1')).find((c) => c.name === 'Strategy')!.id;
  });

  afterEach(() => vi.restoreAllMocks());

  it('the lecturer publishes AI drafts of a concept one by one, and deletes them', async () => {
    const { drafts } = (await call('lect', 'POST', `/concepts/${strategy}/quiz/drafts`)).body;
    expect(drafts).toHaveLength(4);
    expect(drafts[0].question).toContain('Strategy');
    expect((await call('lect', 'GET', `/concepts/${strategy}/quiz`)).body).toEqual([]); // a draft is not saved
    const created = await call('lect', 'POST', `/concepts/${strategy}/quiz`, drafts[0]);
    expect(created.status).toBe(201);
    expect((await call('lect', 'GET', `/concepts/${strategy}/quiz`)).body).toEqual([created.body]);
    expect((await call('lect', 'POST', `/concepts/${strategy}/quiz/drafts`)).body.drafts).toHaveLength(3); // not the one that exists
    expect((await today()).questions).toHaveLength(1);
    expect((await call('lect', 'DELETE', `/quiz/${created.body.id}`)).status).toBe(200);
    expect((await today()).questions).toEqual([]);

    const bad = async (over: object) => (await call('lect', 'POST', `/concepts/${strategy}/quiz`, question(1, over))).body.code;
    expect(await bad({ options: ['א', 'א'] })).toBe('INVALID_QUESTION');
    expect(await bad({ correctIndex: 4 })).toBe('INVALID_QUESTION');
  });

  it('gives five questions a day without the answers, marks each one, and stops', async () => {
    for (let n = 1; n <= 7; n++) await publish(n);
    const set = await today();
    expect(set).toMatchObject({ done: 0, nextDay: null });
    expect(set.questions).toHaveLength(5);
    expect(Object.keys(set.questions[0]).sort()).toEqual(['key', 'options', 'question']);

    expect((await answer(set.questions[0].key, 0)).body).toEqual({ chosenIndex: 0, correct: true, correctIndex: 0, explanation: 'כי ככה' });
    expect((await answer(set.questions[1].key, 2)).body).toMatchObject({ correct: false, correctIndex: 0 });
    // The same question again: the first answer stands, and it is not a second one.
    expect((await answer(set.questions[1].key, 0)).body).toMatchObject({ chosenIndex: 2, correct: false });
    expect((await answer(set.questions[1].key, 9)).body.code).toBe('INVALID_OPTION');
    expect((await answer('quiz:nope', 0)).body.code).toBe('QUESTION_GONE');
    expect(await today()).toMatchObject({ done: 2, questions: [{}, {}, {}] });
    for (const q of set.questions.slice(2)) await answer(q.key, 0);
    expect(await today()).toEqual({ questions: [], done: 5, nextDay: expect.any(String) });
    const extra = (await t.ports.quizRepo.listByCourse('c1')).find((q) => !set.questions.some((s: { key: string }) => s.key === `quiz:${q.id}`))!;
    expect((await answer(`quiz:${extra.id}`, 0)).body.code).toBe('PRACTICE_DONE');

    // Tomorrow the mistake comes back first, then the two that were left.
    t.clock.advance(DAY);
    expect((await today()).questions.map((q: { key: string }) => q.key)[0]).toBe(set.questions[1].key);
    expect((await today()).questions).toHaveLength(3);
  });

  it('a question that is not due is refused, so a known answer cannot raise mastery day after day', async () => {
    const key = `quiz:${await publish(1)}`;
    await answer(key, 0);
    t.clock.advance(DAY);
    expect(await today()).toEqual({ questions: [], done: 0, nextDay: expect.any(String) });
    expect((await answer(key, 0)).body.code).toBe('NOT_DUE');
    t.clock.advance(2 * DAY);
    expect((await answer(key, 0)).status).toBe(200);
  });

  it('asking for AI drafts has a daily limit per course, and only for an accepted concept', async () => {
    const drafts = async (id = strategy) => (await call('lect', 'POST', `/concepts/${id}/quiz/drafts`)).body.code;
    for (let n = 0; n < 30; n++) {
      expect(await drafts()).toBeUndefined();
      t.clock.advance(60_000); // slower than the limit on AI calls of one user
    }
    expect(await drafts()).toBe('DRAFT_LIMIT');
    t.clock.advance(DAY);
    expect(await drafts()).toBeUndefined();
    const proposed = await t.ports.conceptRepo.create({ courseId: 'c1', key: 'new', name: 'New', explanation: '', status: 'proposed', sessionId: undefined });
    expect(await drafts(proposed.id)).toBe('CONCEPT_NOT_ACCEPTED');
  });

  it('two taps at the same moment are one answer', async () => {
    await publish(1);
    const { key } = (await today()).questions[0];
    const both = await Promise.all([answer(key, 1), answer(key, 0)]);
    expect(both.map((r) => r.body.correct)).toEqual([false, false]);
    expect((await today()).done).toBe(1);
  });

  it('practice moves the mastery that the student sees', async () => {
    for (let n = 1; n <= 2; n++) await publish(n);
    const level = async () => (await call('dana', 'GET', '/courses/c1/mastery/me')).body.find((c: { id: string }) => c.id === strategy).level;
    expect(await level()).toBeNull();
    for (const q of (await today()).questions) await answer(q.key, 0);
    expect(await level()).toBeGreaterThan(0.8);
  });

  it('a closed poll is practised too, also by a student who missed it; an open poll and an opinion poll are not', async () => {
    const { id } = (await call('lect', 'POST', '/sessions', { courseId: 'c1', title: 'הרצאה 2' })).body;
    const poll = async (title: string, correctIndex: number | null, close: boolean) => {
      const p = (await call('lect', 'POST', `/sessions/${id}/polls`, { question: title, options: ['א', 'ב'], correctIndex })).body;
      await call('lect', 'POST', `/polls/${p.id}/open`);
      if (title === 'סגור') await call('dana', 'POST', `/polls/${p.id}/votes`, { optionIndex: 1 });
      if (close) await call('lect', 'POST', `/polls/${p.id}/close`);
      return p.id as string;
    };
    const closed = await poll('סגור', 1, true);
    await poll('דעה', null, true);
    await poll('פתוח', 0, false);
    expect((await today('avi')).questions.map((q: { question: string }) => q.question)).toEqual(['סגור']);
    expect(await today('dana')).toMatchObject({ questions: [], nextDay: expect.any(String) }); // answered in class today
    t.clock.advance(4 * DAY);
    expect((await today('dana')).questions).toHaveLength(1);
    expect((await answer(`poll:${closed}`, 1)).body).toEqual({ chosenIndex: 1, correct: true, correctIndex: 1, explanation: '' });
  });

  it('is for the course’s students and its own lecturer only', async () => {
    const id = await publish(1);
    expect((await call('rina', 'GET', '/courses/c1/daily')).body.code).toBe('NOT_IN_COURSE');
    expect((await answer(`quiz:${id}`, 0, 'rina')).body.code).toBe('NOT_IN_COURSE');
    for (const who of ['dana', 'boss']) {
      expect((await call(who, 'GET', `/concepts/${strategy}/quiz`)).status).toBe(403);
      expect((await call(who, 'POST', `/concepts/${strategy}/quiz/drafts`)).status).toBe(403);
      expect((await call(who, 'DELETE', `/quiz/${id}`)).status).toBe(403);
    }
  });

  describe('reminders', () => {
    const subscription = { endpoint: ENDPOINT, p256dh: 'p', auth: 'a' };
    /** 90 minutes before the lesson, in Israel's time. */
    beforeEach(async () => {
      const start = new Date(t.clock.now().getTime() + 90 * MIN);
      const [hh, mm] = start.toLocaleTimeString('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit' }).split(':');
      const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(start.toLocaleDateString('en-US', { timeZone: 'Asia/Jerusalem', weekday: 'short' }));
      await t.ports.slotRepo.replaceForCourse('c1', [{ weekday, starts: `${hh}:${mm}`, ends: '23:59', room: '' }]);
    });
    const tick = () => t.container.reminder.sendDue();

    it('goes once, in the hour before the lesson, to a student who asked and has questions waiting', async () => {
      await publish(1);
      expect((await call('dana', 'GET', '/config')).body.pushKey).toBe('public-key');
      expect((await call('dana', 'PUT', '/reminders', subscription)).status).toBe(200);
      expect(await tick()).toBe(0); // too early
      t.clock.advance(35 * MIN);
      expect(await tick()).toBe(1);
      expect(push.sent).toEqual([{ endpoint: ENDPOINT, message: { title: 'הנדסת תוכנה', body: 'שאלה אחת מחכה לך לפני השיעור', url: '/course/c1?practice=1' } }]);
      t.clock.advance(MIN);
      expect(await tick()).toBe(0); // once a day
      t.clock.advance(7 * DAY);
      expect(await tick()).toBe(1);
    });

    it('nothing waiting, lesson started, turned off or not in the course: no reminder', async () => {
      await call('dana', 'PUT', '/reminders', subscription);
      await call('rina', 'PUT', '/reminders', { ...subscription, endpoint: `${ENDPOINT}-rina` });
      t.clock.advance(35 * MIN);
      expect(await tick()).toBe(0);
      await publish(1);
      await call('avi', 'POST', '/reminders/off', { endpoint: ENDPOINT }); // someone else's browser
      t.clock.advance(56 * MIN);
      expect(await tick()).toBe(0); // started
      t.clock.advance(7 * DAY - 30 * MIN);
      await call('dana', 'POST', '/reminders/off', { endpoint: ENDPOINT });
      expect(await tick()).toBe(0);
      expect(push.sent).toEqual([]);
    });

    it('forgets a browser that dropped the subscription, and moves one that changed hands', async () => {
      await publish(1);
      await call('dana', 'PUT', '/reminders', subscription);
      await call('avi', 'PUT', '/reminders', subscription);
      expect(await t.ports.pushRepo.listByUser('u1')).toEqual([]);
      expect(await t.ports.pushRepo.listByUser('u2')).toHaveLength(1);
      push.outcome = 'gone';
      t.clock.advance(35 * MIN);
      expect(await tick()).toBe(0);
      expect(await t.ports.pushRepo.listByUser('u2')).toEqual([]);
    });

    it('one student whose data cannot be read stops nobody else', async () => {
      await publish(1);
      await call('dana', 'PUT', '/reminders', subscription);
      await call('avi', 'PUT', '/reminders', { ...subscription, endpoint: `${ENDPOINT}-avi` });
      const read = t.ports.eventReader.listByStudent.bind(t.ports.eventReader);
      t.ports.eventReader.listByStudent = async (n, ...rest) => (n === DANA.studentNumber ? Promise.reject(new Error('database')) : read(n, ...rest));
      vi.spyOn(console, 'error').mockImplementation(() => {});
      t.clock.advance(35 * MIN);
      expect(await tick()).toBe(1);
      expect(push.sent.map((s) => s.endpoint)).toEqual([`${ENDPOINT}-avi`]);
    });

    it('sends nothing when it cannot record the reminder, so a failing database does not repeat it', async () => {
      await publish(1);
      await call('dana', 'PUT', '/reminders', subscription);
      t.ports.pushRepo.update = async () => Promise.reject(new Error('locked'));
      vi.spyOn(console, 'error').mockImplementation(() => {});
      t.clock.advance(35 * MIN);
      expect([await tick(), await tick()]).toEqual([0, 0]);
      expect(push.sent).toEqual([]);
    });

    it('tries a busy push service three times and not more', async () => {
      await publish(1);
      await call('dana', 'PUT', '/reminders', subscription);
      push.outcome = 'failed';
      t.clock.advance(35 * MIN);
      for (let n = 0; n < 5; n++) {
        expect(await tick()).toBe(0);
        t.clock.advance(MIN);
      }
      expect(push.sent).toHaveLength(3);
      t.clock.advance(7 * DAY);
      push.outcome = 'sent';
      expect(await tick()).toBe(1);
    });

    it('looks again after a while at a student who had nothing waiting, and not every minute', async () => {
      await call('dana', 'PUT', '/reminders', subscription);
      const practicable = vi.spyOn(t.container.quiz, 'practicable');
      t.clock.advance(35 * MIN);
      for (let n = 0; n < 10; n++) {
        await tick();
        t.clock.advance(MIN);
      }
      expect(practicable).toHaveBeenCalledTimes(1);
      await publish(1);
      t.clock.advance(5 * MIN);
      expect(await tick()).toBe(1);
    });

    it('only while the term is on', async () => {
      await publish(1);
      await call('dana', 'PUT', '/reminders', subscription);
      t.clock.advance(35 * MIN);
      const now = t.clock.now().getTime();
      await t.ports.courseRepo.update('c1', { termStart: new Date(now + DAY) });
      expect(await tick()).toBe(0);
      await t.ports.courseRepo.update('c1', { termStart: new Date(now - 90 * DAY), termEnd: new Date(now - 2 * DAY) });
      expect(await tick()).toBe(0);
      await t.ports.courseRepo.update('c1', { termEnd: new Date(now + DAY) });
      expect(await tick()).toBe(1);
    });

    it('says whose the browser is, and keeps the newest five of a student', async () => {
      await call('dana', 'PUT', '/reminders', subscription);
      const on = async (who: string, endpoint = ENDPOINT) => (await call(who, 'POST', '/reminders/status', { endpoint })).body.on;
      expect([await on('dana'), await on('avi')]).toEqual([true, false]);
      for (let n = 1; n <= 5; n++) {
        t.clock.advance(MIN);
        await call('dana', 'PUT', '/reminders', { ...subscription, endpoint: `${ENDPOINT}-${n}` });
      }
      expect([await on('dana'), await on('dana', `${ENDPOINT}-1`), await on('dana', `${ENDPOINT}-5`)]).toEqual([false, true, true]);
    });

    it('refuses an address that is not a push service, and is not offered without keys', async () => {
      expect((await call('dana', 'PUT', '/reminders', { ...subscription, endpoint: 'https://10.0.0.1/x' })).body.code).toBe('INVALID_ENDPOINT');
      t = makeTestPorts();
      app = createApp(t.container);
      expect((await call('dana', 'GET', '/config')).body.pushKey).toBeNull();
      expect((await call('dana', 'PUT', '/reminders', subscription)).body.code).toBe('PUSH_OFF');
      expect(await tick()).toBe(0);
    });
  });
});
