import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { paths } from '../lib/api.gen';
import { textFields } from '../lib/form';
import { Trash2, UserPlus } from '../lib/icons';
import { errorMessage, useAction } from '../lib/useAction';
import { Button, Dialog, ErrorText, Field, IconButton, inputClass, Section, Skeleton, useConfirm } from './ui';

type Assistant = paths['/courses/{id}/assistants']['get']['responses'][200]['content']['application/json'][number];

/** Who helps to run the course. The lecturer adds and removes; an assistant only sees the list. */
export default function CourseAssistants({ courseId, owner }: { courseId: string; owner: boolean }) {
  const [assistants, setAssistants] = useState<Assistant[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [adding, setAdding] = useState(false);
  const { run, busy, error, setError } = useAction();
  const confirm = useConfirm();

  const load = useCallback(() => {
    setLoadError('');
    return api.get('/courses/{id}/assistants', { path: { id: courseId } }).then(setAssistants, (e) => setLoadError(errorMessage(e)));
  }, [courseId]);
  useEffect(() => void load(), [load]);

  const close = () => {
    setAdding(false);
    setError('');
  };
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const email = textFields(e.currentTarget)('email');
    if (!(await run(() => api.post('/courses/{id}/assistants', { path: { id: courseId }, body: { email } })))) return;
    close();
    await load();
  };
  const remove = async (a: Assistant) => {
    if (!(await confirm({ title: `להסיר את ${a.name || a.email}?`, body: 'הגישה לניהול הקורס נסגרת מיד. מה שכבר נעשה בקורס נשאר.', confirmLabel: 'הסרה', danger: true }))) return;
    await run(() => api.del('/courses/{id}/assistants/{uid}', { path: { id: courseId, uid: a.id } }));
    await load();
  };

  return (
    <Section
      title="מתרגלים"
      actions={
        owner && (
          <Button variant="secondary" size="sm" icon={UserPlus} onClick={() => setAdding(true)}>
            הוספת מתרגל/ת
          </Button>
        )
      }
    >
      {!adding && <ErrorText>{error}</ErrorText>}
      <ErrorText onRetry={load}>{loadError}</ErrorText>
      {!assistants && !loadError && <Skeleton />}
      {assistants?.length === 0 && <p className="text-zinc-600">אין מתרגלים בקורס.</p>}
      {!!assistants?.length && (
        <ul className="-my-2 divide-y divide-zinc-100">
          {assistants.map((a) => (
            <li key={a.id} className="flex min-h-12 items-center justify-between gap-2 py-1">
              <span className="min-w-0">
                <span className="font-medium">{a.name}</span>{' '}
                <bdi dir="ltr" className="text-sm break-all text-zinc-600">
                  {a.email}
                </bdi>
              </span>
              {owner && <IconButton icon={Trash2} label={`הסרת ${a.name || a.email}`} onClick={() => remove(a)} className="text-bad" />}
            </li>
          ))}
        </ul>
      )}
      <Dialog open={adding} onClose={close} title="הוספת מתרגל/ת">
        <form onSubmit={add} className="flex flex-col gap-4">
          <p className="text-zinc-700">מתרגל/ת עושה בקורס כל מה שמרצה עושה, חוץ ממחיקת הקורס ובחירת מתרגלים.</p>
          <Field label="המייל שאיתו נכנסים לאתר">
            <input name="email" type="email" required maxLength={120} dir="ltr" autoComplete="off" className={inputClass} />
          </Field>
          <ErrorText>{error}</ErrorText>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={close}>
              ביטול
            </Button>
            <Button type="submit" loading={busy}>
              הוספה
            </Button>
          </div>
        </form>
      </Dialog>
    </Section>
  );
}
