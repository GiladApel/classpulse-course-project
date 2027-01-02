import PocketBase from 'pocketbase';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, type Harness, PASSWORD } from './harness.js';

/** To a rule, a visitor is a user whose id is empty, and so is every empty field it is compared with. */
describe('Integration: a visitor who did not sign in', () => {
  let h: Harness;

  beforeAll(async () => {
    h = await createHarness();
    const { id } = await h.startSession();
    // A student added by hand has no account, and the course has no assistants: both are empty.
    expect((await h.call(h.lecturer, 'POST', `/sessions/${id}/attendance`, { studentNumber: h.studentNo(), studentName: 'דנה' })).status).toBe(201);
    await h.call(h.lecturer, 'POST', `/courses/${h.course.id}/enrollments`, { studentNumber: h.studentNo(), name: 'דנה' });
    const now = new Date().toISOString();
    await h.admin.collection('assignments').create({ course: h.course.id, title: 'תרגיל', guide_status: 'ready', created_at: now });
    await h.admin.collection('practice_questions').create({ session: id, question: 'ש', source: 'manual', created_at: now });
    await h.admin.collection('feed_posts').create({ course: h.course.id, session: id, text: 'ש', posted_at: now });
  });
  afterAll(async () => h?.cleanup());

  it('reads nothing, in any collection', async () => {
    const visitor = new PocketBase(h.admin.baseURL);
    const open: string[] = [];
    for (const { name, system } of await h.admin.collections.getFullList()) {
      if (!system && (await visitor.collection(name).getList(1, 1).then((r) => r.totalItems, () => 0)) > 0) open.push(name);
    }
    expect(open).toEqual([]);
  });

  it('opens no account, whatever they ask to be; a first sign-in with Google does, without a role or a number', async () => {
    const visitor = new PocketBase(h.admin.baseURL);
    const asked = { email: `visitor-${h.run}@classpulse.test`, password: 'visitor-pass-1234', passwordConfirm: 'visitor-pass-1234' };
    for (const more of [{}, { role: 'student' }, { role: 'lecturer' }, { student_id: h.studentNo() }]) {
      await expect(visitor.collection('users').create({ ...asked, ...more })).rejects.toMatchObject({ status: 400 });
    }
    const users = await h.admin.collections.getOne('users');
    expect(users.createRule).toBe("@request.context = 'oauth2' && @request.body.role:isset = false && @request.body.student_id:isset = false");
  });

  it('cannot sign in to an account whose email nobody confirmed, and nobody deletes an account around the API', async () => {
    const student = await h.makeUser('student');
    await expect(student.pb.collection('users').delete(student.record.id)).rejects.toMatchObject({ status: 403 });
    await h.admin.collection('users').update(student.record.id, { verified: false });
    await expect(new PocketBase(h.admin.baseURL).collection('users').authWithPassword(student.record.email, PASSWORD)).rejects.toMatchObject({ status: 403 });
    await expect(student.pb.collection('users').authRefresh()).rejects.toMatchObject({ status: 403 });
  });

  it('every read rule asks for a signed-in user first', async () => {
    for (const c of await h.admin.collections.getFullList()) {
      if (c.system) continue;
      for (const rule of [c.listRule, c.viewRule]) if (rule !== null) expect(rule, c.name).toMatch(/^@request\.auth\.id != ''( && \(.*\))?$/);
    }
  });
});
