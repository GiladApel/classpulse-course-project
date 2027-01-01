import type { RecordModel } from 'pocketbase';
import { pb } from './pb';

/**
 * Opens a protected file, at a page when given. Its URL needs a short-lived token, so it is fetched on the click. The tab
 * is opened first, synchronously, because mobile Safari blocks window.open after an await.
 */
export async function openFile(record: () => Promise<RecordModel> | RecordModel, page?: number): Promise<void> {
  const tab = window.open('about:blank', '_blank');
  const [r, token] = await Promise.all([record(), pb.files.getToken()]).catch((e) => {
    tab?.close();
    throw e;
  });
  const url = `${pb.files.getURL(r, r.file, { token })}${page ? `#page=${page}` : ''}`;
  if (tab) tab.location.href = url;
  else location.href = url;
}
