import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api, shownStudentId, type Schemas } from '../lib/api';
import { Users } from '../lib/icons';
import ConceptBar from './ConceptBar';
import ConceptQuestions from './ConceptQuestions';
import { Button, Card, Dialog } from './ui';
import { Bidi } from './ui/Bidi';

type Insights = Schemas['ClassInsights'];
type Concept = Insights['concepts'][number];

const SHOWN = 5;
/** Below this, most of the class does not know the concept yet. */
const TEACH_AGAIN = 0.5;

export const needAttention = (n: number) => (n === 1 ? 'סטודנט אחד צריך תשומת לב' : `${n} סטודנטים צריכים תשומת לב`);

/** Lecturer: one line on how the class is doing. The students, the reasons and the concept map open in a dialog. */
export default function ClassInsights({ courseId }: { courseId: string }) {
  const [params, setParams] = useSearchParams();
  const [insights, setInsights] = useState<Insights | null>(null);
  // The line on the home page leads straight to the list.
  const open = params.has('attention');
  const show = (on: boolean) =>
    setParams(
      (p) => {
        if (on) p.set('attention', '1');
        else p.delete('attention');
        return p;
      },
      { replace: true },
    );

  useEffect(() => {
    api.get('/courses/{id}/insights', { path: { id: courseId } }).then(setInsights, (e) => console.error('insights', e));
  }, [courseId]);

  if (!insights) return null;
  const { flagged, proposed } = insights;
  const concepts = insights.concepts.filter((c): c is Concept & { level: number } => c.level !== null).sort((a, b) => a.level - b.level);
  const again = concepts.filter((c) => c.level < TEACH_AGAIN).slice(0, 2);
  if (flagged.length === 0 && concepts.length === 0 && proposed === 0) return null;

  return (
    <Card className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 font-semibold">
          <Users aria-hidden className="size-4 shrink-0 text-zinc-500" />
          {flagged.length > 0 ? needAttention(flagged.length) : 'אין כרגע סטודנטים שצריכים תשומת לב'}
        </h2>
        {again.length > 0 && (
          <p className="text-sm text-zinc-600">
            כדאי לחזור בכיתה על: <Bidi>{again.map((c) => c.name).join(', ')}</Bidi>
          </p>
        )}
        {proposed > 0 && (
          <Link to={`/course/${courseId}?tab=manage`} className="inline-flex min-h-11 items-center text-sm underline underline-offset-2 sm:min-h-0">
            {proposed === 1 ? 'מושג חדש אחד מחכה' : `${proposed} מושגים חדשים מחכים`} לאישור
          </Link>
        )}
      </div>
      {(flagged.length > 0 || concepts.length > 0) && (
        <Button variant="secondary" onClick={() => show(true)}>
          פירוט
        </Button>
      )}
      <Dialog open={open} onClose={() => show(false)} title="איך הכיתה">
        {flagged.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className="font-semibold">צריכים תשומת לב</h3>
            <ul className="divide-y divide-zinc-100">
              {flagged.map((s) => (
                <li key={s.studentNumber} className="py-2">
                  <p className="font-medium">
                    {s.name}
                    {shownStudentId(s.studentNumber) && <span className="text-sm font-normal text-zinc-600 tabular-nums"> · {s.studentNumber}</span>}
                  </p>
                  <ul className="text-sm text-zinc-600">
                    {s.reasons.map((r) => (
                      <li key={r.text}>
                        <Bidi>{r.text}</Bidi>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
            <p className="text-xs text-zinc-600">סימן לבדוק, לא מסקנה. הסטודנטים לא רואים שהם ברשימה.</p>
          </section>
        )}
        {concepts.length > 0 && <ConceptsOfClass concepts={concepts} />}
      </Dialog>
    </Card>
  );
}

function ConceptsOfClass({ concepts }: { concepts: (Concept & { level: number })[] }) {
  const [all, setAll] = useState(false);
  const [asking, setAsking] = useState<Concept | null>(null);
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-semibold">כמה המושגים יושבים, מהחלש לחזק</h3>
      <ul className="flex flex-col gap-2">
        {(all ? concepts : concepts.slice(0, SHOWN)).map((c) => (
          <li key={c.id}>
            <ConceptBar {...c} note={<span className="tabular-nums">{c.weak > 0 ? `${c.weak} מתוך ${c.students} מתקשים` : `${Math.round(c.level * 100)}%`}</span>}>
              <Button variant="secondary" size="sm" className="mb-2" onClick={() => setAsking(c)}>
                שאלות לתרגול היומי
              </Button>
            </ConceptBar>
          </li>
        ))}
      </ul>
      {concepts.length > SHOWN && !all && (
        <Button variant="ghost" size="sm" className="self-start" onClick={() => setAll(true)}>
          כל {concepts.length} המושגים
        </Button>
      )}
      <ConceptQuestions concept={asking} onClose={() => setAsking(null)} />
    </section>
  );
}
