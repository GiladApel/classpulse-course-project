import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api, ApiError, type Schemas } from '../lib/api';
import { CircleCheck, CircleX } from '../lib/icons';
import { canRemind, remindersOn, turnOffReminders, turnOnReminders } from '../lib/reminders';
import { useAction } from '../lib/useAction';
import { Button, Card, Dialog, ErrorText } from './ui';
import { Bidi } from './ui/Bidi';

type Daily = Schemas['DailyPractice'];
type Question = Daily['questions'][number];
type Result = Schemas['PracticeResult'];

/** The question cannot be answered any more; the student goes on to the next one, or to the end. */
const MOVED_ON = ['QUESTION_GONE', 'NOT_DUE', 'PRACTICE_DONE'];

const DAY_MS = 24 * 3600_000;

/** "מחר", or "ביום שלישי" within the week, or a date. `day` is YYYY-MM-DD. */
export function whenNext(day: string, now = new Date()): string {
  const date = new Date(`${day}T12:00:00`);
  const days = Math.round((date.getTime() - new Date(now).setHours(12, 0, 0, 0)) / DAY_MS);
  if (days <= 1) return 'מחר';
  if (days < 7) return `ב${date.toLocaleDateString('he-IL', { weekday: 'long' })}`;
  return `ב-${date.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })}`;
}

/** Student: one line with today's practice. The questions open in a dialog, one at a time. */
export default function DailyPractice({ courseId, onDone }: { courseId: string; onDone: () => void }) {
  const [daily, setDaily] = useState<Daily | null>(null);
  const [params, setParams] = useSearchParams();
  // The reminder opens the questions at once.
  const [open, setOpen] = useState(params.has('practice'));

  const load = useCallback(() => {
    // Extra on the page: when it cannot load, the page is complete without it.
    api.get('/courses/{id}/daily', { path: { id: courseId } }).then(setDaily, (e) => console.error('daily', e));
  }, [courseId]);
  useEffect(load, [load]);
  // Stops the reminders of a student who used this browser before and did not sign out.
  useEffect(() => void remindersOn().catch((e) => console.error('reminders', e)), []);

  const close = () => {
    setOpen(false);
    setParams(
      (p) => {
        p.delete('practice');
        return p;
      },
      { replace: true },
    );
    load();
    onDone();
  };

  if (!daily) return null;
  const { questions, done, nextDay } = daily;
  if (questions.length === 0 && done === 0 && !nextDay) return null;
  const left = questions.length === 1 ? 'שאלה קצרה אחת' : `${questions.length} שאלות קצרות`;
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="font-semibold">התרגול של היום</h2>
        <p className="text-sm text-zinc-600">{questions.length > 0 ? left : `${done > 0 ? 'סיימת להיום.' : 'אין שאלות להיום.'}${nextDay ? ` השאלות הבאות ${whenNext(nextDay)}.` : ''}`}</p>
      </div>
      {questions.length > 0 && <Button onClick={() => setOpen(true)}>{done > 0 ? 'המשך' : 'התחלה'}</Button>}
      <Dialog open={open && (questions.length > 0 || done > 0)} onClose={close} title="התרגול של היום">
        <Questions courseId={courseId} questions={questions} onClose={close} />
      </Dialog>
    </Card>
  );
}

function Questions({ courseId, questions, onClose }: { courseId: string; questions: Question[]; onClose: () => void }) {
  const [at, setAt] = useState(0);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const question = questions[at];
  if (!question) return <Finished {...score} onClose={onClose} />;
  return (
    <>
      <p className="text-sm text-zinc-600 tabular-nums">
        שאלה {at + 1} מתוך {questions.length}
      </p>
      <OneQuestion
        key={question.key}
        courseId={courseId}
        question={question}
        last={at === questions.length - 1}
        onNext={(correct) => {
          setScore({ right: score.right + (correct ? 1 : 0), total: score.total + 1 });
          setAt(at + 1);
        }}
        onSkip={(toEnd) => setAt(toEnd ? questions.length : at + 1)}
      />
    </>
  );
}

interface OneQuestionProps {
  courseId: string;
  question: Question;
  last: boolean;
  onNext: (correct: boolean) => void;
  onSkip: (toEnd: boolean) => void;
}

function OneQuestion({ courseId, question, last, onNext, onSkip }: OneQuestionProps) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [moved, setMoved] = useState<ApiError | null>(null);
  const { run, busy, error } = useAction();
  const next = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLParagraphElement>(null);
  // The button that had the focus is gone, so a screen reader starts from the new question.
  useEffect(() => heading.current?.focus(), []);
  useEffect(() => next.current?.focus(), [result, moved]);

  const answer = (optionIndex: number) => {
    setChosen(optionIndex);
    return run(async () => {
      try {
        const marked = await api.post('/courses/{id}/daily', { path: { id: courseId }, body: { key: question.key, optionIndex } });
        setChosen(marked.chosenIndex);
        setResult(marked);
      } catch (e) {
        if (!(e instanceof ApiError && MOVED_ON.includes(e.code))) throw e;
        setMoved(e);
      }
    });
  };

  return (
    <>
      <p ref={heading} tabIndex={-1} className="text-lg font-medium outline-none">
        <Bidi>{question.question}</Bidi>
      </p>
      <ul className="flex flex-col gap-2">
        {question.options.map((option, i) => {
          const correct = result?.correctIndex === i;
          const wrong = !!result && !correct && chosen === i;
          const look = correct ? 'border-ok bg-ok-soft' : wrong ? 'border-bad-line bg-bad-soft' : result ? 'border-zinc-200 text-zinc-600' : 'border-zinc-300 hover:bg-zinc-50';
          return (
            <li key={i}>
              <button onClick={() => void answer(i)} disabled={busy || !!result || !!moved} className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-4 py-2 text-start ${look}`}>
                {/* One flex item: Bidi may return several pieces. */}
                <span>
                  <Bidi>{option}</Bidi>
                </span>
                {correct && <CircleCheck aria-label="התשובה הנכונה" className="size-5 shrink-0 text-ok" />}
                {wrong && <CircleX aria-label="לא נכון" className="size-5 shrink-0 text-bad" />}
              </button>
            </li>
          );
        })}
      </ul>
      <ErrorText>{error}</ErrorText>
      <div aria-live="polite">
        {result && (
          <p className="text-zinc-700">
            <strong>{result.correct ? 'נכון.' : 'לא הפעם, והשאלה עוד תחזור.'}</strong> <Bidi>{result.explanation}</Bidi>
          </p>
        )}
        {moved && <p className="text-zinc-700">{moved.message}</p>}
      </div>
      {moved && (
        <Button ref={next} className="self-end" onClick={() => onSkip(moved.code === 'PRACTICE_DONE')}>
          {last || moved.code === 'PRACTICE_DONE' ? 'סיום' : 'השאלה הבאה'}
        </Button>
      )}
      {result && (
        <Button ref={next} className="self-end" onClick={() => onNext(result.correct)}>
          {last ? 'סיום' : 'השאלה הבאה'}
        </Button>
      )}
    </>
  );
}

function Finished({ total, right, onClose }: { total: number; right: number; onClose: () => void }) {
  return (
    <>
      <p className="text-lg font-medium">סיימת להיום.</p>
      {total > 0 && (
        <p className="text-zinc-700 tabular-nums">
          {right} מתוך {total} נכונות.
        </p>
      )}
      <ReminderSwitch />
      <Button className="self-end" onClick={onClose}>
        סגירה
      </Button>
    </>
  );
}

/** Offered after the questions, when the student knows what it is about. Hidden where the server or the browser cannot do it. */
function ReminderSwitch() {
  const [state, setState] = useState<{ key: string; on: boolean } | null>(null);
  const { run, busy, error, setError } = useAction();

  useEffect(() => {
    if (!canRemind()) return;
    Promise.all([api.get('/config'), remindersOn()]).then(([{ pushKey }, on]) => pushKey && setState({ key: pushKey, on }), (e) => console.error('reminders', e));
  }, []);

  if (!state) return null;
  const toggle = (on: boolean) =>
    run(async () => {
      if (!on) await turnOffReminders();
      else if (!(await turnOnReminders(state.key))) return setError('ההתראות חסומות. אפשר לאשר אותן בהגדרות הדפדפן.');
      setState({ ...state, on });
    });
  return (
    <>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" className="size-4 accent-zinc-950" checked={state.on} disabled={busy} onChange={(e) => void toggle(e.target.checked)} />
        תזכורת לפני השיעור, רק כשמחכות שאלות
      </label>
      <ErrorText>{error}</ErrorText>
    </>
  );
}
