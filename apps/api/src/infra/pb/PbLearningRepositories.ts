import type PocketBase from 'pocketbase';
import type { RecordModel } from 'pocketbase';
import type { LearningEvent } from '../../events/types.js';
import type { ConceptRepository, ConceptTagRepository, LearningEventReader } from '../../learning/repositories.js';
import type { Concept, ConceptTag } from '../../learning/types.js';
import { compact, PbRepository, toDate } from './PbRepository.js';

export class PbConceptRepository extends PbRepository<Concept> implements ConceptRepository {
  constructor(pb: PocketBase) {
    super(pb, 'concepts');
  }

  async listByCourse(courseId: string) {
    return (await this.col.getFullList({ filter: this.pb.filter('course = {:c}', { c: courseId }) })).map((r) => this.toEntity(r));
  }

  async delete(id: string) {
    await this.col.delete(id);
  }

  protected toEntity(r: RecordModel): Concept {
    return { id: r.id, courseId: r.course, key: r.key, name: r.name, explanation: r.explanation, status: r.status, sessionId: r.session || undefined };
  }

  protected toRecord(d: Partial<Omit<Concept, 'id'>>) {
    return compact({ course: d.courseId, key: d.key, name: d.name, explanation: d.explanation, status: d.status, session: d.sessionId });
  }
}

export class PbConceptTagRepository extends PbRepository<ConceptTag> implements ConceptTagRepository {
  constructor(pb: PocketBase) {
    super(pb, 'concept_tags');
  }

  async listByCourse(courseId: string) {
    return (await this.col.getFullList({ filter: this.pb.filter('course = {:c}', { c: courseId }) })).map((r) => this.toEntity(r));
  }

  async delete(id: string) {
    await this.col.delete(id);
  }

  protected toEntity(r: RecordModel): ConceptTag {
    return { id: r.id, courseId: r.course, item: r.item, conceptIds: r.concepts ?? [], source: r.source, textHash: r.text_hash, offered: r.offered ?? [] };
  }

  protected toRecord(d: Partial<Omit<ConceptTag, 'id'>>) {
    return compact({ course: d.courseId, item: d.item, concepts: d.conceptIds, source: d.source, text_hash: d.textHash, offered: d.offered });
  }
}

export class PbLearningEventReader implements LearningEventReader {
  constructor(private readonly pb: PocketBase) {}

  /** One query per lesson, one after another: a single filter over both relations cannot use an index. */
  async listByCourse(courseId: string, sessionIds: string[]): Promise<LearningEvent[]> {
    const events = await this.list('course = {:id}', courseId);
    for (const id of sessionIds) events.push(...(await this.list('session = {:id}', id)));
    return events;
  }

  async listByStudent(studentNumber: string, courseId: string, sessionIds: string[]): Promise<LearningEvent[]> {
    const lessons = new Set(sessionIds);
    return (await this.list('actor = {:id}', studentNumber)).filter((e) => ('courseId' in e.context ? e.context.courseId === courseId : lessons.has(e.context.sessionId)));
  }

  private async list(where: string, id: string): Promise<LearningEvent[]> {
    const rows = await this.pb.collection('learning_events').getFullList({
      batch: 1000,
      filter: this.pb.filter(`${where} && verb != 'lost' && verb != 'asked'`, { id }),
      fields: 'at,actor,verb,object_type,object_id,session,course,result',
      sort: 'at,id',
    });
    return rows.map((r) => ({
      at: toDate(r.at)!,
      actor: r.actor,
      verb: r.verb,
      object: { type: r.object_type, id: r.object_id },
      context: r.session ? { sessionId: r.session } : { courseId: r.course },
      result: r.result ?? undefined,
    }));
  }
}
