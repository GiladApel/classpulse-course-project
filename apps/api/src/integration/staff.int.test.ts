import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, type Harness, type TestUser } from './harness.js';

/** What the lecturer of a course may list and follow live, and so its assistant too. */
const STAFF_TABLES = { attendance_records: 'session.course', enrollments: 'course', submissions: 'assignment.course' };

describe('Integration: a teaching assistant against the real PocketBase rules', () => {
  let h: Harness;
  let assistant: TestUser;
  let dana: TestUser;
  let session: string;
  const read = async (who: TestUser, table: string, path: string) => (await who.pb.collection(table).getFullList({ filter: `${path} = "${h.course.id}"` })).length;
  const add = () => h.call(h.lecturer, 'POST', `/courses/${h.course.id}/assistants`, { email: assistant.record.email });

  beforeAll(async () => {
    h = await createHarness();
    assistant = await h.makeUser('student', h.studentNo());
    dana = await h.makeUser('student', h.studentNo());
    session = (await h.startSession()).id;
    await h.checkIn(session, dana);
    expect((await h.call(h.lecturer, 'POST', `/courses/${h.course.id}/enrollments`, { studentNumber: dana.record.student_id, name: 'דנה' })).status).toBe(201);
    const now = new Date().toISOString();
    const homework = await h.admin.collection('assignments').create({ course: h.course.id, title: 'תרגיל', guide_status: 'ready', created_at: now });
    await h.admin.collection('submissions').create({ assignment: homework.id, student: dana.record.id, student_number: dana.record.student_id, student_name: 'דנה', status: 'done', total: -1, submitted_at: now, handed_in_at: now });
  });
  afterAll(async () => h?.cleanup());

  it('reads the course’s rows as the lecturer does, from the moment they are added until they are removed', async () => {
    const all = async (who: TestUser) => Promise.all(Object.entries(STAFF_TABLES).map(([table, path]) => read(who, table, path)));
    const lecturer = await all(h.lecturer);
    expect(lecturer).toEqual([1, 1, 1]);
    expect(await all(assistant)).toEqual([0, 0, 0]);

    expect((await add()).status).toBe(201);
    expect(await all(assistant)).toEqual(lecturer);
    expect((await h.call(assistant, 'GET', `/sessions/${session}/qr`)).status).toBe(200);

    expect((await h.call(h.lecturer, 'DELETE', `/courses/${h.course.id}/assistants/${assistant.record.id}`)).status).toBe(200);
    expect(await all(assistant)).toEqual([0, 0, 0]);
    expect((await h.call(assistant, 'GET', `/sessions/${session}/qr`)).status).toBe(403);
  });

  it('gets new check-ins live', async () => {
    await add();
    const seen: string[] = [];
    await assistant.pb.collection('attendance_records').subscribe('*', (e) => void seen.push(e.record.student));
    const avi = await h.makeUser('student', h.studentNo());
    await h.checkIn(session, avi);
    await expect.poll(() => seen, { timeout: 5000 }).toContain(avi.record.id);
    await assistant.pb.collection('attendance_records').unsubscribe();
  });

  it('cannot write past the API, see hidden fields, or reach another course', async () => {
    await expect(assistant.pb.collection('courses').update(h.course.id, { assistants: [dana.record.id] })).rejects.toMatchObject({ status: 403 });
    expect((await assistant.pb.collection('sessions').getOne(session)).qr_secret).toBeUndefined();
    expect((await assistant.pb.collection('courses').getOne(h.course.id)).calendar_key).toBeUndefined();
    await expect(assistant.pb.collection('department_heads').getFullList()).rejects.toMatchObject({ status: 403 });

    const other = await h.admin.collection('courses').create({ code: `O${h.run}`, name: 'other', lecturer: h.lecturer.record.id });
    await h.admin.collection('enrollments').create({ course: other.id, student_number: dana.record.student_id, name: 'דנה', added_at: new Date().toISOString() });
    expect(await assistant.pb.collection('enrollments').getFullList({ filter: `course = "${other.id}"` })).toEqual([]);
    await h.admin.collection('courses').delete(other.id);
  });
});
