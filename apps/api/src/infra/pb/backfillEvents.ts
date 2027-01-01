import type PocketBase from 'pocketbase';
import type { RecordModel } from 'pocketbase';
import type { HomeworkReport } from '../../content/types.js';
import { learningEvents } from '../../events/learningEvents.js';
import type { LearningEvent } from '../../events/types.js';
import { eventRecord, toDate } from './PbRepository.js';

const idOf = (e: Pick<LearningEvent, 'verb' | 'actor'> & { object: { id: string } }) => `${e.verb}:${e.object.id}:${e.actor}`;

/**
 * The learning events of actions from before events were recorded (ADR-019), rebuilt from the actions' own records.
 * A check-in, a poll answer or a homework review that already has its event is left alone, so it can run again. "I'm
 * lost" taps are not rebuilt: nothing reads them by student.
 */
export async function missingEvents(pb: PocketBase): Promise<LearningEvent[]> {
  const all = (collection: string, options: { filter?: string; expand?: string; fields?: string } = {}) => pb.collection(collection).getFullList({ batch: 1000, ...options });
  const [known, records, votes, submissions] = await Promise.all([
    all('learning_events', { fields: 'verb,actor,object_id' }),
    all('attendance_records', { filter: "status != 'removed'" }),
    all('poll_votes', { expand: 'poll' }),
    all('submissions', { expand: 'assignment' }),
  ]);
  const have = new Set(known.map((e) => idOf({ verb: e.verb, actor: e.actor, object: { id: e.object_id } })));
  const reviewed = (verb: 'checked' | 'graded', s: RecordModel, report: HomeworkReport | null, total: number, at: Date | undefined) =>
    Array.isArray(report?.marks) && total >= 0 && at
      ? [learningEvents.reviewed(verb, { id: s.assignment, courseId: s.expand!.assignment.course }, s.student_number, { report, total }, at)]
      : [];
  return [
    ...records.map((r) => learningEvents.checkedIn({ sessionId: r.session, studentNumber: r.student_number }, toDate(r.checked_in_at)!)),
    // A vote has no time of its own; its poll's does.
    ...votes.flatMap((v) => {
      const poll = v.expand!.poll as RecordModel;
      const at = toDate(poll.closed_at) ?? toDate(poll.opened_at) ?? toDate(poll.created_at);
      const correctIndex = poll.correct_index >= 0 ? poll.correct_index : null;
      return at ? [learningEvents.answered({ id: poll.id, sessionId: poll.session, correctIndex }, v.student_number, v.option_index, at)] : [];
    }),
    ...submissions.flatMap((s) => [
      ...reviewed('checked', s, s.report, s.total, toDate(s.reviewed_at) ?? toDate(s.submitted_at)),
      ...reviewed('graded', s, s.final_report, s.final_status === 'done' ? s.final_total : -1, toDate(s.handed_in_at)),
    ]),
  ].filter((e) => !have.has(idOf(e)));
}

export async function writeEvents(pb: PocketBase, events: LearningEvent[]): Promise<void> {
  for (const e of events) await pb.collection('learning_events').create(eventRecord(e));
}
