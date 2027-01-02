import type PocketBase from 'pocketbase';
import type { RecordModel } from 'pocketbase';
import type { DataSubject, PersonalDataStore, PersonalRows } from '../../privacy/types.js';
import { oneUpdateAtATime } from './pbClient.js';

interface Source {
  /** The relation to the account. */
  user?: string;
  /** The field with the student key. */
  number?: string;
  email?: string;
  /** What the person's copy shows. A hidden field that is not theirs to see is left out here. */
  fields: string[];
  /** Relations whose names say where the row belongs. */
  expand?: string;
}

/** Every collection that says something about a person. An integration test compares this list with the real schema. */
export const PERSONAL: Record<string, Source> = {
  enrollments: { number: 'student_number', email: 'email', fields: ['name', 'email', 'added_at'], expand: 'course' },
  attendance_records: { user: 'student', number: 'student_number', fields: ['student_name', 'checked_in_at', 'method', 'status', 'note', 'device_id'], expand: 'session.course' },
  challenge_responses: { user: 'student', number: 'student_number', fields: ['x', 'y', 'responded_at', 'verdict'], expand: 'challenge.session.course' },
  lost_signals: { user: 'student', number: 'student_number', fields: ['at'], expand: 'session.course' },
  feed_posts: { user: 'author', number: 'author_number', fields: ['text', 'anonymous', 'votes', 'answer', 'posted_at'], expand: 'session,course' },
  post_votes: { user: 'voter', number: 'voter_number', fields: [], expand: 'post.course' },
  poll_votes: { user: 'student', number: 'student_number', fields: ['option_index'], expand: 'poll.session.course' },
  lesson_feedback: { user: 'student', number: 'student_number', fields: ['rating', 'comment', 'submitted_at'], expand: 'session.course' },
  submissions: { user: 'student', number: 'student_number', fields: ['student_name', 'files', 'total', 'report', 'check_count', 'submitted_at', 'handed_in_at', 'late'], expand: 'assignment.course' },
  practice_answers: { user: 'student', number: 'student_number', fields: ['item', 'option_index', 'correct', 'day', 'answered_at'], expand: 'course' },
  copilot_questions: { number: 'student_number', fields: ['text', 'outcome', 'at'], expand: 'course' },
  learning_events: { number: 'actor', fields: ['at', 'verb', 'object_type', 'result'], expand: 'session.course,course,assignment' },
  push_subscriptions: { user: 'user', number: 'student_number', fields: ['endpoint', 'created_at'] },
};
/** Accounts that teach are not erased (PersonalData), so these never hold the person's id then. */
export const TEACHING = ['courses', 'department_heads'];

const NAMES: Record<string, [as: string, field: string]> = { courses: ['course', 'name'], sessions: ['lesson', 'title'], assignments: ['homework', 'title'], polls: ['poll', 'question'] };
/** The migration allows this many changes in one transaction. */
const BATCH = 10;

function placeOf(r: RecordModel): Record<string, unknown> {
  const place: Record<string, unknown> = {};
  for (const related of Object.values(r.expand ?? {}) as RecordModel[]) {
    const name = NAMES[related.collectionName];
    if (name) place[name[0]] = related[name[1]];
    Object.assign(place, placeOf(related));
  }
  return place;
}

export class PbPersonalData implements PersonalDataStore {
  constructor(private readonly pb: PocketBase) {}

  async collect(person: DataSubject): Promise<PersonalRows> {
    const kinds = await Promise.all(
      Object.entries(PERSONAL).map(async ([collection, source]) => {
        const rows = await this.rows(collection, person, source.expand);
        return [collection, rows.map((r) => ({ ...placeOf(r), ...Object.fromEntries(source.fields.map((f) => [f, r[f]])) }))] as const;
      }),
    );
    const data = Object.fromEntries(kinds) as PersonalRows;
    // The score of a hand-in is the AI's draft for the staff; the event of it only says that it happened.
    for (const e of data.learning_events) if (e.verb === 'graded') delete e.result;
    return data;
  }

  async erase(person: DataSubject): Promise<number> {
    let erased = 0;
    for (const collection of Object.keys(PERSONAL)) {
      const rows = await this.rows(collection, person);
      if (collection === 'submissions') await this.forgetSimilar(rows);
      for (let i = 0; i < rows.length; i += BATCH) {
        const batch = this.pb.createBatch();
        for (const r of rows.slice(i, i + BATCH)) batch.collection(collection).delete(r.id);
        await batch.send();
      }
      erased += rows.length;
    }
    await this.pb.collection('users').delete(person.id);
    return erased;
  }

  /** The class analysis of a homework names pairs of similar hand-ins by their ids. */
  private async forgetSimilar(submissions: RecordModel[]): Promise<void> {
    const gone = new Set(submissions.map((s) => s.id));
    for (const assignment of new Set(submissions.map((s) => s.assignment as string))) {
      for (const { id } of await this.pb.collection('assignment_insights').getFullList({ filter: this.pb.filter('assignment = {:a}', { a: assignment }) })) {
        await oneUpdateAtATime('assignment_insights', id, async () => {
          const { similar_pairs } = await this.pb.collection('assignment_insights').getOne(id);
          const kept = ((similar_pairs ?? []) as { a: string; b: string }[]).filter((p) => !gone.has(p.a) && !gone.has(p.b));
          // Inside the lock of this record, so not through the client's own PATCH, which would wait for it.
          const batch = this.pb.createBatch();
          batch.collection('assignment_insights').update(id, { similar_pairs: kept });
          await batch.send();
        });
      }
    }
  }

  private rows(collection: string, person: DataSubject, expand?: string): Promise<RecordModel[]> {
    const { user, number, email } = PERSONAL[collection];
    const is: string[] = [];
    if (user) is.push(this.pb.filter(`${user} = {:id}`, { id: person.id }));
    // An empty key equals the empty field of everybody without one. And a row that names another account is not this person's.
    if (number && person.studentNumber) is.push(this.pb.filter(user ? `(${number} = {:n} && ${user} = '')` : `${number} = {:n}`, { n: person.studentNumber }));
    if (email && person.email) is.push(this.pb.filter(`${email} = {:e}`, { e: person.email.toLowerCase() }));
    return is.length ? this.pb.collection(collection).getFullList({ filter: is.join(' || '), ...(expand ? { expand } : {}) }) : Promise.resolve([]);
  }
}
