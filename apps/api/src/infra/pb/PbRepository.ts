import { type BatchService, ClientResponseError, type RecordModel, type RecordService } from 'pocketbase';
import type PocketBase from 'pocketbase';
import type { LearningEvent } from '../../events/types.js';
import { oneUpdateAtATime } from './pbClient.js';
import type { Entity, EventfulRepository, Repository } from '../Repository.js';

export abstract class PbRepository<T extends Entity> implements Repository<T>, EventfulRepository<T> {
  protected readonly col: RecordService;

  constructor(
    protected readonly pb: PocketBase,
    private readonly collection: string,
    protected readonly expand?: string,
  ) {
    this.col = pb.collection(collection);
  }

  protected abstract toEntity(rec: RecordModel): T;
  protected abstract toRecord(data: Partial<Omit<T, 'id'>>): Record<string, unknown>;

  async get(id: string): Promise<T | null> {
    return this.orNull(() => this.col.getOne(id, { expand: this.expand }));
  }

  async create(data: Omit<T, 'id'>): Promise<T> {
    return this.toEntity(await this.col.create(this.toRecord(data as Partial<Omit<T, 'id'>>), { expand: this.expand }));
  }

  async update(id: string, data: Partial<Omit<T, 'id'>>): Promise<T> {
    return this.toEntity(await this.col.update(id, this.toRecord(data), { expand: this.expand }));
  }

  createWithEvent(data: Omit<T, 'id'>, event: LearningEvent): Promise<T> {
    return this.withEvent(event, (batch) => batch.collection(this.collection).create(this.toRecord(data as Partial<Omit<T, 'id'>>), { expand: this.expand }));
  }

  updateWithEvent(id: string, data: Partial<Omit<T, 'id'>>, event: LearningEvent): Promise<T> {
    return oneUpdateAtATime(this.collection, id, () => this.withEvent(event, (batch) => batch.collection(this.collection).update(id, this.toRecord(data), { expand: this.expand })));
  }

  /** One PocketBase batch is one transaction: the record and its learning event are both written, or neither is. */
  private async withEvent(event: LearningEvent, write: (batch: BatchService) => void): Promise<T> {
    const batch = this.pb.createBatch();
    write(batch);
    batch.collection('learning_events').create(eventRecord(event));
    const [written] = await batch.send();
    return this.toEntity(written.body as RecordModel);
  }

  protected async first(filter: string, params: Record<string, unknown>): Promise<T | null> {
    return this.orNull(() => this.col.getFirstListItem(this.pb.filter(filter, params), { expand: this.expand }));
  }

  private async orNull(fetch: () => Promise<RecordModel>): Promise<T | null> {
    try {
      return this.toEntity(await fetch());
    } catch (e) {
      if (e instanceof ClientResponseError && e.status === 404) return null;
      throw e;
    }
  }
}

export const eventRecord = (e: LearningEvent): Record<string, unknown> => ({
  at: e.at.toISOString(),
  actor: e.actor,
  verb: e.verb,
  object_type: e.object.type,
  object_id: e.object.id,
  // Relations, so that deleting the lesson, the course or the homework takes its events along.
  ...('sessionId' in e.context ? { session: e.context.sessionId } : { course: e.context.courseId }),
  ...(e.object.type === 'homework' ? { assignment: e.object.id } : {}),
  result: e.result ?? null,
});

export const toDate = (v: unknown): Date | undefined => (typeof v === 'string' && v ? new Date(v) : undefined);

/** Drops undefined keys so partial updates don't blank fields. */
export const compact = (o: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
