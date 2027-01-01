import { type FormEvent, useState } from 'react';
import { api } from '../lib/api';
import type { MaterialRecord, PracticeRecord } from '../lib/content';
import { textFields } from '../lib/form';
import { EllipsisVertical, FileText, Link, Pencil, Plus, Sparkles, Trash2, Upload } from '../lib/icons';
import { pb } from '../lib/pb';
import { useAction } from '../lib/useAction';
import { useLiveRecords } from '../lib/useLiveRecords';
import { Button, Dialog, ErrorText, FilePicker, IconButton, inputClass, Menu, Section, useConfirm, usePrompt } from './ui';
import { Bidi } from './ui/Bidi';

/** Lecturer: what students find on the lecture page. Works during and after the lecture. */
export default function LectureContentPanel({ sessionId }: { sessionId: string }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <PracticeManager sessionId={sessionId} />
      <MaterialsManager sessionId={sessionId} />
    </div>
  );
}

/** One busy label per card, so each button shows its own spinner. */
function useTask() {
  const [task, setTask] = useState('');
  const { run, error, setError } = useAction();
  const go = (label: string, fn: () => Promise<unknown>) => {
    setTask(label);
    return run(fn).finally(() => setTask(''));
  };
  return { task, busy: task !== '', error, clearError: () => setError(''), go };
}

function PracticeManager({ sessionId }: { sessionId: string }) {
  const questions = useLiveRecords<PracticeRecord>('practice_questions', pb.filter('session = {:s}', { s: sessionId }), 'created_at');
  const [text, setText] = useState('');
  const [source, setSource] = useState<'manual' | 'ai'>('manual');
  const [drafts, setDrafts] = useState<string[]>([]);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [adding, setAdding] = useState(false);
  const { task, busy, error, clearError, go } = useTask();
  const confirm = useConfirm();

  const publish = () =>
    go('save', async () => {
      await api.post('/sessions/{id}/practice', { path: { id: sessionId }, body: { question: text.trim(), source } });
      setText('');
      setSource('manual');
      if (drafts.length === 0) setAdding(false);
    });

  const fromDeck = (file: File) => {
    const form = new FormData();
    form.set('deck', file);
    return go('drafts', async () => {
      const result = (await api.post('/sessions/{id}/practice/drafts', { path: { id: sessionId }, body: form })).drafts;
      setDrafts(result);
      setPicked(new Set(result.keys()));
    });
  };

  const toggle = (i: number) => setPicked((p) => (p.has(i) ? new Set([...p].filter((x) => x !== i)) : new Set([...p, i])));

  const addPicked = () =>
    go('add', async () => {
      for (const i of [...picked].sort((a, b) => a - b)) await api.post('/sessions/{id}/practice', { path: { id: sessionId }, body: { question: drafts[i], source: 'ai' } });
      setDrafts([]);
      setPicked(new Set());
      setAdding(false);
    });

  const close = () => {
    setAdding(false);
    clearError();
  };

  /** Moves one draft into the text box for editing; the rest stay in the list. */
  const edit = (i: number) => {
    setText(drafts[i]);
    setSource('ai');
    setDrafts(drafts.filter((_, j) => j !== i));
    setPicked(new Set());
  };

  const remove = async (q: PracticeRecord) => {
    if (await confirm({ title: 'למחוק את השאלה?', body: q.question, confirmLabel: 'מחיקה', danger: true })) await go('remove', () => api.del('/practice/{id}', { path: { id: q.id } }));
  };

  return (
    <Section
      title="שאלות לתרגול"
      actions={
        <Button variant="secondary" size="sm" icon={Plus} onClick={() => setAdding(true)}>
          הוספת שאלה
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        {questions.length === 0 ? (
          <p className="text-sm text-zinc-600">שאלות פתוחות לחזרה, לכל סטודנטי הקורס.</p>
        ) : (
          <ol className="flex flex-col divide-y divide-zinc-100">
            {questions.map((q, i) => (
              <li key={q.id} className="flex items-start justify-between gap-2 py-1">
                <span className="py-2.5">
                  {i + 1}. <Bidi>{q.question}</Bidi>
                </span>
                <IconButton icon={Trash2} label={`מחיקת השאלה ${i + 1}`} onClick={() => remove(q)} className="text-bad" />
              </li>
            ))}
          </ol>
        )}
        {!adding && <ErrorText>{error}</ErrorText>}
      </div>

      <Dialog open={adding} onClose={close} title="הוספת שאלה לתרגול">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={300} placeholder="שאלה חדשה" aria-label="שאלה לתרגול" className={inputClass} />
        <Button variant={drafts.length > 0 ? 'secondary' : 'primary'} loading={task === 'save'} disabled={busy || !text.trim()} onClick={publish}>
          פרסום שאלה
        </Button>
        <FilePicker label="העלאת ההרצאה (PDF): ה-AI יציע 8 שאלות" icon={Sparkles} accept="application/pdf,image/*" onFile={fromDeck} busy={task === 'drafts'} disabled={busy} />
        {task === 'drafts' && (
          <p role="status" className="text-sm text-zinc-600">
            ה-AI קורא את ההרצאה…
          </p>
        )}
        {drafts.length > 0 && (
          <>
            <ul className="flex flex-col gap-2" aria-label="הצעות לשאלות">
              {drafts.map((d, i) => (
                <li key={i} className="flex items-start gap-3 rounded-xl border border-zinc-200 p-3">
                  <input type="checkbox" checked={picked.has(i)} onChange={() => toggle(i)} className="mt-1 size-5 shrink-0 accent-zinc-950" aria-label={`לבחור את "${d}"`} />
                  <p className="flex-1">{d}</p>
                  <IconButton icon={Pencil} label="עריכה" onClick={() => edit(i)} className="-m-2" />
                </li>
              ))}
            </ul>
            <Button loading={task === 'add'} disabled={busy || picked.size === 0} onClick={addPicked}>
              פרסום המסומנות ({picked.size})
            </Button>
          </>
        )}
        <ErrorText>{error}</ErrorText>
      </Dialog>
    </Section>
  );
}

/** The Course Copilot reads PDF and text files only; slides are often uploaded as PowerPoint. */
const OFFICE_FILE = /\.(pptx?|docx?|odp|odt|key|pages)$/i;

function MaterialsManager({ sessionId }: { sessionId: string }) {
  const materials = useLiveRecords<MaterialRecord>('materials', pb.filter('session = {:s}', { s: sessionId }), 'added_at');
  const [adding, setAdding] = useState(false);
  const { task, busy, error, clearError, go } = useTask();
  const confirm = useConfirm();
  const prompt = usePrompt();

  // Picking a file uploads it at once; the file name becomes its title, which the lecturer can change.
  const addFile = (file: File) => {
    const form = new FormData();
    form.set('file', file);
    return go('file', async () => {
      await api.post('/sessions/{id}/materials', { path: { id: sessionId }, body: form });
      setAdding(false);
    });
  };

  const addLink = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const field = textFields(e.currentTarget);
    return go('link', async () => {
      await api.post('/sessions/{id}/materials', { path: { id: sessionId }, body: { title: field('title'), url: field('url') } });
      setAdding(false);
    });
  };

  const close = () => {
    setAdding(false);
    clearError();
  };

  const rename = async (m: MaterialRecord) => {
    const title = await prompt({ title: 'שינוי כותרת', label: 'כותרת', defaultValue: m.title, confirmLabel: 'שמירה' });
    if (title && title !== m.title) await go('rename', () => api.put('/materials/{id}', { path: { id: m.id }, body: { title } }));
  };

  const remove = async (m: MaterialRecord) => {
    if (await confirm({ title: 'למחוק את החומר?', body: m.title, confirmLabel: 'מחיקה', danger: true })) await go('remove', () => api.del('/materials/{id}', { path: { id: m.id } }));
  };

  return (
    <Section
      title="חומרים לשיעור"
      actions={
        <Button variant="secondary" size="sm" icon={Plus} onClick={() => setAdding(true)}>
          הוספת חומר
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        {materials.length === 0 ? (
          <p className="text-sm text-zinc-600">שקפים, קוד, תמונות או קישורים.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-zinc-100">
            {materials.map((m) => {
              const Icon = m.kind === 'link' ? Link : FileText;
              return (
                <li key={m.id} className="flex items-center justify-between gap-2 py-1">
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon aria-hidden className="size-4 shrink-0 text-zinc-500" />
                    <span className="min-w-0">
                      <span className="block truncate">{m.title}</span>
                      {OFFICE_FILE.test(m.filename) && <span className="block text-sm text-zinc-600">לא נכנס לחיפוש בחומר. PDF כן.</span>}
                    </span>
                  </span>
                  <Menu
                    icon={EllipsisVertical}
                    iconLabel={`עוד: ${m.title}`}
                    variant="ghost"
                    items={[
                      { label: 'שינוי כותרת', icon: Pencil, onSelect: () => rename(m) },
                      { label: 'מחיקה', icon: Trash2, danger: true, onSelect: () => remove(m) },
                    ]}
                  />
                </li>
              );
            })}
          </ul>
        )}
        {!adding && <ErrorText>{error}</ErrorText>}
      </div>

      <Dialog open={adding} onClose={close} title="הוספת חומר">
        <FilePicker label="העלאת קובץ או תמונה" icon={Upload} accept="*/*" onFile={addFile} busy={task === 'file'} disabled={busy} variant="primary" />

        <form onSubmit={addLink} className="flex flex-col gap-2 border-t border-zinc-100 pt-3">
          <input name="url" type="url" required dir="ltr" placeholder="https://…" aria-label="קישור" className={inputClass} />
          <div className="flex gap-2">
            <input name="title" maxLength={200} placeholder="כותרת (לא חובה)" aria-label="כותרת הקישור" className={`${inputClass} flex-1`} />
            <Button type="submit" variant="secondary" icon={Link} loading={task === 'link'} disabled={busy}>
              הוספת קישור
            </Button>
          </div>
        </form>
        <ErrorText>{error}</ErrorText>
      </Dialog>
    </Section>
  );
}
