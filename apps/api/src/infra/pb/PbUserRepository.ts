import { ClientResponseError, type RecordModel } from 'pocketbase';
import type PocketBase from 'pocketbase';
import type { ManagedUser, Role, UserActivity, UserRepository } from '../../admin/types.js';

/** What points at a user, grouped as UserActivity reports it: by relation, and by student key in rows that name no account. */
const USER_LINKS: Record<keyof UserActivity, [collection: string, relation: string, number?: string][]> = {
  courses: [
    ['courses', 'lecturer'],
    ['courses', 'assistants.id'],
  ],
  departments: [['department_heads', 'user']],
  attendance: [['attendance_records', 'student', 'student_number']],
  posts: [['feed_posts', 'author', 'author_number']],
  submissions: [['submissions', 'student', 'student_number']],
  other: [
    ['post_votes', 'voter', 'voter_number'],
    ['poll_votes', 'student', 'student_number'],
    ['lost_signals', 'student', 'student_number'],
    ['lesson_feedback', 'student', 'student_number'],
    ['challenge_responses', 'student', 'student_number'],
    ['practice_answers', 'student', 'student_number'],
  ],
};

const toUser = (r: RecordModel): ManagedUser => ({
  id: r.id,
  name: r.name ?? '',
  email: r.email ?? '',
  studentNumber: r.student_id ?? '',
  role: r.role === 'lecturer' ? 'lecturer' : 'student',
});

export class PbUserRepository implements UserRepository {
  constructor(private readonly pb: PocketBase) {}

  async get(id: string): Promise<ManagedUser | null> {
    try {
      return toUser(await this.pb.collection('users').getOne(id));
    } catch (e) {
      if (e instanceof ClientResponseError && e.status === 404) return null;
      throw e;
    }
  }

  async search(q: string, limit: number): Promise<ManagedUser[]> {
    const filter = q ? this.pb.filter('name ~ {:q} || email ~ {:q} || student_id ~ {:q}', { q }) : '';
    const page = await this.pb.collection('users').getList(1, limit, { filter, sort: 'name' });
    return page.items.map(toUser);
  }

  async setRole(id: string, role: Role): Promise<ManagedUser> {
    return toUser(await this.pb.collection('users').update(id, { role }));
  }

  findByEmail(email: string) {
    return this.first(this.pb.filter('email = {:e}', { e: email.toLowerCase() }));
  }

  findByStudentNumber(studentNumber: string) {
    return studentNumber ? this.first(this.pb.filter('student_id = {:n}', { n: studentNumber })) : Promise.resolve(null);
  }

  async listByStudentNumbers(studentNumbers: string[]): Promise<ManagedUser[]> {
    const users: ManagedUser[] = [];
    // In groups, because PocketBase limits the length of a filter.
    for (let i = 0; i < studentNumbers.length; i += 50) {
      const filter = studentNumbers.slice(i, i + 50).map((n) => this.pb.filter('student_id = {:n}', { n })).join(' || ');
      users.push(...(await this.pb.collection('users').getFullList({ filter })).map(toUser));
    }
    return users;
  }

  async setStudentNumber(id: string, studentNumber: string): Promise<ManagedUser> {
    return toUser(await this.pb.collection('users').update(id, { student_id: studentNumber }));
  }

  async setName(id: string, name: string): Promise<ManagedUser> {
    return toUser(await this.pb.collection('users').update(id, { name }));
  }

  async activity(id: string): Promise<UserActivity> {
    const key = (await this.get(id))?.studentNumber;
    const count = async ([collection, relation, number]: [string, string, string?]) => {
      // A lecturer who adds a student by hand writes the number only. An empty key would equal everybody without one.
      const byKey = number && key ? this.pb.filter(` || (${relation} = '' && ${number} = {:key})`, { key }) : '';
      return (await this.pb.collection(collection).getList(1, 1, { filter: this.pb.filter(`${relation} ?= {:id}`, { id }) + byKey, fields: 'id' })).totalItems;
    };
    const entries = await Promise.all(
      Object.entries(USER_LINKS).map(async ([kind, links]) => [kind, (await Promise.all(links.map(count))).reduce((a, b) => a + b, 0)] as const),
    );
    return Object.fromEntries(entries) as unknown as UserActivity;
  }

  async delete(id: string): Promise<void> {
    await this.pb.collection('users').delete(id);
  }

  private async first(filter: string): Promise<ManagedUser | null> {
    try {
      return toUser(await this.pb.collection('users').getFirstListItem(filter));
    } catch (e) {
      if (e instanceof ClientResponseError && e.status === 404) return null;
      throw e;
    }
  }
}
