import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { MockProvider } from './ai/MockProvider.js';
import type { LectureSummary } from './content/types.js';
import { InMemoryAssignmentRepository, type InMemorySubmissionRepository } from './infra/memory/InMemoryContentRepositories.js';
import { makeTestPorts } from './test/testContainer.js';

const DAY = 24 * 3600_000;
const DANA = { studentNumber: '111111111', studentName: 'דנה כהן' };
const AVI = { studentNumber: '222222222', studentName: 'אבי' };
const summary = (...terms: string[]): LectureSummary => ({ tldr: 't', chapters: [], questions: [], concepts: terms.map((term) => ({ term, explanation: `מה זה ${term}` })) });

describe('HTTP: concept map and early warning', () => {
  let t: ReturnType<typeof makeTestPorts>;
  let app: ReturnType<typeof createApp>;
  const call = async (who: string, method: string, path: string, body?: unknown) => {
    const res = await app.request(path, { method, headers: { Authorization: `Bearer ${who}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  const llm = () => t.ports.llm as MockProvider;
  const tagCalls = () => llm().calls.filter((c) => c.task === 'tag_concepts').length;
  const settle = () => t.container.concepts.idle();
  const list = async () => (await call('lect', 'GET', '/courses/c1/concepts')).body;
  const concept = async (name: string) => (await list()).concepts.find((c: { name: string }) => c.name === name);
  const insights = async () => (await call('lect', 'GET', '/courses/c1/insights')).body;

  /** A lesson with these students in it; it is ended, and the next one is a week later. */
  const lesson = async (title: string, present: (typeof DANA)[], during?: (id: string) => Promise<void>): Promise<string> => {
    const { id } = (await call('lect', 'POST', '/sessions', { courseId: 'c1', title })).body;
    for (const s of present) await call('lect', 'POST', `/sessions/${id}/attendance`, s);
    await during?.(id);
    await call('lect', 'POST', `/sessions/${id}/end`);
    t.clock.advance(7 * DAY);
    return id;
  };
  const teach = async (sessionId: string, ...terms: string[]) => {
    const r = await t.ports.recordingRepo.create({ sessionId, kind: 'transcript', filename: 'a.vtt', mimeType: 'text/vtt', sizeBytes: 1, offsetSec: 0, status: 'done', error: '', summary: summary(...terms), coaching: null, coachingError: '', published: false, createdAt: t.clock.now() });
    await call('lect', 'POST', `/recordings/${r.id}/publish`, { published: true });
    await settle();
    return r.id;
  };
  const poll = async (sessionId: string, question: string, votes: Record<string, number>) => {
    const { id } = (await call('lect', 'POST', `/sessions/${sessionId}/polls`, { question, options: ['נכון', 'לא נכון', 'אולי', 'אף אחד'], correctIndex: 0 })).body;
    await call('lect', 'POST', `/polls/${id}/open`);
    for (const [who, optionIndex] of Object.entries(votes)) expect((await call(who, 'POST', `/polls/${id}/votes`, { optionIndex })).status).toBe(201);
    await call('lect', 'POST', `/polls/${id}/close`);
    return id;
  };

  beforeEach(() => {
    t = makeTestPorts();
    app = createApp(t.container);
  });

  it('proposes the concepts of a published summary; the lecturer accepts, renames and removes them for good', async () => {
    const id = await lesson('הרצאה 1', [DANA]);
    const recording = await teach(id, 'Strategy', 'State', 'strategy ');
    expect((await list()).concepts.map((c: { name: string; status: string }) => [c.name, c.status])).toEqual([['State', 'proposed'], ['Strategy', 'proposed']]);
    expect((await insights()).proposed).toBe(2);

    expect((await call('lect', 'POST', '/courses/c1/concepts/accept', { ids: [(await concept('Strategy')).id] })).status).toBe(200);
    expect(await concept('Strategy')).toMatchObject({ status: 'accepted' });
    expect(await concept('State')).toMatchObject({ status: 'proposed' });
    await call('lect', 'POST', '/courses/c1/concepts/accept');
    expect((await call('lect', 'PUT', `/concepts/${(await concept('State')).id}`, { name: 'strategy' })).body.code).toBe('CONCEPT_EXISTS');
    expect((await call('lect', 'PUT', `/concepts/${(await concept('State')).id}`, { name: 'תבנית מצב' })).status).toBe(200);
    expect((await call('lect', 'DELETE', `/concepts/${(await concept('Strategy')).id}`)).status).toBe(200);

    // Publishing again brings back neither the old name nor the removed concept.
    await call('lect', 'POST', `/recordings/${recording}/publish`, { published: true });
    await settle();
    expect((await list()).concepts.map((c: { name: string }) => c.name)).toEqual(['תבנית מצב']);
  });

  it('a proposal goes when its summary is unpublished; an accepted concept stays', async () => {
    const id = await lesson('הרצאה 1', [DANA]);
    const recording = await teach(id, 'Strategy', 'State');
    await call('lect', 'POST', '/courses/c1/concepts/accept', { ids: [(await concept('Strategy')).id] });
    await call('lect', 'POST', `/recordings/${recording}/publish`, { published: false });
    await settle();
    expect((await list()).concepts.map((c: { name: string }) => c.name)).toEqual(['Strategy']);
  });

  it('tags polls, practice questions and homework once, and never over the lecturer', async () => {
    const id = await lesson('הרצאה 1', [DANA], async (s) => void (await poll(s, 'מתי Strategy?', { dana: 0 })));
    await teach(id, 'Strategy', 'State');
    await call('lect', 'POST', `/sessions/${id}/practice`, { question: 'מה זה State?' });
    await settle();
    expect(tagCalls()).toBe(0); // nothing is accepted yet
    await call('lect', 'POST', '/courses/c1/concepts/accept');
    const repo = t.ports.assignmentRepo as InMemoryAssignmentRepository;
    const homework = await repo.create({ courseId: 'c1', title: 'תרגיל 1', createdAt: t.clock.now(), guideStatus: 'ready', guideError: '', outline: { questions: [{ id: 'q1', title: 'שאלה 1', sections: [{ id: 'q1.1', asked: 'השוו בין Strategy ל-State', requirements: [] }] }] }, notes: '' });
    t.container.concepts.courseChanged('c1');
    await settle();
    const ids = { strategy: (await concept('Strategy')).id, state: (await concept('State')).id };
    const tags = async () => Object.fromEntries((await list()).items.map((i: { kind: string; conceptIds: string[]; source: string }) => [i.kind, [i.conceptIds, i.source]]));
    expect(await tags()).toEqual({ poll: [[ids.strategy], 'ai'], practice: [[ids.state], 'ai'], homework: [[ids.strategy, ids.state], 'ai'] });

    const item = `homework:${homework.id}:q1.1`;
    expect((await call('lect', 'PUT', '/courses/c1/concept-tags', { item, conceptIds: [ids.state] })).status).toBe(200);
    expect((await call('lect', 'PUT', '/courses/c1/concept-tags', { item, conceptIds: ['nope'] })).body.code).toBe('INVALID_CONCEPT');
    expect((await call('lect', 'PUT', '/courses/c1/concept-tags', { item: 'poll:nope', conceptIds: [] })).status).toBe(404);
    const before = tagCalls();
    t.container.concepts.courseChanged('c1');
    await settle();
    expect(tagCalls()).toBe(before); // nothing new, so the model is not asked

    await teach(id, 'Strategy', 'State', 'Observer');
    await call('lect', 'POST', '/courses/c1/concepts/accept');
    await settle();
    expect(tagCalls()).toBe(before + 1); // a new concept: the AI chooses again, except where the lecturer chose
    expect((await tags()).homework).toEqual([[ids.state], 'lecturer']);
  });

  it('proposals accepted one by one send the questions to the model once, a minute after the last', async () => {
    const id = await lesson('הרצאה 1', [DANA], async (s) => void (await poll(s, 'מתי Strategy?', { dana: 0 })));
    await teach(id, 'Strategy', 'State', 'Observer');
    for (const name of ['Strategy', 'State']) {
      await call('lect', 'POST', '/courses/c1/concepts/accept', { ids: [(await concept(name)).id] });
      await settle();
    }
    expect(tagCalls()).toBe(0);
    t.clock.advance(61_000);
    await insights();
    await settle();
    expect(tagCalls()).toBe(1);
    // The last one leaves nothing to wait for.
    await call('lect', 'POST', '/courses/c1/concepts/accept', { ids: [(await concept('Observer')).id] });
    await settle();
    expect(tagCalls()).toBe(2);
  });

  it('a tag the lecturer sets while the AI is saving its own stays', async () => {
    const id = await lesson('הרצאה 1', [DANA], async (s) => {
      await poll(s, 'מתי Strategy?', { dana: 0 });
      await poll(s, 'מה זה Strategy?', { dana: 0 });
    });
    await teach(id, 'Strategy');
    const second = (await list()).items[1].key;
    const tags = t.ports.conceptTagRepo;
    const create = tags.create.bind(tags);
    let lecturer: Promise<unknown> | undefined;
    tags.create = async (data) => {
      const saved = await create(data);
      lecturer ??= call('lect', 'PUT', '/courses/c1/concept-tags', { item: second, conceptIds: [] });
      await new Promise((r) => setTimeout(r, 20));
      return saved;
    };
    await call('lect', 'POST', '/courses/c1/concepts/accept');
    await settle();
    expect(await lecturer).toMatchObject({ status: 200 });
    expect((await list()).items.map((i: { source: string; conceptIds: string[] }) => [i.source, i.conceptIds.length])).toEqual([['ai', 1], ['lecturer', 0]]);
  });

  it('a concept that was renamed is not proposed again under its new name', async () => {
    const id = await lesson('הרצאה 1', [DANA]);
    await teach(id, 'Greedy');
    await call('lect', 'POST', '/courses/c1/concepts/accept');
    await call('lect', 'PUT', `/concepts/${(await concept('Greedy')).id}`, { name: 'בחירה חמדנית' });
    await teach(await lesson('הרצאה 2', [DANA]), 'בחירה חמדנית', 'State');
    expect((await list()).concepts.map((c: { name: string; status: string }) => [c.name, c.status])).toEqual([['בחירה חמדנית', 'accepted'], ['State', 'proposed']]);
  });

  it('a busy model is not asked again on every visit, and a change to the course tries at once', async () => {
    t = makeTestPorts({ llm: new MockProvider({ tag_concepts: new Error('down') }) });
    app = createApp(t.container);
    const id = await lesson('הרצאה 1', [DANA], async (s) => void (await poll(s, 'מתי Strategy?', { dana: 0 })));
    await teach(id, 'Strategy');
    await call('lect', 'POST', '/courses/c1/concepts/accept');
    await settle();
    expect(tagCalls()).toBe(1);
    await insights();
    await insights();
    await settle();
    expect(tagCalls()).toBe(1);
    t.clock.advance(11 * 60_000);
    await insights();
    await settle();
    expect(tagCalls()).toBe(2);
  });

  it('flags a student who misses and answers wrong, with the reasons, and never for "I\'m lost"', async () => {
    const first = await lesson('הרצאה 1', [DANA, AVI], async (s) => {
      await poll(s, 'מה זה Strategy?', { dana: 0, avi: 1 });
      await poll(s, 'מתי Strategy?', { dana: 0, avi: 2 });
      for (let i = 0; i < 3; i++) await call('dana', 'POST', `/sessions/${s}/lost`);
    });
    await teach(first, 'Strategy');
    await call('lect', 'POST', '/courses/c1/concepts/accept');
    await settle();
    for (const n of [2, 3, 4]) await lesson(`הרצאה ${n}`, [DANA]);
    await lesson('בלי נוכחות', []);

    const body = await insights();
    expect(body.flagged).toEqual([{ studentNumber: AVI.studentNumber, name: 'אבי', reasons: [{ kind: 'attendance', text: 'החסיר/ה 3 מ-4 השיעורים האחרונים' }, { kind: 'concept', text: expect.stringMatching(/^שליטה נמוכה ב"Strategy": \d+%$/) }] }]);
    expect(body).toMatchObject({ students: 2, concepts: [{ name: 'Strategy', students: 2, weak: 1 }] });
    expect((await call('lect', 'GET', '/attention')).body).toEqual([{ courseId: 'c1', flagged: 1 }]);
  });

  it('counts the class from the roster, and only from the day a student joined it', async () => {
    for (const n of [1, 2, 3, 4]) await lesson(`הרצאה ${n}`, [DANA, AVI]);
    await call('lect', 'POST', '/courses/c1/enrollments', { studentNumber: '444444444', name: 'רינה' });
    // Neither ever signed in: the second has an ID the lecturer typed, which no account has.
    await call('lect', 'POST', '/courses/c1/enrollments', { email: 'never@x.com', name: 'לא נכנס' });
    await call('lect', 'POST', '/courses/c1/enrollments', { studentNumber: '999999999', name: 'לא נכנסה' });
    expect(await insights()).toMatchObject({ students: 1, flagged: [] });
    for (const n of [5, 6, 7]) await lesson(`הרצאה ${n}`, [DANA]);
    expect((await insights()).flagged).toEqual([{ studentNumber: '444444444', name: 'רינה', reasons: [{ kind: 'attendance', text: 'החסיר/ה את 3 השיעורים האחרונים' }] }]);
  });

  it('without a roster, names students who have no account, and leaves out the lecturer who tried the check-in', async () => {
    await t.ports.userRepo.setStudentNumber('lect1', '333333333');
    await lesson('הרצאה 1', [DANA, { studentNumber: '333333333', studentName: 'ד״ר לוי' }, { studentNumber: '555555555', studentName: 'בלי חשבון' }]);
    for (const n of [2, 3, 4]) await lesson(`הרצאה ${n}`, [DANA]);
    const body = await insights();
    expect(body.students).toBe(2);
    expect(body.flagged.map((s: { name: string }) => s.name)).toEqual(['בלי חשבון']);
  });

  it('homework counts only when it could be handed in here, and somebody did', async () => {
    const first = await lesson('הרצאה 1', [DANA, AVI], async (s) => {
      for (const q of ['מה זה Strategy?', 'מתי Strategy?']) await poll(s, q, { dana: 0, avi: 1 });
    });
    await teach(first, 'Strategy');
    await call('lect', 'POST', '/courses/c1/concepts/accept');
    await settle();
    const repo = t.ports.assignmentRepo;
    const homework = await repo.create({ courseId: 'c1', title: 'תרגיל 1', createdAt: t.clock.now(), dueAt: new Date(t.clock.now().getTime() + DAY), guideStatus: 'failed', guideError: 'x', outline: null, notes: '' });
    await lesson('הרצאה 2', [DANA, AVI]);
    const names = async () => {
      t.clock.advance(5 * 60_000);
      return (await insights()).flagged.map((s: { name: string }) => s.name);
    };
    expect(await names()).toEqual([]); // the rubric failed, so nobody could hand in
    await repo.update(homework.id, { guideStatus: 'ready' });
    expect(await names()).toEqual([]); // nobody handed in here
    await t.ports.submissionRepo.create({ assignmentId: homework.id, studentNumber: DANA.studentNumber, studentName: 'דנה', status: 'done', error: '', checkCount: 0, report: null, total: null, late: false, submittedAt: t.clock.now(), handedInAt: t.clock.now(), files: [], finalStatus: 'processing', finalError: '', finalReport: null, finalTotal: null });
    expect(await names()).toEqual(['אבי']);
    expect((await insights()).flagged[0].reasons.map((r: { text: string }) => r.text)).toContain('לא הגיש/ה את "תרגיל 1"');
  });

  it("a hand-in's grade moves the lecturer's view of the class and never the student's own map", async () => {
    const first = await lesson('הרצאה 1', [DANA], async (s) => {
      for (const q of ['מה זה Strategy?', 'מתי Strategy?']) await poll(s, q, { dana: 0 });
    });
    const homework = await t.ports.assignmentRepo.create({ courseId: 'c1', title: 'תרגיל 1', createdAt: t.clock.now(), guideStatus: 'ready', guideError: '', outline: { questions: [{ id: 'q1', title: 'שאלה 1', sections: [{ id: 'q1.1', asked: 'ממשו Strategy', requirements: [] }] }] }, notes: '' });
    await teach(first, 'Strategy');
    await call('lect', 'POST', '/courses/c1/concepts/accept');
    await settle();
    const mine = async () => (await call('dana', 'GET', '/courses/c1/mastery/me')).body[0].level;
    const [own, klass] = [await mine(), (await insights()).concepts[0].level];
    (t.ports.submissionRepo as InMemorySubmissionRepository).events.push({ at: t.clock.now(), actor: DANA.studentNumber, verb: 'graded', object: { type: 'homework', id: homework.id }, context: { courseId: 'c1' }, result: { score: 0.2, sections: { 'q1.1': 0.2 } } });
    t.clock.advance(5 * 60_000);
    expect((await insights()).concepts[0].level).toBeLessThan(klass);
    expect(await mine()).toBe(own);
  });

  it('shows students their own map only, without a risk label', async () => {
    const first = await lesson('הרצאה 1', [DANA, AVI], async (s) => {
      await poll(s, 'מה זה Strategy?', { dana: 0, avi: 1 });
      await poll(s, 'מתי Strategy?', { dana: 0, avi: 1 });
      await poll(s, 'מה זה State?', { dana: 0, avi: 1 });
    });
    await teach(first, 'Strategy', 'State');
    await call('lect', 'POST', '/courses/c1/concepts/accept');
    await settle();
    const mine = async (who: string) => (await call(who, 'GET', '/courses/c1/mastery/me')).body;
    const [dana, avi] = [await mine('dana'), await mine('avi')];
    expect(dana.map((c: object) => Object.keys(c))).toEqual([['id', 'name', 'explanation', 'level'], ['id', 'name', 'explanation', 'level']]);
    const level = (map: { name: string; level: number | null }[], name: string) => map.find((c) => c.name === name)!.level;
    expect(level(dana, 'Strategy')!).toBeGreaterThan(0.8);
    expect(level(avi, 'Strategy')!).toBeLessThan(0.2);
    expect(level(dana, 'State')).toBeNull(); // one answer is too little to say anything

    expect((await call('rina', 'GET', '/courses/c1/mastery/me')).body.code).toBe('NOT_IN_COURSE');
    for (const path of ['/courses/c1/insights', '/courses/c1/concepts', '/attention']) expect((await call('avi', 'GET', path)).status).toBe(403);
    for (const path of ['/courses/c1/insights', '/courses/c1/concepts']) expect((await call('boss', 'GET', path)).status).toBe(403);
    const { id } = await concept('Strategy');
    expect((await call('boss', 'DELETE', `/concepts/${id}`)).status).toBe(403);
  });
});
