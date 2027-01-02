import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PbPersonalData, PERSONAL, TEACHING } from '../infra/pb/PbPersonalData.js';
import type { DataSubject } from '../privacy/types.js';
import { createHarness, type Harness, type TestUser } from './harness.js';

describe('Integration: one person’s data', () => {
  let h: Harness;
  let store: PbPersonalData;
  let dana: TestUser;
  let avi: TestUser;
  let insights: string;
  const person = ({ record }: TestUser): DataSubject => ({ id: record.id, email: record.email, studentNumber: record.student_id });
  const counts = async (who: DataSubject) => Object.fromEntries(Object.entries(await store.collect(who)).map(([k, rows]) => [k, rows.length]));

  beforeAll(async () => {
    h = await createHarness();
    store = new PbPersonalData(h.admin);
    [dana, avi] = [await h.makeUser('student', h.studentNo()), await h.makeUser('student', h.studentNo())];
    const { id: session } = await h.startSession();
    const course = h.course.id;
    const at = new Date().toISOString();
    const add = async (collection: string, data: Record<string, unknown>) => (await h.admin.collection(collection).create(data)).id;
    const headcount = await add('headcounts', { session, people_count: 2, confidence: 1, checkins_at_snap: 2 });
    const challenge = await add('challenges', { session, headcount, type: 'rollcall', status: 'closed', secret: 's', started_at: at, expires_at: at });
    const poll = await add('polls', { session, question: 'מה זה OCP?', options: ['א', 'ב'], status: 'closed', source: 'manual', results: [1, 1], created_at: at });
    const assignment = await add('assignments', { course, title: 'תרגיל 1', guide_status: 'ready', created_at: at });
    const handIns: string[] = [];
    for (const { record } of [dana, avi]) {
      const [student, student_number, name] = [record.id, record.student_id, record.name];
      await add('enrollments', { course, student_number, name, email: record.email, added_at: at });
      await add('attendance_records', { session, student, student_number, student_name: name, checked_in_at: at, method: 'qr', status: 'present', device_id: `d-${student}` });
      await add('challenge_responses', { challenge, student, student_number, x: 0.5, y: 0.5, responded_at: at, verdict: 'ok' });
      await add('lost_signals', { session, student, student_number, at });
      const post = await add('feed_posts', { course, session, author: student, author_number: student_number, anonymous: true, text: `שאלה של ${name}`, votes: 1, posted_at: at });
      await add('post_votes', { post, voter: student, voter_number: student_number });
      await add('poll_votes', { poll, student, student_number, option_index: 0 });
      await add('lesson_feedback', { session, student, student_number, rating: 'clear', submitted_at: at });
      handIns.push(await add('submissions', { assignment, student, student_number, student_name: name, status: 'done', total: 80, final_total: 61, submitted_at: at }));
      await add('practice_answers', { course, student, student_number, item: 'quiz:1', option_index: 1, correct: true, day: '2027-01-02', answered_at: at });
      await add('copilot_questions', { course, student_number, text: 'מה זה DIP?', outcome: 'answered', at });
      await add('learning_events', { at, actor: student_number, verb: 'graded', object_type: 'homework', object_id: assignment, course, assignment, result: { score: 0.61 } });
      await add('push_subscriptions', { user: student, student_number, endpoint: `https://push.example/${student}`, p256dh: 'k', auth: 'a', created_at: at });
    }
    insights = await add('assignment_insights', { assignment, submission_count: 2, common_mistakes: [], similar_pairs: [{ a: handIns[0], b: handIns[1], similarity: 0.9 }, { a: 'x', b: handIns[1], similarity: 0.8 }], built_at: at });
  });
  afterAll(async () => h?.cleanup());

  it('the list of places covers the whole schema', async () => {
    const collections = await h.admin.collections.getFullList();
    const users = collections.find((c) => c.name === 'users')!.id;
    const personal = collections.filter((c) => !c.system && c.name !== 'users' && c.fields.some((f) => (f.type === 'relation' && f.collectionId === users) || /(^|_)(number|email)$|^actor$/.test(f.name)));
    expect(personal.map((c) => c.name).sort()).toEqual([...Object.keys(PERSONAL), ...TEACHING].sort());
  });

  it('a copy has every kind of row, with names instead of ids, and nothing of another student', async () => {
    const copy = await store.collect(person(dana));
    for (const [kind, rows] of Object.entries(copy)) expect(rows, kind).toHaveLength(1);
    expect(copy.poll_votes[0]).toEqual({ course: 'Integration', lesson: expect.any(String), poll: 'מה זה OCP?', option_index: 0 });
    expect(copy.feed_posts[0]).toMatchObject({ course: 'Integration', anonymous: true });
    const text = JSON.stringify(copy);
    for (const secret of [avi.record.id, avi.record.student_id, avi.record.email, '61']) expect(text.replaceAll(dana.record.student_id, '').replace(/"[a-z_]*at":"[^"]*"/g, ''), secret).not.toContain(`"${secret}`);
    expect(copy.submissions[0]).not.toHaveProperty('final_total'); // the AI's draft grade is for the staff
    expect(copy.learning_events[0].result).toBeUndefined();
  });

  it('a person without a number gets no row of others without one, and a row of another account stays with it', async () => {
    const fresh = await h.makeUser('student');
    await h.admin.collection('enrollments').create({ course: h.course.id, student_number: '', name: 'עוד לא נכנס', email: 'later@classpulse.test', added_at: new Date().toISOString() });
    expect(Object.values(await counts(person(fresh))).every((n) => n === 0)).toBe(true);
    const claims = { ...person(fresh), studentNumber: avi.record.student_id };
    expect((await counts(claims)).attendance_records).toBe(0);
  });

  it('nobody reads another account or chooses a student number', async () => {
    expect((await h.lecturer.pb.collection('users').getFullList()).map((u) => u.id)).toEqual([h.lecturer.record.id]);
    const fresh = await h.makeUser('student');
    await expect(fresh.pb.collection('users').update(fresh.record.id, { student_id: '123456789' })).rejects.toMatchObject({ status: 404 });
    expect((await fresh.pb.collection('users').update(fresh.record.id, { name: 'שם חדש' })).name).toBe('שם חדש');
    expect((await h.call(fresh, 'POST', '/me/link')).status).toBe(200);
    expect((await h.admin.collection('users').getOne(fresh.record.id)).student_id).not.toBe('');
  });

  it('deleting one student removes every row and the account, and leaves the other student and the totals', async () => {
    const before = await counts(person(avi));
    for (let i = 0; i < 23; i++) await h.admin.collection('lost_signals').create({ session: (await h.admin.collection('sessions').getFirstListItem(`course = "${h.course.id}"`)).id, student: dana.record.id, student_number: dana.record.student_id, at: new Date().toISOString() });
    // A row of each kind and 23 more; the vote on her own question went with the question.
    expect(await store.erase(person(dana))).toBe(Object.keys(PERSONAL).length + 23 - 1);
    expect(Object.values(await counts(person(dana))).every((n) => n === 0)).toBe(true);
    await expect(h.admin.collection('users').getOne(dana.record.id)).rejects.toMatchObject({ status: 404 });

    expect(await counts(person(avi))).toEqual(before);
    const left = await h.admin.collection('assignment_insights').getOne(insights);
    expect(left.submission_count).toBe(2);
    expect(left.similar_pairs).toEqual([{ a: 'x', b: expect.any(String), similarity: 0.8 }]);
    expect((await h.admin.collection('polls').getFirstListItem(`session.course = "${h.course.id}"`)).results).toEqual([1, 1]);
  });
});
