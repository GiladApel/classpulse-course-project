import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PbDepartmentHeadRepository } from '../infra/pb/PbDepartmentHeadRepository.js';
import { PbPollRepository } from '../infra/pb/PbEngagementRepositories.js';
import { createHarness, type Harness, type TestUser } from './harness.js';

describe('Integration: department, grades and calendar against real PocketBase', () => {
  let h: Harness;
  let head: TestUser;
  let dana: TestUser;
  const url = (path: string) => `/courses/${h.course.id}${path}`;

  beforeAll(async () => {
    h = await createHarness();
    head = await h.makeUser('lecturer');
    dana = await h.makeUser('student', h.studentNo());
    await h.call(h.lecturer, 'POST', url('/enrollments'), { studentNumber: dana.record.student_id, name: 'דנה' });
  });
  afterAll(async () => h?.cleanup());

  it('a head is set, changed and removed, and sees the courses whose lecturer chose the department', async () => {
    const heads = new PbDepartmentHeadRepository(h.admin);
    const mine = async () => (await heads.list()).filter((x) => x.userId === head.record.id).map((x) => x.department);
    await heads.set(head.record.id, 'x');
    await heads.set(head.record.id, `מחלקה ${h.run}`);
    expect(await mine()).toEqual([`מחלקה ${h.run}`]);
    expect((await h.call(h.lecturer, 'PUT', url('/department'), { department: `מחלקה ${h.run}` })).status).toBe(200);
    expect((await h.call(head, 'GET', '/department')).body).toMatchObject({ courses: [{ id: h.course.id, lecturer: h.lecturer.record.name, numbers: null }] });
    // Being a head opens nothing in PocketBase.
    expect(await head.pb.collection('enrollments').getFullList({ filter: `course = "${h.course.id}"` })).toEqual([]);
    await h.call(h.lecturer, 'PUT', url('/department'), { department: '' });
    expect((await h.call(head, 'GET', '/department')).body.courses).toEqual([]);
    await heads.set(head.record.id, '');
    expect(await mine()).toEqual([]);
  });

  it('exports grades, with an ungraded hand-in as an empty cell', async () => {
    const now = new Date().toISOString();
    const grade = async (title: string, fields: object) => {
      const a = await h.admin.collection('assignments').create({ course: h.course.id, title, guide_status: 'ready', created_at: now });
      const row = { assignment: a.id, student: dana.record.id, student_number: dana.record.student_id, student_name: 'דנה', status: 'done', total: -1, submitted_at: now, handed_in_at: now };
      await h.admin.collection('submissions').create({ ...row, ...fields });
    };
    await grade('A', { final_status: 'done', final_total: 85 });
    await grade('B', { final_status: 'processing' });
    const res = await h.call(h.lecturer, 'GET', url('/grades'));
    expect(Buffer.from(res.body).toString('utf8').trim().split('\r\n')).toEqual(['Email address,ID number,A', `${dana.record.email},${dana.record.student_id},85`]);
  });

  it('knows which lessons had a poll that students could answer, answered or not; a draft is not one', async () => {
    const lesson = async (open: boolean) => {
      const { id } = await h.startSession();
      const draft = (await h.call(h.lecturer, 'POST', `/sessions/${id}/polls`, { question: 'ש', options: ['א', 'ב'] })).body.id;
      if (open) expect((await h.call(h.lecturer, 'POST', `/polls/${draft}/open`, {})).status).toBe(200);
      await h.call(h.lecturer, 'POST', `/sessions/${id}/end`);
      return id;
    };
    const [asked, quiet] = [await lesson(true), await lesson(false)];
    expect([...(await new PbPollRepository(h.admin).lessonsWithPoll(h.course.id))]).toEqual([asked]);
  });

  it('an account that assists a course or heads a department cannot be deleted', async () => {
    const both = await h.makeUser('student', h.studentNo());
    const remove = () => h.container.admins.remove(h.lecturer.record.id, both.record.id);
    expect((await h.call(h.lecturer, 'POST', url('/assistants'), { email: both.record.email })).status).toBe(201);
    await new PbDepartmentHeadRepository(h.admin).set(both.record.id, `מחלקה ${h.run}`);
    await expect(remove()).rejects.toMatchObject({ code: 'USER_HAS_DATA', message: expect.stringMatching(/קורס אחד.*ראשות מחלקה/) });
    await h.call(h.lecturer, 'DELETE', url(`/assistants/${both.record.id}`));
    await new PbDepartmentHeadRepository(h.admin).set(both.record.id, '');
    await remove();
    await expect(h.admin.collection('users').getOne(both.record.id)).rejects.toHaveProperty('status', 404);
  });

  it('keeps one calendar address, which only members get and which no user can read from the course', async () => {
    const { path } = (await h.call(dana, 'POST', url('/calendar'))).body;
    expect((await h.call(h.lecturer, 'POST', url('/calendar'))).body.path).toBe(path);
    expect((await h.call(head, 'POST', url('/calendar'))).status).toBe(409);
    expect((await h.app.request(path)).status).toBe(200);
    for (const who of [dana, h.lecturer]) expect((await who.pb.collection('courses').getOne(h.course.id)).calendar_key).toBeUndefined();
    // Nor can it be guessed letter by letter through a filter.
    await expect(dana.pb.collection('courses').getFullList({ filter: `calendar_key ~ "${path.slice(10, 14)}"` })).rejects.toMatchObject({ status: 400 });
  });
});
