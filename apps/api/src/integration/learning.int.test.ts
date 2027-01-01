import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { missingEvents, writeEvents } from '../infra/pb/backfillEvents.js';
import { createHarness, type Harness, type TestUser } from './harness.js';

const DAY = 24 * 3600_000;

describe('Integration: concept map and early warning against real PocketBase', () => {
  let h: Harness;
  let dana: TestUser;
  let avi: TestUser;
  const lessons: string[] = [];
  const number = (u: TestUser) => u.record.student_id as string;
  const get = async (who: TestUser, path: string) => (await h.call(who, 'GET', path)).body;

  beforeAll(async () => {
    h = await createHarness();
    [dana, avi] = [await h.makeUser('student', h.studentNo()), await h.makeUser('student', h.studentNo())];
    for (let week = 0; week < 4; week++) {
      const { id } = await h.startSession();
      lessons.push(id);
      await h.checkIn(id, dana);
      if (week === 0) {
        await h.checkIn(id, avi);
        await h.call(avi, 'POST', `/sessions/${id}/lost`);
        for (const question of ['מה זה Strategy?', 'מתי נבחר ב-Strategy?']) {
          const poll = (await h.call(h.lecturer, 'POST', `/sessions/${id}/polls`, { question, options: ['א', 'ב', 'ג', 'ד'], correctIndex: 1, open: true })).body;
          await h.call(dana, 'POST', `/polls/${poll.id}/votes`, { optionIndex: 1 });
          await h.call(avi, 'POST', `/polls/${poll.id}/votes`, { optionIndex: 0 });
          await h.call(h.lecturer, 'POST', `/polls/${poll.id}/close`);
        }
      }
      await h.call(h.lecturer, 'POST', `/sessions/${id}/end`);
      await h.admin.collection('sessions').update(id, { started_at: new Date(Date.now() - (5 - week) * 7 * DAY).toISOString() });
    }
    const recording = await h.admin.collection('recordings').create({
      session: lessons[0], kind: 'transcript', filename: 'a.vtt', mime_type: 'text/vtt', size_bytes: 1, status: 'done', created_at: new Date().toISOString(),
      summary: { tldr: 't', chapters: [], questions: [], concepts: [{ term: 'Strategy', explanation: 'החלפת אלגוריתם' }, { term: 'State', explanation: 'מצב' }] },
    });
    await h.call(h.lecturer, 'POST', `/recordings/${recording.id}/publish`, { published: true });
    await h.container.concepts.idle();
    await h.call(h.lecturer, 'POST', `/courses/${h.course.id}/concepts/accept`);
    await h.container.concepts.idle();
  });
  afterAll(async () => h?.cleanup());

  it('builds the map and the warning from the stored events', async () => {
    const insights = await get(h.lecturer, `/courses/${h.course.id}/insights`);
    expect(insights.flagged).toEqual([
      { studentNumber: number(avi), name: avi.record.name, reasons: [{ kind: 'attendance', text: 'החסיר/ה 3 מ-4 השיעורים האחרונים' }, { kind: 'concept', text: expect.stringContaining('שליטה נמוכה ב"Strategy"') }] },
    ]);
    expect(insights.concepts.find((c: { name: string }) => c.name === 'Strategy')).toMatchObject({ students: 2, weak: 1 });
    expect(await get(h.lecturer, '/attention')).toEqual([{ courseId: h.course.id, flagged: 1 }]);
    expect((await get(dana, `/courses/${h.course.id}/mastery/me`)).map((c: { name: string; level: number | null }) => [c.name, c.level === null])).toEqual(expect.arrayContaining([['Strategy', false], ['State', true]]));
  });

  it('the anonymous "I\'m lost" tap never reaches the learner model', async () => {
    const { PbLearningEventReader } = await import('../infra/pb/PbLearningRepositories.js');
    const events = await new PbLearningEventReader(h.admin).listByCourse(h.course.id);
    expect(new Set(events.map((e) => e.verb))).toEqual(new Set(['checked-in', 'answered']));
  });

  it('nobody reads the concept tables but the API', async () => {
    for (const who of [dana, h.lecturer]) {
      for (const table of ['concepts', 'concept_tags']) await expect(who.pb.collection(table).getFullList()).rejects.toMatchObject({ status: 403 });
    }
  });

  it('removing a concept and a lecturer tag are stored', async () => {
    const list = await get(h.lecturer, `/courses/${h.course.id}/concepts`);
    const state = list.concepts.find((c: { name: string }) => c.name === 'State');
    const item = list.items[0].key;
    expect((await h.call(h.lecturer, 'PUT', `/courses/${h.course.id}/concept-tags`, { item, conceptIds: [state.id] })).status).toBe(200);
    const tagged = async () => (await get(h.lecturer, `/courses/${h.course.id}/concepts`)).items.find((i: { key: string }) => i.key === item);
    expect(await tagged()).toMatchObject({ conceptIds: [state.id], source: 'lecturer' });
    await h.call(h.lecturer, 'DELETE', `/concepts/${state.id}`);
    expect(await tagged()).toMatchObject({ conceptIds: [], source: 'lecturer' });
  });

  it('the backfill rebuilds lost events as they were, once', async () => {
    const table = h.admin.collection('learning_events');
    const ours = { filter: lessons.map((id) => `session = "${id}"`).join(' || ') };
    const shape = async () => (await table.getFullList(ours)).filter((e) => e.verb !== 'lost').map((e) => [e.verb, e.actor, e.object_id, JSON.stringify(e.result)].join()).sort();
    const before = await shape();
    for (const e of await table.getFullList(ours)) await table.delete(e.id);
    // Other data in this database may miss events too; only this course's are written here.
    const missing = async () => (await missingEvents(h.admin)).filter((e) => 'sessionId' in e.context && lessons.includes(e.context.sessionId));
    await writeEvents(h.admin, await missing());
    expect(await shape()).toEqual(before);
    expect(await missing()).toEqual([]);
  });
});
