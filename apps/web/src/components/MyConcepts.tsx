import { useEffect, useState } from 'react';
import { api, type Schemas } from '../lib/api';
import ConceptBar from './ConceptBar';
import { Button, Card } from './ui';

type Known = Schemas['OwnConcepts'][number] & { level: number };

const SHOWN = 4;
const words = (level: number) => (level < 0.4 ? 'כדאי לחזור' : level < 0.75 ? 'בדרך' : 'יושב טוב');

/** Student: their own concept map, what to revise first. Words and not a grade, and nothing until there is enough to say. */
export default function MyConcepts({ courseId }: { courseId: string }) {
  const [concepts, setConcepts] = useState<Known[]>([]);
  const [all, setAll] = useState(false);

  useEffect(() => {
    // Extra information on the page: when it cannot load, the page is complete without it.
    api.get('/courses/{id}/mastery/me', { path: { id: courseId } }).then(
      (list) => setConcepts(list.filter((c): c is Known => c.level !== null).sort((a, b) => a.level - b.level)),
      (e) => console.error('mastery', e),
    );
  }, [courseId]);

  if (concepts.length === 0) return null;
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-semibold">מה כבר יושב לי</h2>
      <ul className="flex flex-col gap-2">
        {(all ? concepts : concepts.slice(0, SHOWN)).map((c) => (
          <li key={c.id}>
            <ConceptBar {...c} note={words(c.level)} />
          </li>
        ))}
      </ul>
      {concepts.length > SHOWN && !all && (
        <Button variant="ghost" size="sm" className="self-start" onClick={() => setAll(true)}>
          כל {concepts.length} המושגים
        </Button>
      )}
      <p className="text-xs text-zinc-600">הערכה לפי התשובות שלך בסקרים, בתרגול ובשיעורי הבית, לא ציון. המרצה רואה את התמונה של הכיתה, ואת השם שלך רק כשנראה שצריך עזרה.</p>
    </Card>
  );
}
