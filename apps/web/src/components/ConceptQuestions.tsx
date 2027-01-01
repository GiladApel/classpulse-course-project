import { useCallback, useEffect, useState } from 'react';
import { api, type Schemas } from '../lib/api';
import { Check, Sparkles, Trash2 } from '../lib/icons';
import { useAction } from '../lib/useAction';
import { Button, Dialog, ErrorText, IconButton, Skeleton, useConfirm } from './ui';
import { Bidi } from './ui/Bidi';

type Question = Schemas['QuizQuestion'];
type Draft = Schemas['QuizDrafts']['drafts'][number];

/** Lecturer: the practice questions of one concept. The AI drafts them from the course's material, and the lecturer publishes. */
export default function ConceptQuestions({ concept, onClose }: { concept: { id: string; name: string } | null; onClose: () => void }) {
  return (
    <Dialog open={!!concept} onClose={onClose} title={concept ? `שאלות לתרגול היומי: ${concept.name}` : ''}>
      {concept && <Questions key={concept.id} path={{ id: concept.id }} />}
    </Dialog>
  );
}

function Questions({ path: { id } }: { path: { id: string } }) {
  const [published, setPublished] = useState<Question[] | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  /** By the draft's text, so it stays ticked while others leave the list. */
  const [picked, setPicked] = useState<string[]>([]);
  const list = useAction();
  const drafting = useAction();
  const publishing = useAction();
  const confirm = useConfirm();
  const { run } = list;

  const load = useCallback(() => run(() => api.get('/concepts/{id}/quiz', { path: { id } }).then(setPublished)), [id, run]);
  useEffect(() => void load(), [load]);

  const draft = () =>
    drafting.run(async () => {
      const result = (await api.post('/concepts/{id}/quiz/drafts', { path: { id } })).drafts;
      setDrafts(result);
      setPicked([]);
    });
  const publish = () =>
    publishing.run(async () => {
      for (const draft of drafts.filter((d) => picked.includes(d.question))) {
        await api.post('/concepts/{id}/quiz', { path: { id }, body: draft });
        // After a failure only what was not published is left.
        setDrafts((list) => list.filter((d) => d !== draft));
        setPicked((list) => list.filter((q) => q !== draft.question));
      }
      setDrafts([]);
      await load();
    });
  const remove = async (q: Question) => {
    if (await confirm({ title: 'למחוק את השאלה?', body: <Bidi>{q.question}</Bidi>, confirmLabel: 'מחיקה', danger: true })) await run(() => api.del('/quiz/{id}', { path: { id: q.id } }).then(load));
  };

  if (!published) return list.error ? <ErrorText onRetry={load}>{list.error}</ErrorText> : <Skeleton lines={2} />;
  return (
    <>
      <ErrorText>{list.error}</ErrorText>
      {published.length === 0 && drafts.length === 0 && <p className="text-zinc-600">עוד אין שאלות למושג הזה. ה-AI יציע שאלות מהחומר שפורסם בקורס, ורק מה שתפרסמו יגיע לסטודנטים.</p>}
      {published.length > 0 && (
        <ul className="divide-y divide-zinc-100">
          {published.map((q) => (
            <li key={q.id} className="flex items-start justify-between gap-2 py-2">
              <Shown question={q} />
              <IconButton icon={Trash2} label={`מחיקת השאלה: ${q.question.slice(0, 60)}`} onClick={() => void remove(q)} className="text-bad" />
            </li>
          ))}
        </ul>
      )}
      {drafts.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="font-semibold">הצעות: סמנו מה לפרסם</h3>
          <ul className="divide-y divide-zinc-100">
            {drafts.map((d) => (
              <li key={d.question}>
                <label className="flex items-start gap-3 py-2">
                  <input type="checkbox" className="mt-1 size-4 shrink-0 accent-zinc-950" checked={picked.includes(d.question)} onChange={(e) => setPicked(e.target.checked ? [...picked, d.question] : picked.filter((q) => q !== d.question))} />
                  <Shown question={d} all />
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ErrorText>{drafting.error || publishing.error}</ErrorText>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" icon={Sparkles} loading={drafting.busy} disabled={publishing.busy} onClick={() => void draft()}>
          {drafts.length > 0 ? 'הצעות אחרות' : 'הצעות מה-AI'}
        </Button>
        {drafts.length > 0 && (
          <Button loading={publishing.busy} disabled={picked.length === 0 || drafting.busy} onClick={() => void publish()}>
            {picked.length > 1 ? `פרסום ${picked.length} שאלות` : 'פרסום'}
          </Button>
        )}
      </div>
    </>
  );
}

/** A question with its right answer; a draft shows every option and the explanation, because the lecturer checks them. */
function Shown({ question: q, all = false }: { question: Draft; all?: boolean }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="font-medium">
        <Bidi>{q.question}</Bidi>
      </p>
      <ul className="text-sm text-zinc-600">
        {q.options.map(
          (o, i) =>
            (all || i === q.correctIndex) && (
              <li key={i} className={`flex items-start gap-1.5 ${i === q.correctIndex ? 'text-zinc-950' : 'ps-5.5'}`}>
                {i === q.correctIndex && <Check aria-label="התשובה הנכונה" className="mt-0.5 size-4 shrink-0 text-ok" />}
                <span>
                  <Bidi>{o}</Bidi>
                </span>
              </li>
            ),
        )}
      </ul>
      {all && (
        <p className="mt-1 text-sm text-zinc-600">
          <Bidi>{q.explanation}</Bidi>
        </p>
      )}
    </div>
  );
}
