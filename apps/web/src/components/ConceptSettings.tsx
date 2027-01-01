import { useCallback, useEffect, useState } from 'react';
import { api, type Schemas } from '../lib/api';
import { EllipsisVertical } from '../lib/icons';
import { useAction } from '../lib/useAction';
import ConceptQuestions from './ConceptQuestions';
import { Badge, Button, Dialog, ErrorText, Menu, Section, Skeleton, useConfirm, usePrompt } from './ui';
import { Bidi } from './ui/Bidi';

type List = Schemas['ConceptList'];
type Concept = List['concepts'][number];
type Item = List['items'][number];

const KIND = { poll: 'סקר', practice: 'שאלת תרגול', homework: 'שיעורי בית' };

/** Lecturer: the course's concepts, proposed by the AI from the published summaries, and which questions exercise each one. */
export default function ConceptSettings({ courseId }: { courseId: string }) {
  const [list, setList] = useState<List | null>(null);
  const [open, setOpen] = useState<'concepts' | 'questions' | null>(null);
  const [asking, setAsking] = useState<Concept | null>(null);
  const { run, busy, error } = useAction();
  const confirm = useConfirm();
  const prompt = usePrompt();
  const path = { id: courseId };

  const load = useCallback(() => run(() => api.get('/courses/{id}/concepts', { path: { id: courseId } }).then(setList)), [courseId, run]);
  useEffect(() => void load(), [load]);
  const save = async (action: () => Promise<unknown>) => setList((await action(), await api.get('/courses/{id}/concepts', { path })));
  const change = (action: () => Promise<unknown>) => run(() => save(action));

  const rename = async (c: Concept) => {
    const name = await prompt({ title: 'שינוי שם', label: 'שם המושג', defaultValue: c.name, confirmLabel: 'שמירה' });
    if (name && name !== c.name) await change(() => api.put('/concepts/{id}', { path: { id: c.id }, body: { name } }));
  };
  const remove = async (c: Concept) => {
    if (await confirm({ title: `להסיר את "${c.name}"?`, body: 'המושג ייעלם מהמפה ולא יוצע שוב.', confirmLabel: 'הסרה', danger: true })) await change(() => api.del('/concepts/{id}', { path: { id: c.id } }));
  };

  const concepts = list?.concepts ?? [];
  const waiting = concepts.filter((c) => c.status === 'proposed');
  const accepted = concepts.filter((c) => c.status === 'accepted');
  const row = (c: Concept) => (
    <li key={c.id} className="flex items-start justify-between gap-2 py-2">
      <div className="min-w-0">
        <p className="font-medium">
          <Bidi>{c.name}</Bidi>
        </p>
        <p className="text-sm text-zinc-600">
          <Bidi>{c.explanation}</Bidi>
        </p>
      </div>
      <Menu
        icon={EllipsisVertical}
        iconLabel={`עוד: ${c.name}`}
        variant="ghost"
        items={[
          { label: 'אישור', hidden: c.status === 'accepted', onSelect: () => void change(() => api.post('/courses/{id}/concepts/accept', { path, body: { ids: [c.id] } })) },
          { label: 'שאלות לתרגול היומי', hidden: c.status !== 'accepted', onSelect: () => setAsking(c) },
          { label: 'שינוי שם', onSelect: () => void rename(c) },
          { label: 'הסרה', danger: true, onSelect: () => void remove(c) },
        ]}
      />
    </li>
  );

  return (
    <Section
      title="מושגי הקורס"
      actions={
        concepts.length > 0 && (
          <>
            {accepted.length > 0 && !!list?.items.length && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setOpen('questions');
                  // The AI matches questions in the background, so the list may have grown since the page loaded.
                  void load();
                }}
              >
                שיוך שאלות
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => setOpen('concepts')}>
              רשימת המושגים
            </Button>
          </>
        )
      }
    >
      {!list ? (
        error ? <ErrorText onRetry={load}>{error}</ErrorText> : <Skeleton lines={1} />
      ) : concepts.length === 0 ? (
        <p className="text-sm text-zinc-600">המושגים יוצעו כאן אחרי שתפרסמו סיכום של שיעור.</p>
      ) : (
        <p className="flex flex-wrap items-center gap-2 text-zinc-700">
          {accepted.length === 0 ? 'עוד אין מושגים' : accepted.length === 1 ? 'מושג אחד' : `${accepted.length} מושגים`} במפה
          {waiting.length > 0 && <Badge tone="warn">{waiting.length} מחכים לאישור</Badge>}
        </p>
      )}

      <Dialog open={open === 'concepts'} onClose={() => setOpen(null)} title="מושגי הקורס">
        <ErrorText>{error}</ErrorText>
        {waiting.length > 0 && (
          <section className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold">הצעות מסיכומי השיעורים</h3>
              <Button size="sm" loading={busy} onClick={() => void change(() => api.post('/courses/{id}/concepts/accept', { path, body: {} }))}>
                אישור הכול
              </Button>
            </div>
            <ul className="divide-y divide-zinc-100">{waiting.map(row)}</ul>
          </section>
        )}
        {accepted.length > 0 && (
          <section className="flex flex-col gap-1">
            {waiting.length > 0 && <h3 className="font-semibold">במפה</h3>}
            <ul className="divide-y divide-zinc-100">{accepted.map(row)}</ul>
          </section>
        )}
        <ConceptQuestions concept={asking} onClose={() => setAsking(null)} />
      </Dialog>

      <Dialog open={open === 'questions'} onClose={() => setOpen(null)} title="שיוך שאלות למושגים">
        <ErrorText>{error}</ErrorText>
        <ul className="divide-y divide-zinc-100">
          {list?.items.map((item) => (
            <QuestionRow key={item.key} item={item} concepts={accepted} onSave={(conceptIds) => save(() => api.put('/courses/{id}/concept-tags', { path, body: { item: item.key, conceptIds } }))} />
          ))}
        </ul>
      </Dialog>
    </Section>
  );
}

/** One question with its concepts; "שינוי" turns them into checkboxes. */
function QuestionRow({ item, concepts, onSave }: { item: Item; concepts: Concept[]; onSave: (conceptIds: string[]) => Promise<void> }) {
  const { run, busy, error, setError } = useAction();
  const [chosen, setChosen] = useState<string[] | null>(null);
  const names = concepts.filter((c) => item.conceptIds.includes(c.id)).map((c) => c.name);
  return (
    <li className="flex flex-col gap-2 py-3">
      <p className="text-xs text-zinc-600">
        {KIND[item.kind]} · {item.where}
      </p>
      <p className="line-clamp-3">
        <Bidi>{item.text}</Bidi>
      </p>
      {chosen ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="sr-only">המושגים של השאלה</legend>
          {concepts.map((c) => (
            <label key={c.id} className="flex min-h-11 items-center gap-2 sm:min-h-8">
              <input type="checkbox" className="size-4 accent-zinc-950" checked={chosen.includes(c.id)} onChange={(e) => setChosen(e.target.checked ? [...chosen, c.id] : chosen.filter((id) => id !== c.id))} />
              <Bidi>{c.name}</Bidi>
            </label>
          ))}
          <ErrorText>{error}</ErrorText>
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setChosen(null);
                setError('');
              }}
            >
              ביטול
            </Button>
            <Button variant="secondary" size="sm" loading={busy} onClick={() => void run(async () => (await onSave(chosen), setChosen(null)))}>
              שמירה
            </Button>
          </div>
        </fieldset>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm text-zinc-600">{names.length ? <Bidi>{names.join(' · ')}</Bidi> : item.source ? 'בלי מושג' : 'עוד לא שויכה'}</span>
          <Button variant="ghost" size="sm" aria-label={`שינוי המושגים: ${item.text.slice(0, 60)}`} onClick={() => setChosen(item.conceptIds)}>
            שינוי
          </Button>
        </div>
      )}
    </li>
  );
}
