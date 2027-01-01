import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { DAILY_QUESTIONS } from './copilot/CourseCopilot.js';
import { InMemoryAssignmentRepository } from './infra/memory/InMemoryContentRepositories.js';
import { InMemoryCopilotQuestionRepository } from './infra/memory/InMemoryCopilotRepositories.js';
import { MockProvider } from './ai/MockProvider.js';
import { makeTestPorts } from './test/testContainer.js';

describe('HTTP: Course Copilot', () => {
  let t: ReturnType<typeof makeTestPorts>;
  let app: ReturnType<typeof createApp>;
  let lesson: string;
  const call = async (who: string, method: string, path: string, body?: unknown) => {
    const res = await app.request(path, { method, headers: { Authorization: `Bearer ${who}`, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  const ask = (who: string, question: string, earlier?: string[]) => call(who, 'POST', '/courses/c1/copilot', { question, earlier });
  const log = () => (t.ports.copilotRepo as InMemoryCopilotQuestionRepository);

  beforeEach(async () => {
    t = makeTestPorts();
    app = createApp(t.container);
    lesson = (await call('lect', 'POST', '/sessions', { courseId: 'c1', title: 'תבניות עיצוב' })).body.id;
    await call('lect', 'POST', `/sessions/${lesson}/attendance`, { studentNumber: '111111111', studentName: 'דנה' });
  });
  const teach = async (question: string) => {
    await call('lect', 'POST', `/sessions/${lesson}/practice`, { question });
    await t.container.library.idle();
  };

  it('answers a member from the material with its source, says so when there is none, and refuses others', async () => {
    expect((await ask('dana', 'מה ההבדל בין Strategy ל-State?')).body).toEqual({ outcome: 'uncovered', text: '', sources: [] });
    await teach('Strategy מחליף אלגוריתם, State משנה התנהגות');
    expect((await ask('dana', 'מה ההבדל בין Strategy ל-State?')).body).toEqual({
      outcome: 'answered',
      text: 'Strategy מחליף אלגוריתם, State משנה התנהגות',
      sources: [{ sessionId: lesson, kind: 'practice', lessonTitle: 'תבניות עיצוב' }],
    });
    expect((await ask('avi', 'מה זה Strategy?')).body.code).toBe('NOT_IN_COURSE');
    expect((await ask('dana', '   ')).body).toMatchObject({ code: 'EMPTY_QUESTION', message: 'כתבו שאלה' });
    expect(log().events.map((e) => [e.verb, e.actor])).toEqual([['asked', '111111111'], ['asked', '111111111']]);
  });

  it('guides instead of solving open homework; once it is past due, it answers', async () => {
    await teach('Strategy עדיף כשהאלגוריתם מתחלף בזמן ריצה');
    const repo = t.ports.assignmentRepo as InMemoryAssignmentRepository;
    const due = new Date(t.clock.now().getTime() + 3600_000);
    const homework = await repo.create({ courseId: 'c1', title: 'תרגיל 2', createdAt: t.clock.now(), dueAt: due, guideStatus: 'generating', guideError: '', outline: null, notes: '' });
    await repo.saveGuide(homework.id, { questions: [], instructions: '' }, { questions: [{ id: 'q1', title: 'שאלה 1', sections: [{ id: 'q1.1', asked: 'מתי Strategy עדיף?', requirements: ['סוד המחוון'] }] }] });
    expect((await ask('dana', 'תפתור לי מתי Strategy עדיף')).body).toMatchObject({ outcome: 'guided', sources: [{ sessionId: lesson }] });
    expect((await ask('dana', 'מה זה Strategy')).body.outcome).toBe('answered');
    // The rubric's requirements are never sent to the model that talks to students.
    expect(JSON.stringify((t.ports.llm as MockProvider).calls)).not.toContain('סוד המחוון');
    t.clock.advance(2 * 3600_000);
    expect((await ask('dana', 'תפתור לי מתי Strategy עדיף')).body.outcome).toBe('answered');
  });

  it('a short follow-up is searched together with the question before it', async () => {
    await teach('Observer מודיע למנויים על שינוי');
    await teach('Adapter מתאים ממשק קיים');
    const res = await ask('dana', 'ומתי להשתמש?', ['מה זה Adapter?']);
    expect(res.body.text).toContain('Adapter');
  });

  it('limits a student to a daily number of questions; the lecturer may try it freely and leaves no trace', async () => {
    await teach('Strategy מחליף אלגוריתם');
    for (let i = 0; i < DAILY_QUESTIONS; i++) await log().create({ courseId: 'c1', studentNumber: '111111111', text: 'x', outcome: 'answered', at: t.clock.now() });
    expect((await ask('dana', 'מה זה Strategy?')).body).toMatchObject({ code: 'DAILY_LIMIT' });
    expect((await ask('lect', 'מה זה Strategy?')).body.outcome).toBe('answered');
    expect(log().events).toEqual([]);
    t.clock.advance(25 * 3600_000);
    expect((await ask('dana', 'מה זה Strategy?')).status).toBe(200);
  });

  it('weekly topics: none below three questions, then grouped and counted, without the texts being traceable to a student', async () => {
    const llm = t.ports.llm as MockProvider;
    const add = (text: string) => log().create({ courseId: 'c1', studentNumber: '111111111', text, outcome: 'answered', at: t.clock.now() });
    const ids = [await add('מה זה Strategy'), await add('מתי Strategy')].map((q) => q.id);
    expect((await call('lect', 'GET', '/courses/c1/copilot/topics')).body).toEqual({ questions: 2, topics: [] });
    ids.push((await add('מה זה State')).id);
    (llm as unknown as { fixtures: Record<string, unknown> }).fixtures = { cluster_feed: { themes: [{ title: 'State', summary: '', postIds: [ids[2]] }, { title: 'Strategy', summary: 'מתי ולמה', postIds: ids.slice(0, 2) }] } };
    const topics = { questions: 3, topics: [{ title: 'Strategy', summary: 'מתי ולמה', questions: 2 }, { title: 'State', summary: '', questions: 1 }] };
    expect((await call('lect', 'GET', '/courses/c1/copilot/topics')).body).toEqual(topics);
    const calls = llm.calls.length;
    expect((await call('lect', 'GET', '/courses/c1/copilot/topics')).body).toEqual(topics);
    expect(llm.calls).toHaveLength(calls); // unchanged questions are not grouped again
    t.clock.advance(8 * 24 * 3600_000);
    expect((await call('lect', 'GET', '/courses/c1/copilot/topics')).body).toEqual({ questions: 0, topics: [] });
  });
});
