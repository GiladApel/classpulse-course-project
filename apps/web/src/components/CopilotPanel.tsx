import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { api, type Schemas } from '../lib/api';
import { openFile } from '../lib/files';
import { textFields } from '../lib/form';
import { FileText, Play, Send, X } from '../lib/icons';
import { pb } from '../lib/pb';
import { errorMessage, useAction } from '../lib/useAction';
import { Button, ErrorText, IconButton, inputClass, Spinner } from './ui';
import { Bidi } from './ui/Bidi';

type Answer = Schemas['CopilotAnswer'];
type Source = Answer['sources'][number];
interface Turn {
  question: string;
  answer?: Answer;
  error?: string;
}

/** A conversation about the course's material in a side panel (the whole screen on a phone). It is kept only while the page is open. */
export default function CopilotPanel({ courseId, lecturer, open, onClose }: { courseId: string; lecturer: boolean; open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [turns, setTurns] = useState<Turn[]>([]);
  const waiting = turns.some((t) => !t.answer && !t.error);

  useEffect(() => {
    const d = ref.current;
    if (open && !d?.open) d?.showModal();
    if (!open && d?.open) d.close();
  }, [open]);
  useEffect(() => {
    if (turns.length > 0) end.current?.scrollIntoView({ block: 'end' });
  }, [turns]);

  const ask = async (question: string) => {
    const i = turns.length;
    const earlier = turns.slice(-3).map((t) => t.question);
    setTurns([...turns, { question }]);
    const settle = (result: Partial<Turn>) => setTurns((list) => list.map((t, j) => (j === i ? { ...t, ...result } : t)));
    await api.post('/courses/{id}/copilot', { path: { id: courseId }, body: { question, earlier } }).then(
      (answer) => settle({ answer }),
      (e) => settle({ error: errorMessage(e) }),
    );
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const question = textFields(e.currentTarget)('question').trim();
    if (!question || waiting) return;
    e.currentTarget.reset();
    void ask(question);
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby={titleId}
      className="fixed inset-y-0 start-auto end-0 m-0 h-dvh max-h-none w-full max-w-none bg-white p-0 text-zinc-950 shadow-xl sm:w-[26rem]"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-zinc-200 px-5 py-2">
          <h2 id={titleId} className="text-lg font-semibold">
            שאלו את החומר
          </h2>
          <IconButton icon={X} label="סגירה" onClick={onClose} className="-me-2" />
        </header>

        <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-5">
          {turns.length === 0 && (
            <>
              <p className="text-zinc-600">שאלו כל דבר על החומר של הקורס. התשובות מגיעות רק ממה שהמרצה פרסם, עם קישור למקור.</p>
              {lecturer && <WeeklyTopics courseId={courseId} />}
            </>
          )}
          {turns.map((t, i) => (
            <div key={i} className="flex flex-col gap-3">
              <p className="max-w-[85%] self-start rounded-2xl rounded-ss-md bg-zinc-100 px-4 py-2 break-words whitespace-pre-wrap">
                <Bidi>{t.question}</Bidi>
              </p>
              <div aria-live="polite">
                {t.answer ? <Reply answer={t.answer} courseId={courseId} lecturer={lecturer} onLeave={onClose} /> : t.error ? <ErrorText>{t.error}</ErrorText> : <Spinner label="מחפש בחומר…" />}
              </div>
            </div>
          ))}
          <div ref={end} />
        </div>

        <form onSubmit={submit} className="flex items-center gap-2 border-t border-zinc-200 p-3">
          <input name="question" maxLength={500} autoComplete="off" placeholder="מה לא ברור?" aria-label="השאלה שלך" className={`${inputClass} flex-1`} />
          <Button type="submit" icon={Send} disabled={waiting} aria-label="שליחה" />
        </form>
      </div>
    </dialog>
  );
}

function Reply({ answer, courseId, lecturer, onLeave }: { answer: Answer; courseId: string; lecturer: boolean; onLeave: () => void }) {
  if (answer.outcome === 'uncovered')
    return (
      <p>
        לא מצאתי את זה בחומר שפורסם בקורס.{' '}
        <Link to={`/course/${courseId}?tab=forum`} onClick={onLeave} className="underline underline-offset-2">
          לשאול בפורום
        </Link>
      </p>
    );
  return (
    <div className="flex flex-col gap-2">
      <p className="break-words whitespace-pre-wrap">
        <Bidi>{answer.text}</Bidi>
      </p>
      {answer.sources.length > 0 && (
        <ul aria-label="מקורות" className="flex flex-wrap gap-2">
          {answer.sources.map((s, i) => (
            <li key={i}>
              <SourceLink source={s} lecturer={lecturer} onLeave={onLeave} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const sourceClass = 'inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-zinc-200 px-3 text-start text-sm hover:bg-zinc-50 sm:min-h-9';
const minute = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

/** A page of a file opens in a new tab at that page; anything else opens the lesson's tab that shows it. */
function SourceLink({ source: s, lecturer, onLeave }: { source: Source; lecturer: boolean; onLeave: () => void }) {
  const { run, error } = useAction();
  if (s.materialId)
    return (
      <>
        <button onClick={() => run(() => openFile(() => pb.collection('materials').getOne(s.materialId!), s.page))} className={sourceClass}>
          <FileText aria-hidden className="size-4 shrink-0 text-zinc-500" />
          {s.fileTitle} · עמוד {s.page}
        </button>
        <ErrorText>{error}</ErrorText>
      </>
    );
  const tab = s.kind !== 'poll' ? 'materials' : lecturer ? 'forum' : 'lesson';
  return (
    <Link to={`/lesson/${s.sessionId}?tab=${tab}`} onClick={onLeave} className={sourceClass}>
      <Play aria-hidden className="size-4 shrink-0 text-zinc-500" />
      {s.lessonTitle}
      {s.startSec !== undefined && <span className="tabular-nums"> · {minute(s.startSec)}</span>}
    </Link>
  );
}

/** For the lecturer: what the course asked this week, without names. */
function WeeklyTopics({ courseId }: { courseId: string }) {
  const [week, setWeek] = useState<Schemas['WeeklyTopics'] | null>(null);
  const { run, error } = useAction();
  useEffect(() => {
    void run(() => api.get('/courses/{id}/copilot/topics', { path: { id: courseId } }).then(setWeek));
  }, [courseId, run]);

  if (error) return <ErrorText>{error}</ErrorText>;
  if (!week) return <Spinner label="אוסף את השאלות…" />;
  return (
    <section className="flex flex-col gap-3 border-t border-zinc-200 pt-4">
      <h3 className="font-semibold">מה הסטודנטים שאלו השבוע</h3>
      {week.topics.length === 0 ? (
        <p className="text-sm text-zinc-600">{week.questions === 0 ? 'עוד לא נשאלו שאלות.' : 'עוד מעט מדי סטודנטים שאלו כדי להציג נושאים בלי לחשוף מי שאל.'}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {week.topics.map((t) => (
            <li key={t.title}>
              <p className="flex items-baseline justify-between gap-3 font-medium">
                {t.title}
                <span className="shrink-0 text-sm font-normal text-zinc-600">{t.questions === 1 ? 'שאלה אחת' : `${t.questions} שאלות`}</span>
              </p>
              {t.summary && <p className="text-sm text-zinc-600">{t.summary}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
