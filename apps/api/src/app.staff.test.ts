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

  it('every route of the course staff checks the course itself: an assistant of another course gets nowhere', async () => {
    await add('r@x');
    const other = (await call('boss', 'POST', '/courses', { code: 'B', name: 'אחר' })).body.id;
    const session = (await call('boss', 'POST', '/sessions', { courseId: other, title: '' })).body.id;
    const poll = (await call('boss', 'POST', `/sessions/${session}/polls`, { question: 'ש', options: ['א', 'ב'] })).body.id;
    const ids: Record<string, string> = { courses: other, sessions: session, polls: poll };
    let checked = 0;
    for (const [path, item] of Object.entries(openApiDocument(app).paths ?? {})) {
      const id = ids[path.split('/')[1]];
      if (!id || !path.includes('{id}')) continue;
      for (const [method, op] of Object.entries(item as Record<string, { security?: { bearer: string[] }[] }>)) {
        if (!op.security?.[0].bearer.includes('assistant')) continue;
        const { status } = await call('rina', method.toUpperCase(), path.replace('{id}', id).replace(/\{\w+\}/g, 'nope'), method === 'get' || method === 'delete' ? undefined : {});
        // 400 when the body is refused before the handler runs; nothing was read or done then either.
        expect([400, 403], `${method} ${path}`).toContain(status);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(25);
  });
});
