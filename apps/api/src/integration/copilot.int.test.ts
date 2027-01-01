import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { minimalPdf } from '../test/fixtures.js';
import { createHarness, type Harness, type TestUser } from './harness.js';

describe('Integration: Course Copilot against real PocketBase (ADR-017)', () => {
  let h: Harness;
  let sessionId: string;
  let dana: TestUser;
  let outsider: TestUser;

  const ask = (who: TestUser, question: string, earlier?: string[]) => h.call(who, 'POST', `/courses/${h.course.id}/copilot`, { question, earlier });
  const passages = () => h.admin.collection('course_passages').getFullList({ filter: `course = "${h.course.id}"` });

  beforeAll(async () => {
    h = await createHarness();
    sessionId = (await h.startSession()).id;
    [dana, outsider] = [await h.makeUser('student', h.studentNo()), await h.makeUser('student', h.studentNo())];
    await h.checkIn(sessionId, dana);
  });
  afterAll(async () => h?.cleanup());

  it('a transcript is found only while its summary is published, and its text stays hidden', async () => {
    const vtt = Buffer.from('WEBVTT\n\n00:14:20.000 --> 00:14:40.000\nתרמיל שברי ממיינים לפי ערך לקילו, וזה אופטימלי.\n');
    const rec = (await h.call(h.lecturer, 'POST', `/sessions/${sessionId}/recordings`, { filename: 'l.vtt', mimeType: 'text/vtt', sizeBytes: vtt.length })).body;
    await h.app.request(`/recordings/${rec.id}/data?offset=0`, { method: 'PUT', headers: { Authorization: `Bearer ${h.lecturer.token}`, 'Content-Type': 'application/octet-stream' }, body: vtt });
    await h.call(h.lecturer, 'POST', `/recordings/${rec.id}/complete`);
    await h.container.queue.idle();
    expect((await ask(dana, 'איך ממיינים בתרמיל שברי?')).body).toEqual({ outcome: 'uncovered', text: '', sources: [] });

    await h.call(h.lecturer, 'POST', `/recordings/${rec.id}/publish`, { published: true });
    await h.container.library.idle();
    const answer = (await ask(dana, 'איך ממיינים בתרמיל שברי?')).body;
    expect(answer).toMatchObject({ outcome: 'answered', sources: [{ sessionId, kind: 'transcript', startSec: 860 }] });
    for (const who of [dana, h.lecturer]) expect((await who.pb.collection('recordings').getOne(rec.id)).transcript).toBeUndefined();

    await h.call(h.lecturer, 'POST', `/recordings/${rec.id}/publish`, { published: false });
    await h.container.library.idle();
    expect(await passages()).toEqual([]);
  });

  it('a PDF is found by its page, and is gone once it is deleted', async () => {
    const form = new FormData();
    form.set('file', new File([new Uint8Array(minimalPdf('Composite treats one object and a group of objects the same way'))], 'slides.pdf', { type: 'application/pdf' }));
    const file = (await h.call(h.lecturer, 'POST', `/sessions/${sessionId}/materials`, form)).body;
    await h.container.library.idle();
    expect((await ask(dana, 'what is Composite?')).body.sources).toEqual([{ sessionId, kind: 'file', materialId: file.id, page: 1, lessonTitle: expect.any(String), fileTitle: 'slides.pdf' }]);
    expect((await passages())[0].vector.length).toBeGreaterThan(0);
    await h.call(h.lecturer, 'DELETE', `/materials/${file.id}`);
    await h.container.library.idle();
    expect(await passages()).toEqual([]);
  });

  it('a closed poll joins the material with its answer', async () => {
    const poll = (await h.call(h.lecturer, 'POST', `/sessions/${sessionId}/polls`, { question: 'איזו תבנית מודיעה למנויים?', options: ['Observer', 'Adapter'], correctIndex: 0, open: true })).body;
    await h.container.library.idle();
    expect(await passages()).toEqual([]);
    await h.call(h.lecturer, 'POST', `/polls/${poll.id}/close`);
    await h.container.library.idle();
    expect((await passages()).map((p) => p.text)).toEqual(['איזו תבנית מודיעה למנויים? Observer / Adapter. התשובה הנכונה: Observer']);
  });

  it('only course members ask; questions and passages are readable by nobody, and each question leaves an event without its text', async () => {
    expect((await ask(outsider, 'מה זה Observer?')).body.code).toBe('NOT_IN_COURSE');
    await ask(dana, 'מה זה Observer?');
    for (const who of [dana, h.lecturer])
      for (const name of ['copilot_questions', 'course_passages']) await expect(who.pb.collection(name).getFullList()).rejects.toMatchObject({ status: 403 });
    const events = await h.admin.collection('learning_events').getFullList({ filter: `course = "${h.course.id}" && verb = "asked"` });
    expect(events.length).toBeGreaterThan(0);
    expect(JSON.stringify(events)).not.toContain('Observer');
  });

  it('the lecturer gets the topics of the week without names; students do not', async () => {
    const res = await h.call(h.lecturer, 'GET', `/courses/${h.course.id}/copilot/topics`);
    expect(res.status).toBe(200);
    expect(res.body.questions).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(res.body)).not.toContain(dana.record.student_id);
    expect((await h.call(dana, 'GET', `/courses/${h.course.id}/copilot/topics`)).status).toBe(403);
  });
});
