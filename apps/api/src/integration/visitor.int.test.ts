import PocketBase from 'pocketbase';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, type Harness } from './harness.js';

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

  it('every read rule asks for a signed-in user first', async () => {
    for (const c of await h.admin.collections.getFullList()) {
      if (c.system) continue;
      for (const rule of [c.listRule, c.viewRule]) if (rule !== null) expect(rule, c.name).toMatch(/^@request\.auth\.id != ''( && \(.*\))?$/);
    }
  });
});
