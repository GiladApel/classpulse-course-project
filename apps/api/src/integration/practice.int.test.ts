import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PbPushSubscriptionRepository } from '../infra/pb/PbPracticeRepositories.js';
import { createHarness, type Harness, type TestUser } from './harness.js';

describe('Integration: daily practice against real PocketBase', () => {
  let h: Harness;
  let dana: TestUser;
  let concept: string;
  const number = () => dana.record.student_id as string;
  const daily = async () => (await h.call(dana, 'GET', `/courses/${h.course.id}/daily`)).body;
  const answer = (key: string, optionIndex: number) => h.call(dana, 'POST', `/courses/${h.course.id}/daily`, { key, optionIndex });

  beforeAll(async () => {
    h = await createHarness();
    dana = await h.makeUser('student', h.studentNo());
    const { id } = await h.startSession();
    await h.checkIn(id, dana);
    concept = (await h.admin.collection('concepts').create({ course: h.course.id, key: 'strategy', name: 'Strategy', explanation: 'x', status: 'accepted', session: id })).id;
    for (let n = 1; n <= 2; n++) {
      const body = { question: `שאלה ${n}`, options: ['א', 'ב', 'ג', 'ד'], correctIndex: 2, explanation: 'כי' };
      expect((await h.call(h.lecturer, 'POST', `/concepts/${concept}/quiz`, body)).status).toBe(201);
    }
  });
  afterAll(async () => h?.cleanup());

  it('an answer is stored with its event, moves mastery, and counts once even when sent twice together', async () => {
    const { questions } = await daily();
    expect(questions).toHaveLength(2);
    const both = await Promise.all([answer(questions[0].key, 2), answer(questions[0].key, 2)]);
    expect(both.map((r) => r.body)).toEqual([{ chosenIndex: 2, correct: true, correctIndex: 2, explanation: 'כי' }, { chosenIndex: 2, correct: true, correctIndex: 2, explanation: 'כי' }]);
    await answer(questions[1].key, 2);
    const events = await h.admin.collection('learning_events').getFullList({ filter: `course = "${h.course.id}" && verb = "practiced"`, sort: 'at' });
    expect(events.map((e) => [e.actor, e.object_type, `quiz:${e.object_id}`, e.result])).toEqual(questions.map((q: { key: string }) => [number(), 'question', q.key, { correct: true }]));
    expect(await daily()).toMatchObject({ questions: [], done: 2, nextDay: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) });
    const mine = (await h.call(dana, 'GET', `/courses/${h.course.id}/mastery/me`)).body;
    expect(mine[0].level).toBeGreaterThan(0.8);
  });

  it('nobody reads the answers, the students or the subscriptions but the API', async () => {
    for (const who of [dana, h.lecturer]) {
      for (const table of ['quiz_questions', 'practice_answers', 'push_subscriptions']) await expect(who.pb.collection(table).getFullList()).rejects.toMatchObject({ status: 403 });
    }
  });

  it('keeps one row per browser and finds who was not reminded today', async () => {
    const repo = new PbPushSubscriptionRepository(h.admin);
    const endpoint = `https://fcm.googleapis.com/fcm/send/${h.run}`;
    const row = { userId: dana.record.id, studentNumber: number(), endpoint, p256dh: 'p', auth: 'a', createdAt: new Date(), remindedDay: '' };
    const created = await repo.create(row);
    await expect(repo.create(row)).rejects.toThrow();
    const waiting = async (day: string) => (await repo.listNotReminded(day)).some((s) => s.id === created.id);
    expect(await waiting('2027-01-01')).toBe(true);
    await repo.update(created.id, { remindedDay: '2027-01-01' });
    expect([await waiting('2027-01-01'), await waiting('2027-01-02')]).toEqual([false, true]);
    expect(await repo.findByEndpoint(endpoint)).toMatchObject({ remindedDay: '2027-01-01' });
  });

  it('removing the concept’s course takes the questions, the answers and the events along', async () => {
    const course = await h.admin.collection('courses').create({ code: `P${h.run}`, name: 'temp', lecturer: h.lecturer.record.id });
    const c = await h.admin.collection('concepts').create({ course: course.id, key: 'x', name: 'X', status: 'accepted' });
    const q = (await h.call(h.lecturer, 'POST', `/concepts/${c.id}/quiz`, { question: 'ש', options: ['א', 'ב'], correctIndex: 0 })).body;
    await h.admin.collection('enrollments').create({ course: course.id, student_number: number(), name: 'דנה', added_at: new Date().toISOString() });
    expect((await h.call(dana, 'POST', `/courses/${course.id}/daily`, { key: `quiz:${q.id}`, optionIndex: 0 })).status).toBe(200);
    const left = async () => Promise.all(['quiz_questions', 'practice_answers', 'learning_events'].map(async (c) => (await h.admin.collection(c).getFullList({ filter: `course = "${course.id}"` })).length));
    expect(await left()).toEqual([1, 1, 1]);
    await h.admin.collection('courses').delete(course.id);
    expect(await left()).toEqual([0, 0, 0]);
  });
});
