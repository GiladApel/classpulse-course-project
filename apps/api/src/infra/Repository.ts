import type { LearningEvent } from '../events/types.js';

export interface Entity {
  id: string;
}

export interface Repository<T extends Entity> {
  get(id: string): Promise<T | null>;
  create(data: Omit<T, 'id'>): Promise<T>;
  update(id: string, data: Partial<Omit<T, 'id'>>): Promise<T>;
}

/** For records that are also learning actions: the record and its event are written together, or neither is. */
export interface EventfulRepository<T extends Entity> {
  createWithEvent(data: Omit<T, 'id'>, event: LearningEvent): Promise<T>;
  updateWithEvent(id: string, data: Partial<Omit<T, 'id'>>, event: LearningEvent): Promise<T>;
}
