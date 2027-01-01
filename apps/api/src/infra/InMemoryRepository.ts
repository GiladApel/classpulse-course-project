import type { LearningEvent } from '../events/types.js';
import { NotFoundError } from '../shared/errors.js';
import type { Entity, EventfulRepository, Repository } from './Repository.js';

export class InMemoryRepository<T extends Entity> implements Repository<T>, EventfulRepository<T> {
  protected items = new Map<string, T>();
  /** The learning events written with this repository's records, in order. */
  readonly events: LearningEvent[] = [];
  private seq = 0;

  async get(id: string): Promise<T | null> {
    return this.items.get(id) ?? null;
  }

  async create(data: Omit<T, 'id'>): Promise<T> {
    const item = { ...data, id: `mem${++this.seq}` } as T;
    this.items.set(item.id, item);
    return item;
  }

  async update(id: string, data: Partial<Omit<T, 'id'>>): Promise<T> {
    const current = this.items.get(id);
    if (!current) throw new NotFoundError(id);
    const next = { ...current, ...data };
    this.items.set(id, next);
    return next;
  }

  async createWithEvent(data: Omit<T, 'id'>, event: LearningEvent): Promise<T> {
    const item = await this.create(data);
    this.events.push(event);
    return item;
  }

  async updateWithEvent(id: string, data: Partial<Omit<T, 'id'>>, event: LearningEvent): Promise<T> {
    const item = await this.update(id, data);
    this.events.push(event);
    return item;
  }

  protected all(): T[] {
    return [...this.items.values()];
  }
}
