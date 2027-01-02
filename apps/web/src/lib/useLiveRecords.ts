import { ClientResponseError, type RecordModel } from 'pocketbase';
import { useEffect, useState } from 'react';
import { parseDate } from './device';
import { keepFresh } from './keepFresh';
import { pb } from './pb';
import { errorMessage } from './useAction';

export interface LiveList<T> {
  items: T[];
  /** True until the first load returns, so a screen shows a skeleton instead of a false "empty". */
  loading: boolean;
  error: string;
  retry: () => void;
}

/**
 * Initial load + realtime subscription for one collection (Observer). PocketBase applies the collection's
 * list rule to every event, so each viewer only ever receives what they may see.
 * `sort` must name a real field of the collection — PocketBase rejects the whole query otherwise.
 */
export function useLiveList<T extends RecordModel>(collection: string, filter: string, sort = '', enabled = true): LiveList<T> {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setItems([]);
    setError('');
    setLoading(enabled);
    if (!enabled) return;
    let cancelled = false;
    let loaded = false;
    let latest = 0;
    // What changed while a list was on its way: the change is newer than the list. Null for a deleted record.
    let changed = new Map<string, T | null>();
    const col = pb.collection(collection);

    const load = () => {
      const mine = ++latest;
      changed = new Map();
      col
        .getFullList<T>({ filter, sort: sort || undefined })
        .then((list) => {
          if (cancelled || mine !== latest) return;
          loaded = true;
          setError('');
          setItems([...list.filter((r) => !changed.has(r.id)), ...[...changed.values()].filter((r) => r !== null)]);
        })
        .catch((e) => {
          // A request cancelled by a newer one (PocketBase auto-cancellation) is not a failure, and when a refresh fails
          // the screen keeps what it has.
          if (cancelled || (e instanceof ClientResponseError && e.isAbort)) return;
          console.error(`useLiveList(${collection})`, e);
          if (!loaded) setError(errorMessage(e));
        })
        .finally(() => !cancelled && mine === latest && setLoading(false));
    };

    const stop = keepFresh(
      collection,
      () =>
        col.subscribe<T>(
          '*',
          ({ action, record }) => {
            changed.set(record.id, action === 'delete' ? null : record);
            setItems((prev) => {
              const rest = prev.filter((r) => r.id !== record.id);
              return action === 'delete' ? rest : [...rest, record];
            });
          },
          { filter },
        ),
      load,
    );
    return () => {
      cancelled = true;
      stop();
    };
  }, [collection, filter, sort, enabled, attempt]);

  return { items, loading, error, retry: () => setAttempt((n) => n + 1) };
}

/** The items only, for screens that have not moved to the loading/error states yet. */
export const useLiveRecords = <T extends RecordModel>(collection: string, filter: string, sort = '', enabled = true): T[] =>
  useLiveList<T>(collection, filter, sort, enabled).items;

export type PollRecord = RecordModel & {
  question: string;
  options: string[];
  status: 'draft' | 'open' | 'closed';
  source: 'manual' | 'ai';
  answer_index: number;
  results: { counts: number[]; total: number; correctIndex: number | null } | null;
  created_at: string;
  opened_at: string;
  closed_at: string;
  /** Set when the poll closes by itself. */
  closes_at: string;
};

export type PostRecord = RecordModel & {
  display_name: string;
  anonymous: boolean;
  text: string;
  votes: number;
  answered: boolean;
  answer: string;
  posted_at: string;
};

/** The poll a screen should show: the open one, else the most recently closed one if it closed within `recentSec`. */
export function currentPoll(polls: PollRecord[], recentSec: number): PollRecord | null {
  const open = polls.find((p) => p.status === 'open');
  if (open) return open;
  const closed = polls.filter((p) => p.status === 'closed' && p.closed_at).sort((a, b) => b.closed_at.localeCompare(a.closed_at))[0];
  return closed && Date.now() - parseDate(closed.closed_at).getTime() < recentSec * 1000 ? closed : null;
}

export const votesText = (n: number) => (n === 1 ? 'הצבעה אחת' : `${n} הצבעות`);

export const tally = (options: string[], votes: { option_index: number }[]) => {
  const counts = options.map(() => 0);
  for (const v of votes) if (v.option_index < counts.length) counts[v.option_index]++;
  return counts;
};

/** Re-renders every `ms` so time-based views (e.g. "closed within 60 s") expire on their own. */
export function useTick(ms: number) {
  const [, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}
