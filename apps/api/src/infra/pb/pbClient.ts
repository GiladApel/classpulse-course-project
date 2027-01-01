import PocketBase, { type SendOptions } from 'pocketbase';
import { KeyedLock } from '../KeyedLock.js';

export interface UserIdentity {
  id: string;
  name: string;
  email: string;
  role: 'student' | 'lecturer';
  studentNumber: string;
}

const updates = new KeyedLock();
const recordPath = (collection: string, id: string) => `/api/collections/${collection}/records/${id}`;

/**
 * Updates of one record run one after another. PocketBase reads a record, changes it and saves all of its fields, so of two
 * updates at the same moment the second would undo the first, even when they change different fields.
 */
export const oneUpdateAtATime = <T>(collection: string, id: string, update: () => Promise<T>): Promise<T> => updates.run(recordPath(collection, id), update);

class SerialUpdatesClient extends PocketBase {
  override send<T = unknown>(path: string, options: SendOptions): Promise<T> {
    return options.method === 'PATCH' ? updates.run(path, () => super.send<T>(path, options)) : super.send<T>(path, options);
  }
}

export async function createSuperuserClient(url: string, email: string, password: string): Promise<PocketBase> {
  const pb = new SerialUpdatesClient(url);
  // The SDK cancels concurrent duplicate requests by default — fatal for a server handling many students at once.
  pb.autoCancellation(false);
  await pb.collection('_superusers').authWithPassword(email, password, { autoRefreshThreshold: 30 * 60 });
  return pb;
}

/** Resolves a client's PB auth token to a user by asking PB to refresh it (validates signature + expiry). */
export async function resolveUser(url: string, token: string): Promise<UserIdentity | null> {
  const pb = new PocketBase(url);
  pb.autoCancellation(false);
  pb.authStore.save(token);
  try {
    const { record } = await pb.collection('users').authRefresh();
    return {
      id: record.id,
      name: record.name ?? '',
      email: record.email ?? '',
      role: record.role === 'lecturer' ? 'lecturer' : 'student',
      studentNumber: record.student_id ?? '',
    };
  } catch {
    return null;
  }
}
