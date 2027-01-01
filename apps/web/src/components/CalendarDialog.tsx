import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { CalendarPlus } from '../lib/icons';
import { useAction } from '../lib/useAction';
import { ButtonLink, Dialog, ErrorText, Field, inputClass, Skeleton } from './ui';

/** The course's calendar feed: the calendar app reads it again by itself, so a change in the timetable gets there too. */
export default function CalendarDialog({ courseId, open, onClose }: { courseId: string; open: boolean; onClose: () => void }) {
  const [url, setUrl] = useState('');
  const { run, error } = useAction();
  useEffect(() => {
    if (open) void run(async () => setUrl(new URL(`/api${(await api.post('/courses/{id}/calendar', { path: { id: courseId } })).path}`, location.origin).href));
  }, [open, courseId]);
  const webcal = url.replace(/^https?/, 'webcal');

  return (
    <Dialog open={open} onClose={onClose} title="הקורס ביומן שלך">
      <p className="text-zinc-700">המפגשים ומועדי ההגשה יופיעו ביומן, ויתעדכנו לבד כשמשהו משתנה.</p>
      <ErrorText>{error}</ErrorText>
      {!url && !error && <Skeleton lines={2} />}
      {url && (
        <>
          <div className="flex flex-wrap gap-2">
            <ButtonLink icon={CalendarPlus} href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`} target="_blank" rel="noreferrer">
              הוספה ל-Google Calendar
            </ButtonLink>
            <ButtonLink variant="secondary" href={webcal}>
              יומן אחר
            </ButtonLink>
          </div>
          <Field label="או הדביקו את הכתובת באפליקציית היומן">
            <input readOnly value={url} dir="ltr" onFocus={(e) => e.currentTarget.select()} className={inputClass} />
          </Field>
        </>
      )}
    </Dialog>
  );
}
