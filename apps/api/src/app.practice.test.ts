import { beforeEach, describe, expect, it } from 'vitest';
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
  const question = (n: number, over = {}) => ({ question: `שאלה ${n}`, options: ['נכון', 'לא', 'אולי', 'אף אחד'], correctIndex: 0, explanation: 'כי ככה', source: 'ai', ...over });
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

  it('the lecturer publishes AI drafts of a concept one by one, and deletes them', async () => {
    const { drafts } = (await call('lect', 'POST', `/concepts/${strategy}/quiz/drafts`)).body;
    expect(drafts).toHaveLength(4);
    expect(drafts[0].question).toContain('Strategy');
    expect((await call('lect', 'GET', `/concepts/${strategy}/quiz`)).body).toEqual([]); // a draft is not saved
    const created = await call('lect', 'POST', `/concepts/${strategy}/quiz`, { ...drafts[0], source: 'ai' });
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

    expect((await answer(set.questions[0].key, 0)).body).toEqual({ correct: true, correctIndex: 0, explanation: 'כי ככה' });
    expect((await answer(set.questions[1].key, 2)).body).toMatchObject({ correct: false, correctIndex: 0 });
    // The same question again: the first answer stands, and it is not a second one.
    expect((await answer(set.questions[1].key, 0)).body.correct).toBe(false);
    expect((await answer(set.questions[1].key, 9)).body.code).toBe('INVALID_OPTION');
    expect((await answer('quiz:nope', 0)).status).toBe(404);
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
    expect((await answer(`poll:${closed}`, 1)).body).toEqual({ correct: true, correctIndex: 1, explanation: '' });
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
