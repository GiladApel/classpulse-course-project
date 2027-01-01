import type { RecordModel } from 'pocketbase';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { LearningEvent } from '../events/types.js';
import { PbAttendanceRepository } from '../infra/pb/PbAttendanceRepository.js';
import { PbPollVoteRepository } from '../infra/pb/PbEngagementRepositories.js';
import { createHarness, type Harness, type TestUser } from './harness.js';

describe('Integration: learning events against real PocketBase (ADR-019)', () => {
  let h: Harness;
  let sessionId: string;
  let dana: TestUser;
  let avi: TestUser;

  const eventsOf = (filter: string): Promise<RecordModel[]> => h.admin.collection('learning_events').getFullList({ filter, sort: 'at' });
  const number = (u: TestUser) => u.record.student_id as string;

  beforeAll(async () => {
    h = await createHarness();
    sessionId = (await h.startSession()).id;
    [dana, avi] = [await h.makeUser('student', h.studentNo()), await h.makeUser('student', h.studentNo())];
  });
  afterAll(async () => h?.cleanup());

  it('a check-in, its removal, a tap on "I\'m lost", a vote, a homework check and a graded hand-in each leave one event', async () => {
    const { id: recordId } = await h.checkIn(sessionId, dana);
    await h.checkIn(sessionId, dana); // already present: no second event
    await h.call(dana, 'POST', `/sessions/${sessionId}/lost`);
    await h.call(dana, 'POST', `/sessions/${sessionId}/lost`); // inside the cooldown
    const poll = (await h.call(h.lecturer, 'POST', `/sessions/${sessionId}/polls`, { question: 'מה נכון?', options: ['א', 'ב'], correctIndex: 1, open: true })).body;
    expect((await h.call(dana, 'POST', `/polls/${poll.id}/votes`, { optionIndex: 1 })).status).toBe(201);
    expect((await h.call(dana, 'POST', `/polls/${poll.id}/votes`, { optionIndex: 0 })).body.code).toBe('ALREADY_VOTED');

    const lesson = await eventsOf(`session = "${sessionId}" && actor = "${number(dana)}"`);
    expect(lesson.map((e) => [e.verb, e.object_type, e.object_id])).toEqual([
      ['checked-in', 'lesson', sessionId],
      ['lost', 'lesson', sessionId],
      ['answered', 'poll', poll.id],
    ]);
    expect(lesson[2].result).toEqual({ correct: true });

    const form = new FormData();
    form.set('title', 'תרגיל');
    form.set('file', new File([Buffer.from('%PDF-1.4 homework')], 'hw.pdf', { type: 'application/pdf' }));
    const homework = (await h.call(h.lecturer, 'POST', `/courses/${h.course.id}/assignments`, form)).body;
    await h.container.queue.idle();
    for (const step of ['checks', 'handin']) {
      const solution = new FormData();
      solution.set('files', new File([Buffer.from('%PDF-1.4 solution')], 'sol.pdf', { type: 'application/pdf' }));
      await h.call(dana, 'POST', `/assignments/${homework.id}/${step}`, solution);
      await h.container.queue.idle();
    }
    const [checked, graded, ...rest] = await eventsOf(`assignment = "${homework.id}"`);
    expect(rest).toEqual([]);
    expect(checked).toMatchObject({ verb: 'checked', actor: number(dana) });
    expect(graded).toMatchObject({ verb: 'graded', actor: number(dana), course: h.course.id, session: '', result: { score: 0.36 } });

    // Deleting the homework takes its events along.
    await h.call(h.lecturer, 'DELETE', `/assignments/${homework.id}`);
    expect(await eventsOf(`object_id = "${homework.id}"`)).toEqual([]);

    // Last, because a removed check-in also ends a walk-in student's membership of the course.
    expect((await h.call(h.lecturer, 'DELETE', `/attendance/${recordId}`)).status).toBe(200);
    expect((await eventsOf(`session = "${sessionId}" && actor = "${number(dana)}"`)).at(-1)).toMatchObject({ verb: 'removed', object_id: sessionId });
  });

  it('the action and its event are written together or not at all', async () => {
    const attendance = new PbAttendanceRepository(h.admin);
    const at = new Date();
    const record = { sessionId, studentNumber: number(avi), studentName: 'אבי', deviceId: '', checkedInAt: at, method: 'manual' as const, status: 'present' as const, note: '' };
    const event: LearningEvent = { at, actor: number(avi), verb: 'checked-in', object: { type: 'lesson', id: sessionId }, context: { sessionId } };

    // A refused event takes the action back...
    await expect(attendance.createWithEvent(record, { ...event, verb: 'bogus' as LearningEvent['verb'] })).rejects.toThrow();
    expect(await attendance.findBySessionAndStudentNumber(sessionId, number(avi))).toBeNull();
    // ...and a refused action leaves no event.
    await attendance.createWithEvent(record, event);
    await expect(attendance.createWithEvent(record, event)).rejects.toThrow();
    expect(await eventsOf(`actor = "${number(avi)}"`)).toHaveLength(1);
  });

  it('votes at the same moment: one vote and one event', async () => {
    const poll = (await h.call(h.lecturer, 'POST', `/sessions/${sessionId}/polls`, { question: 'עוד אחת', options: ['א', 'ב'], correctIndex: 0, open: true })).body;
    const votes = new PbPollVoteRepository(h.admin);
    const at = new Date();
    const attempt = () =>
      votes.createWithEvent(
        { pollId: poll.id, studentNumber: number(avi), optionIndex: 0 },
        { at, actor: number(avi), verb: 'answered', object: { type: 'poll', id: poll.id }, context: { sessionId }, result: { correct: true } },
      );
    const done = await Promise.allSettled([attempt(), attempt(), attempt()]);
    expect(done.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await eventsOf(`object_id = "${poll.id}"`)).toHaveLength(1);
  });

  it('nobody but the API reads or writes them: they name the student behind an anonymous tap', async () => {
    for (const who of [h.lecturer, dana]) {
      await expect(who.pb.collection('learning_events').getFullList()).rejects.toMatchObject({ status: 403 });
      const batch = who.pb.createBatch();
      batch.collection('learning_events').create({ at: new Date().toISOString(), actor: '1', verb: 'lost', object_type: 'lesson', object_id: sessionId, session: sessionId });
      await expect(batch.send()).rejects.toThrow();
    }
  });

  it('deleting the course deletes its events', async () => {
    const other = await createHarness();
    const lessonId = (await other.startSession()).id;
    await other.checkIn(lessonId, avi);
    expect(await eventsOf(`object_id = "${lessonId}"`)).toHaveLength(1);
    await other.cleanup();
    expect(await eventsOf(`object_id = "${lessonId}"`)).toEqual([]);
  });
});
