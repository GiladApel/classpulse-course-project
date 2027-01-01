import { ClientResponseError, type RecordModel } from 'pocketbase';
import type PocketBase from 'pocketbase';
import type { CourseRepository } from '../../attendance/repositories.js';
import type { Course } from '../../attendance/types.js';
import { compact, toDate } from './PbRepository.js';

const toCourse = (r: RecordModel): Course => ({
  id: r.id,
  code: r.code,
  name: r.name,
  lecturerId: r.lecturer,
  assistantIds: r.assistants ?? [],
  termStart: toDate(r.term_start),
  termEnd: toDate(r.term_end),
  department: r.department || undefined,
});

export class PbCourseRepository implements CourseRepository {
  constructor(private readonly pb: PocketBase) {}

  async get(id: string): Promise<Course | null> {
    return this.orNull(() => this.pb.collection('courses').getOne(id));
  }

  async create(data: Omit<Course, 'id'>): Promise<Course> {
    return toCourse(await this.pb.collection('courses').create({ code: data.code, name: data.name, lecturer: data.lecturerId, assistants: data.assistantIds }));
  }

  async update(id: string, data: Partial<Omit<Course, 'id' | 'lecturerId'>>): Promise<Course> {
    // An empty string clears a PB date field, so "no term dates" is written explicitly.
    const term = (d: Date | undefined) => (d === undefined ? undefined : d.toISOString());
    const record = compact({ code: data.code, name: data.name, assistants: data.assistantIds, department: data.department, term_start: term(data.termStart), term_end: term(data.termEnd) });
    if ('termStart' in data && !data.termStart) record.term_start = '';
    if ('termEnd' in data && !data.termEnd) record.term_end = '';
    return toCourse(await this.pb.collection('courses').update(id, record));
  }

  async delete(id: string): Promise<void> {
    await this.pb.collection('courses').delete(id);
  }

  findByLecturerAndCode(lecturerId: string, code: string): Promise<Course | null> {
    return this.orNull(() => this.pb.collection('courses').getFirstListItem(this.pb.filter('lecturer = {:l} && code = {:c}', { l: lecturerId, c: code })));
  }

  async listByStaff(userId: string): Promise<Course[]> {
    return (await this.pb.collection('courses').getFullList({ filter: this.pb.filter('lecturer = {:u} || assistants.id ?= {:u}', { u: userId }), sort: 'code' })).map(toCourse);
  }

  async listByDepartment(department: string): Promise<Course[]> {
    return (await this.pb.collection('courses').getFullList({ filter: this.pb.filter('department = {:d}', { d: department }), sort: 'name' })).map(toCourse);
  }

  async calendarKey(id: string): Promise<string> {
    return (await this.pb.collection('courses').getOne(id, { fields: 'calendar_key' })).calendar_key;
  }

  async setCalendarKey(id: string, key: string): Promise<void> {
    await this.pb.collection('courses').update(id, { calendar_key: key });
  }

  findByCalendarKey(key: string): Promise<Course | null> {
    return this.orNull(() => this.pb.collection('courses').getFirstListItem(this.pb.filter('calendar_key = {:k}', { k: key })));
  }

  private async orNull(fetch: () => Promise<RecordModel>): Promise<Course | null> {
    try {
      return toCourse(await fetch());
    } catch (e) {
      if (e instanceof ClientResponseError && e.status === 404) return null;
      throw e;
    }
  }
}
