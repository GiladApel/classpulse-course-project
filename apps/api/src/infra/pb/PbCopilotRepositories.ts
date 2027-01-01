import type PocketBase from 'pocketbase';
import type { RecordModel } from 'pocketbase';
import type { CopilotQuestionRepository, PassageRepository } from '../../copilot/repositories.js';
import type { CopilotQuestion, Passage } from '../../copilot/types.js';
import { compact, PbRepository, toDate } from './PbRepository.js';

const optional = (n: number): number | undefined => (n >= 0 ? n : undefined);

export class PbPassageRepository extends PbRepository<Passage> implements PassageRepository {
  constructor(pb: PocketBase) {
    super(pb, 'course_passages');
  }

  async listByCourse(courseId: string) {
    return (await this.col.getFullList({ filter: this.pb.filter('course = {:c}', { c: courseId }) })).map((r) => this.toEntity(r));
  }

  async saveVector(id: string, vector: number[]) {
    await this.col.update(id, { vector: vector.map((x) => Math.round(x * 1e6) / 1e6) });
  }

  async delete(id: string) {
    await this.col.delete(id);
  }

  protected toEntity(r: RecordModel): Passage {
    return {
      id: r.id,
      courseId: r.course,
      sessionId: r.session,
      materialId: r.material || undefined,
      key: r.key,
      kind: r.kind,
      text: r.text,
      startSec: optional(r.start_sec),
      page: optional(r.page),
      vector: Array.isArray(r.vector) ? r.vector : [],
    };
  }

  protected toRecord(d: Partial<Omit<Passage, 'id'>>) {
    return compact({ course: d.courseId, session: d.sessionId, material: d.materialId, key: d.key, kind: d.kind, text: d.text, start_sec: d.startSec ?? -1, page: d.page ?? -1, vector: d.vector });
  }
}

export class PbCopilotQuestionRepository extends PbRepository<CopilotQuestion> implements CopilotQuestionRepository {
  constructor(pb: PocketBase) {
    super(pb, 'copilot_questions');
  }

  async countByStudentSince(studentNumber: string, since: Date) {
    return (await this.col.getList(1, 1, { filter: this.pb.filter('student_number = {:n} && at >= {:since}', { n: studentNumber, since }) })).totalItems;
  }

  async listByCourseSince(courseId: string, since: Date) {
    return (await this.col.getFullList({ filter: this.pb.filter('course = {:c} && at >= {:since}', { c: courseId, since }), sort: 'at' })).map((r) => this.toEntity(r));
  }

  protected toEntity(r: RecordModel): CopilotQuestion {
    return { id: r.id, courseId: r.course, studentNumber: r.student_number, text: r.text, outcome: r.outcome, at: toDate(r.at)! };
  }

  protected toRecord(d: Partial<Omit<CopilotQuestion, 'id'>>) {
    return compact({ course: d.courseId, student_number: d.studentNumber, text: d.text, outcome: d.outcome, at: d.at?.toISOString() });
  }
}
