import { beforeEach, describe, expect, it } from 'vitest';
import { createApp, openApiDocument } from './app.js';
import { makeTestPorts } from './test/testContainer.js';

describe('HTTP: teaching assistants', () => {
  let t: ReturnType<typeof makeTestPorts>;
  let app: ReturnType<typeof createApp>;
  const call = async (who: string, method: string, path: string, body?: unknown) => {
    const res = await app.request(path, { method, headers: { Authorization: `Bearer ${who}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  const add = (email: string, who = 'lect') => call(who, 'POST', '/courses/c1/assistants', { email });

  beforeEach(() => {
    t = makeTestPorts();
    app = createApp(t.container);
  });

  it('an assistant runs the course like the lecturer, and the lesson is the lecturer’s', async () => {
    expect((await call('rina', 'POST', '/sessions', { courseId: 'c1', title: 'תרגול' })).status).toBe(403);
    expect(await add(' R@x ')).toEqual({ status: 201, body: { id: 'u4', name: 'רינה', email: 'r@x' } });
    expect((await call('rina', 'GET', '/courses/c1/assistants')).body).toEqual([{ id: 'u4', name: 'רינה', email: 'r@x' }]);

    const lesson = await call('rina', 'POST', '/sessions', { courseId: 'c1', title: 'תרגול' });
    expect(lesson.status).toBe(201);
    expect((await t.ports.sessionRepo.get(lesson.body.id))!.lecturerId).toBe('lect1');
    for (const [method, path, body] of [
      ['POST', `/sessions/${lesson.body.id}/attendance`, { studentNumber: '111111111', studentName: 'דנה' }],
      ['POST', `/sessions/${lesson.body.id}/polls`, { question: 'ש', options: ['א', 'ב'], correctIndex: 0 }],
      ['POST', '/courses/c1/enrollments', { studentNumber: '111111111', name: 'דנה כהן' }],
      ['GET', '/courses/c1/signed-in'],
      ['GET', '/courses/c1/insights'],
      ['POST', `/sessions/${lesson.body.id}/end`],
    ] as const) expect([200, 201], path).toContain((await call('rina', method, path, body)).status);
    expect((await call('lect', 'GET', `/sessions/${lesson.body.id}/qr`)).body.code).toBe('SESSION_ENDED'); // the lecturer's own lesson too
    expect((await call('rina', 'GET', '/attention')).body).toEqual([{ courseId: 'c1', flagged: 0 }]);
  });

  it('only the lecturer deletes the course or changes its staff, and the right is for one course', async () => {
    await add('r@x');
    expect((await call('rina', 'DELETE', '/courses/c1')).status).toBe(403);
    expect((await add('a@x', 'rina')).status).toBe(403);
    expect((await call('rina', 'DELETE', '/courses/c1/assistants/u4')).status).toBe(403);
    expect((await call('rina', 'POST', '/courses', { code: 'X', name: 'x' })).status).toBe(403);
    const other = (await call('boss', 'POST', '/courses', { code: 'B', name: 'אחר' })).body.id;
    expect((await call('rina', 'POST', '/sessions', { courseId: other, title: '' })).status).toBe(403);
    expect((await call('boss', 'GET', '/courses/c1/assistants')).status).toBe(403);

    expect((await call('lect', 'DELETE', '/courses/c1/assistants/u4')).status).toBe(200);
    expect((await call('rina', 'POST', '/sessions', { courseId: 'c1', title: '' })).status).toBe(403);
  });

  it('only an account can be added: not an unknown email, the lecturer, or a student of the course', async () => {
    expect((await add('nobody@x.com')).body.code).toBe('USER_NOT_FOUND');
    expect((await add('l@x')).body.code).toBe('IS_LECTURER');
    await call('lect', 'POST', '/courses/c1/enrollments', { studentNumber: '111111111', name: 'דנה כהן' });
    expect((await add('d@x')).body.code).toBe('IS_STUDENT');
    await add('r@x');
    expect((await add('r@x')).status).toBe(201); // again changes nothing
    expect((await call('lect', 'GET', '/courses/c1/assistants')).body).toHaveLength(1);
  });

  it('an assistant who tried the check-in is not counted in the class', async () => {
    await add('r@x');
    for (let week = 0; week < 4; week++) {
      const { id } = (await call('lect', 'POST', '/sessions', { courseId: 'c1', title: '' })).body;
      if (week === 0) await call('lect', 'POST', `/sessions/${id}/attendance`, { studentNumber: '444444444', studentName: 'רינה' });
      await call('lect', 'POST', `/sessions/${id}/attendance`, { studentNumber: '111111111', studentName: 'דנה' });
      await call('lect', 'POST', `/sessions/${id}/end`);
      t.clock.advance(7 * 24 * 3600_000);
    }
    expect((await call('lect', 'GET', '/courses/c1/insights')).body.flagged).toEqual([]);
    await call('lect', 'DELETE', '/courses/c1/assistants/u4');
    t.clock.advance(3 * 60_000);
    expect((await call('lect', 'GET', '/courses/c1/insights')).body.flagged).toHaveLength(1); // now a student who stopped coming
  });

  it('nobody is both a student and an assistant of a course, whichever came first', async () => {
    await add('r@x');
    expect((await call('lect', 'POST', '/courses/c1/enrollments', { studentNumber: '444444444', name: 'רינה' })).body.code).toBe('IS_ASSISTANT');
    const imported = (await call('lect', 'POST', '/courses/c1/roster', { text: '444444444 רינה\n111111111 דנה כהן' })).body;
    expect(imported).toEqual({ added: 1, updated: 0, skipped: [{ line: 1, text: '444444444 רינה', reason: 'ASSISTANT' }] });

    const row = (await call('lect', 'POST', '/courses/c1/enrollments', { studentNumber: '555555555', name: 'גיל' })).body;
    Object.assign((await t.ports.userRepo.get('u4'))!, { email: 'rina@x.com' });
    expect((await call('lect', 'PUT', `/courses/c1/enrollments/${row.id}`, { email: 'Rina@x.com' })).body.code).toBe('IS_ASSISTANT');

    // On the roster by email, before the first visit links the row.
    await t.ports.enrollmentRepo.create({ courseId: 'c1', email: 'new@x.com', studentNumber: '', name: 'חדש', addedAt: t.clock.now() });
    expect((await add('new@x.com')).body.code).toBe('IS_STUDENT');
    // Not on the roster, but with homework in the course. A check-in alone is allowed.
    const { id } = (await call('lect', 'POST', '/sessions', { courseId: 'c1', title: '' })).body;
    await call('lect', 'POST', `/sessions/${id}/attendance`, { studentNumber: '222222222', studentName: 'אבי' });
    const a = await t.ports.assignmentRepo.create({ courseId: 'c1', title: 'תרגיל', guideStatus: 'ready', createdAt: t.clock.now() } as never);
    const check = await t.ports.submissionRepo.create({ assignmentId: a.id, studentNumber: '222222222', studentId: 'u2', checkCount: 1, submittedAt: t.clock.now() } as never);
    expect((await add('a@x')).body.code).toBe('IS_STUDENT');
    expect((await call('lect', 'GET', '/courses/c1/assistants')).body).toHaveLength(1);

    // The assistant reads a student's work, and only in their course.
    expect((await call('rina', 'GET', `/submissions/${check.id}`)).status).toBe(200);
    await call('lect', 'DELETE', '/courses/c1/assistants/u4');
    expect((await call('rina', 'GET', `/submissions/${check.id}`)).status).toBe(403);
  });

  it('two changes at the same moment are both kept', async () => {
    await Promise.all([add('r@x'), add('a@x')]);
    await Promise.all([call('lect', 'DELETE', '/courses/c1/assistants/u4'), add('d@x')]);
    expect((await call('lect', 'GET', '/courses/c1/assistants')).body.map((a: { id: string }) => a.id).sort()).toEqual(['u1', 'u2']);
  });

  it('a lecturer whose role was taken away runs nothing, their old courses included', async () => {
    const app2 = createApp({ ...t.container, resolveUser: async () => ({ id: 'lect1', name: 'ד״ר לוי', email: 'l@x', role: 'student', studentNumber: '999999999' }) });
    expect((await app2.request('/courses/c1/insights', { headers: { Authorization: 'Bearer x' } })).status).toBe(403);
  });

  it('every staff route checks the course itself: an assistant of another course is refused by each one', async () => {
    await add('r@x');
    const now = t.clock.now();
    const courses = (await call('boss', 'POST', '/courses', { code: 'B', name: 'אחר' })).body.id;
    const sessions = (await call('boss', 'POST', '/sessions', { courseId: courses, title: '' })).body.id;
    const polls = (await call('boss', 'POST', `/sessions/${sessions}/polls`, { question: 'ש', options: ['א', 'ב'] })).body.id;
    const attendance = (await call('boss', 'POST', `/sessions/${sessions}/attendance`, { studentNumber: '111111111', studentName: 'דנה' })).body.id;
    const p = t.ports;
    const seed = async (repo: { create(data: never): Promise<{ id: string }> }, data: object) => (await repo.create(data as never)).id;
    const assignments = await seed(p.assignmentRepo, { courseId: courses, title: 'ת', guideStatus: 'ready', createdAt: now });
    const concepts = await seed(p.conceptRepo, { courseId: courses, key: 'k', name: 'מושג', status: 'accepted' });
    const headcounts = (await p.headcountRepo.create({ sessionId: sessions, peopleCount: 1, confidence: 1, boxes: [], checkinsAtSnap: 1, createdAt: now }, Buffer.from('x'))).id;
    const ids: Record<string, string> = {
      courses,
      sessions,
      polls,
      attendance,
      assignments,
      concepts,
      headcounts,
      challenges: (await p.challengeRepo.create({ sessionId: sessions, headcountId: headcounts, type: 'visual_ping', status: 'active', startedAt: now, expiresAt: now, secret: 'x' }, Buffer.from('x'))).id,
      submissions: await seed(p.submissionRepo, { assignmentId: assignments, studentNumber: '111111111', checkCount: 1 }),
      posts: await seed(p.postRepo, { courseId: courses, sessionId: sessions, text: 'ש', votes: 0, postedAt: now }),
      recordings: await seed(p.recordingRepo, { sessionId: sessions, kind: 'transcript', status: 'done', createdAt: now }),
      practice: await seed(p.practiceRepo, { sessionId: sessions, question: 'ש', answer: 'ת', createdAt: now }),
      materials: await seed(p.materialRepo, { sessionId: sessions, title: 'ק', kind: 'link', createdAt: now }),
      quiz: await seed(p.quizRepo, { courseId: courses, conceptId: concepts, question: 'ש', options: ['א', 'ב'], correctIndex: 0, explanation: '', createdAt: now }),
    };
    const doc = openApiDocument(app) as unknown as { paths: Record<string, Record<string, Operation>>; components: { schemas: Record<string, Schema> } };
    const unchecked: string[] = [];
    let refused = 0;
    for (const [path, item] of Object.entries(doc.paths)) {
      for (const [method, op] of Object.entries(item)) {
        if (!op.security?.[0].bearer.includes('assistant')) continue;
        const name = `${method.toUpperCase()} ${path}`;
        if (!path.includes('{id}')) {
          unchecked.push(name);
          continue;
        }
        expect(ids[path.split('/')[1]], `no seed for ${name}`).toBeTruthy();
        const schema = op.requestBody?.content['application/json']?.schema;
        const query = (op.parameters ?? []).filter((q) => q.in === 'query' && q.required).map((q) => `${q.name}=${sample(q.schema, doc.components.schemas)}`);
        const url = `${path.replace('{id}', ids[path.split('/')[1]]).replace(/\{\w+\}/g, 'nope')}${query.length ? `?${query.join('&')}` : ''}`;
        const { status, body } = await call('rina', method.toUpperCase(), url, schema && sample(schema, doc.components.schemas));
        expect(status, `${name} ${JSON.stringify(body)}`).toBe(403);
        refused++;
      }
    }
    // These name no course in the address: the first checks the one in its body (above), the others read only the caller's own.
    expect(unchecked.sort()).toEqual(['GET /attention', 'GET /departments', 'POST /polls/drafts', 'POST /sessions']);
    expect(refused).toBeGreaterThan(60);
  });
});

interface Schema {
  $ref?: string;
  type?: string | string[];
  enum?: unknown[];
  anyOf?: Schema[];
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  minItems?: number;
  minLength?: number;
  minimum?: number;
}
interface Operation {
  security?: { bearer: string[] }[];
  parameters?: { name: string; in: string; required?: boolean; schema: Schema }[];
  requestBody?: { content: Record<string, { schema: Schema }> };
}

/** The smallest value a schema accepts, so that a request gets past validation and reaches the check of the course. */
function sample(s: Schema, all: Record<string, Schema>): unknown {
  if (s.$ref) return sample(all[s.$ref.split('/').pop()!], all);
  if (s.enum) return s.enum[0];
  if (s.anyOf) return sample(s.anyOf[0], all);
  const type = Array.isArray(s.type) ? s.type[0] : s.type;
  if (type === 'object') return Object.fromEntries((s.required ?? []).map((k) => [k, sample(s.properties![k], all)]));
  if (type === 'array') return Array.from({ length: s.minItems ?? 0 }, () => sample(s.items!, all));
  if (type === 'integer' || type === 'number') return s.minimum ?? 0;
  if (type === 'boolean') return true;
  return 'x'.repeat(Math.max(1, s.minLength ?? 1));
}
