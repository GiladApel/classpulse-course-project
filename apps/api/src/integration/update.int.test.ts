import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { LearningEvent } from '../events/types.js';
import { PbAttendanceRepository } from '../infra/pb/PbAttendanceRepository.js';
import { PbCourseRepository } from '../infra/pb/PbCourseRepository.js';
import { createHarness, type Harness } from './harness.js';

/** PocketBase saves the whole record it has just read, so two updates at once could undo each other. */
describe('Integration: two updates of one record at the same moment', () => {
  let h: Harness;
  beforeAll(async () => {
    h = await createHarness();
  });
  afterAll(async () => h?.cleanup());

  it('keep both, also when they change different fields', async () => {
    const courses = new PbCourseRepository(h.admin);
    let lost = 0;
    for (let i = 0; i < 40; i++) {
      await Promise.all([courses.update(h.course.id, { name: `name ${i}` }), courses.update(h.course.id, { department: `dep ${i}` })]);
      const c = await courses.get(h.course.id);
      if (c?.name !== `name ${i}` || c.department !== `dep ${i}`) lost++;
    }
    expect(lost).toBe(0);
  });

  it('an update that leaves a learning event takes its turn too', async () => {
    const student = await h.makeUser('student', h.studentNo());
    const { id: session } = await h.startSession();
    await h.checkIn(session, student);
    const records = new PbAttendanceRepository(h.admin);
    const [record] = await records.listBySession(session);
    const event: LearningEvent = { at: new Date(), actor: record.studentNumber, verb: 'checked-in', object: { type: 'lesson', id: session }, context: { sessionId: session } };
    for (let i = 0; i < 20; i++) {
      await Promise.all([records.updateWithEvent(record.id, { note: `note ${i}` }, event), records.update(record.id, { studentName: `name ${i}` })]);
      expect(await records.get(record.id)).toMatchObject({ note: `note ${i}`, studentName: `name ${i}` });
    }
  });
});
