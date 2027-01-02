import { useEffect, useState } from 'react';
import { keepFresh } from './keepFresh';
import { pb } from './pb';
import type { CourseRecord, SessionRecord } from './timetable';
import { errorMessage } from './useAction';

export interface LiveSession {
  session: SessionRecord | null;
  course: CourseRecord | undefined;
  /** The lesson is running: students can check in, ask and vote. */
  live: boolean;
  /** The lecturer asked students to hold their questions until after class. */
  questionsPaused: boolean;
  error: string;
}

/** One lesson record, loaded once with its course and kept live, for the lesson page and everything inside it. */
export function useSession(id: string): LiveSession {
  const [session, setSession] = useState<(SessionRecord & { questions_paused?: boolean }) | null>(null);
  const [course, setCourse] = useState<CourseRecord>();
  const [error, setError] = useState('');

  useEffect(() => {
    setSession(null);
    setError('');
    let cancelled = false;
    let loaded = false;
    let changes = 0;
    const col = pb.collection('sessions');
    const load = () => {
      const before = changes;
      col
        .getOne<SessionRecord>(id, { expand: 'course' })
        .then((s) => {
          if (cancelled) return;
          loaded = true;
          setError('');
          setCourse(s.expand?.course as CourseRecord | undefined);
          if (changes === before) setSession(s); // a change that came meanwhile is newer
        })
        .catch((e) => !cancelled && !loaded && setError(e?.status === 404 ? 'השיעור לא נמצא' : errorMessage(e)));
    };
    const stop = keepFresh(
      'sessions',
      () =>
        // A live change carries the record without its expanded course, which never changes anyway.
        col.subscribe<SessionRecord>(id, ({ record }) => {
          changes++;
          if (!cancelled) setSession(record);
        }),
      load,
    );
    return () => {
      cancelled = true;
      stop();
    };
  }, [id]);

  return { session, course, live: session?.status === 'active', questionsPaused: !!session?.questions_paused, error };
}
