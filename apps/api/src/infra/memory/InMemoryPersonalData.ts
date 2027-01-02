import type { DataSubject, PersonalDataStore, PersonalRows } from '../../privacy/types.js';

/** Rows by user id, for tests without a database; the real store is tested on PocketBase. */
export class InMemoryPersonalData implements PersonalDataStore {
  constructor(readonly rows: Record<string, PersonalRows> = {}) {}

  async collect({ id }: DataSubject) {
    return this.rows[id] ?? {};
  }

  async erase({ id }: DataSubject) {
    const n = Object.values(this.rows[id] ?? {}).flat().length;
    delete this.rows[id];
    return n;
  }
}
