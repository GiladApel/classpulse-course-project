import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { DAILY_QUESTIONS } from './copilot/CourseCopilot.js';
import { LATE_DAYS } from './copilot/OpenHomework.js';
import { InMemoryAssignmentRepository } from './infra/memory/InMemoryContentRepositories.js';
import { InMemoryCopilotQuestionRepository } from './infra/memory/InMemoryCopilotRepositories.js';
import { MockProvider } from './ai/MockProvider.js';
import { minimalPdf } from './test/fixtures.js';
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

  it('guides instead of solving open homework, until the student has handed it in or the time for late hand-ins is over', async () => {
    await teach('Strategy עדיף כשהאלגוריתם מתחלף בזמן ריצה');
    const repo = t.ports.assignmentRepo as InMemoryAssignmentRepository;
    const due = new Date(t.clock.now().getTime() + 3600_000);
    const homework = await repo.create({ courseId: 'c1', title: 'תרגיל 2', createdAt: t.clock.now(), dueAt: due, guideStatus: 'generating', guideError: '', outline: null, notes: '' });
    await repo.saveGuide(homework.id, { questions: [], instructions: '' }, { questions: [{ id: 'q1', title: 'שאלה 1', sections: [{ id: 'q1.1', asked: 'מתי Strategy עדיף?', requirements: ['סוד המחוון'] }] }] });
    expect((await ask('dana', 'תפתור לי מתי Strategy עדיף')).body).toMatchObject({ outcome: 'guided', sources: [{ sessionId: lesson }] });
    expect((await ask('dana', 'מה זה Strategy')).body.outcome).toBe('answered');
    // The rubric's requirements are never sent to the model that talks to students.
    expect(JSON.stringify((t.ports.llm as MockProvider).calls)).not.toContain('סוד המחוון');
    // Late hand-ins are accepted, so the due date alone opens nothing.
    t.clock.advance(2 * 3600_000);
    const solve = async () => (await ask('dana', 'תפתור לי מתי Strategy עדיף')).body.outcome;
    expect(await solve()).toBe('guided');
    const handIn = { assignmentId: homework.id, studentId: 'dana', studentNumber: '111111111', studentName: 'דנה', status: 'done', error: '', submittedAt: t.clock.now(), late: true, checkCount: 0, handedInAt: t.clock.now() };
    const row = await t.ports.submissionRepo.create(handIn as never);
    expect(await solve()).toBe('answered');
    await t.ports.submissionRepo.update(row.id, { handedInAt: undefined });
    expect(await solve()).toBe('guided');
    t.clock.advance(LATE_DAYS * 24 * 3600_000);
    expect(await solve()).toBe('answered');
  });

  it('protects homework whose rubric is still being built, failed, or is being built again', async () => {
    await teach('Strategy עדיף כשהאלגוריתם מתחלף בזמן ריצה');
    const repo = t.ports.assignmentRepo as InMemoryAssignmentRepository;
    const file = { data: Buffer.from(minimalPdf('When is Strategy better than if else')), filename: 'hw.pdf', mimeType: 'application/pdf' };
    const homework = await repo.createWithFile({ courseId: 'c1', title: 'תרגיל 2', createdAt: t.clock.now(), guideStatus: 'generating', guideError: '', outline: null, notes: '' }, file);
    const solve = async () => (await ask('dana', 'תפתור לי מתי Strategy עדיף')).body.outcome;
    expect(await solve()).toBe('guided');
    expect((t.ports.llm as MockProvider).calls.find((c) => c.task === 'guard_homework')!.prompt).toContain('When is Strategy better than if else');
    await repo.update(homework.id, { guideStatus: 'failed' });
    expect(await solve()).toBe('guided');
    await repo.saveGuide(homework.id, { questions: [], instructions: '' }, { questions: [{ id: 'q1', title: 'שאלה 1', sections: [{ id: 'q1.1', asked: 'מתי Strategy עדיף?', requirements: [] }] }] });
    await repo.update(homework.id, { guideStatus: 'generating' });
    expect(await solve()).toBe('guided');
  });

  it('a reply the model got wrong is a Hebrew "try again", not its internal error', async () => {
    await teach('Strategy מחליף אלגוריתם');
    (t.ports.llm as unknown as { fixtures: Record<string, unknown> }).fixtures = { answer_question: { covered: true, answer: 'x', citations: [] } };
    expect(await ask('dana', 'מה זה Strategy')).toEqual({ status: 409, body: { code: 'LLM_OUTPUT', message: 'ה-AI לא החזיר תשובה תקינה. נסו שוב.' } });
  });

  it('a short follow-up is searched together with the question before it', async () => {
    await teach('Observer מודיע למנויים על שינוי');
    await teach('Adapter מתאים ממשק קיים');
    const res = await ask('dana', 'ומתי להשתמש?', ['מה זה Adapter?']);
    expect(res.body.text).toContain('Adapter');
  });

  it('limits a student to a daily number of questions; the lecturer may try it freely and leaves no trace', async () => {
    await teach('Strategy מחליף אלגוריתם');
    const asked = async (n: number) => {
      for (let i = 0; i < n; i++) await log().create({ courseId: 'c1', studentNumber: '111111111', text: 'x', outcome: 'answered', at: t.clock.now() });
    };
    await asked(DAILY_QUESTIONS);
    expect((await ask('dana', 'מה זה Strategy?')).body).toMatchObject({ code: 'DAILY_LIMIT' });
    expect((await ask('lect', 'מה זה Strategy?')).body.outcome).toBe('answered');
    expect(log().events).toEqual([]);
    t.clock.advance(25 * 3600_000);
    // Sent together, they cannot pass the limit either.
    await asked(DAILY_QUESTIONS - 10);
    const sent = await Promise.all(Array.from({ length: 15 }, () => ask('dana', 'מה זה Strategy?')));
    expect(sent.filter((r) => r.status === 200)).toHaveLength(10);
  });

  it('weekly topics: none below three students, then grouped and counted, without the texts being traceable to a student', async () => {
    const llm = t.ports.llm as MockProvider;
    const add = (text: string, studentNumber: string) => log().create({ courseId: 'c1', studentNumber, text, outcome: 'answered', at: t.clock.now() });
    const ids = [await add('מה זה Strategy', '1'), await add('מתי Strategy', '2'), await add('מה זה State', '2')].map((q) => q.id);
    expect((await call('lect', 'GET', '/courses/c1/copilot/topics')).body).toEqual({ questions: 3, topics: [] }); // two students
    await log().update(ids[2], { studentNumber: '3' });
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
