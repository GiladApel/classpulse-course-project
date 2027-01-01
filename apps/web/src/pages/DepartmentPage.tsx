import { useEffect, useState } from 'react';
import AppShell from '../components/AppShell';
import { type Column, DataTable, EmptyState, ErrorText, PageHeader, Section } from '../components/ui';
import { api, ApiError, type Schemas } from '../lib/api';
import { BookOpen } from '../lib/icons';
import { errorMessage } from '../lib/useAction';

type Report = Schemas['DepartmentReport'];
type Course = Report['courses'][number];

const percent = (pick: (n: NonNullable<Course['numbers']>) => number | null) => (c: Course) => {
  const value = c.numbers && pick(c.numbers);
  return <span className="tabular-nums">{value === null ? '—' : `${value}%`}</span>;
};

const COLUMNS: Column<Course>[] = [
  {
    header: 'קורס',
    cell: (c) => (
      <>
        <span className="font-medium">{c.name}</span>
        <span className="block text-zinc-600">{c.lecturer}</span>
      </>
    ),
  },
  { header: 'סטודנטים', wide: true, cell: (c) => (c.numbers ? <span className="tabular-nums">{c.numbers.students}</span> : 'פחות מ-5') },
  { header: 'נוכחות', cell: percent((n) => n.attendance) },
  { header: 'ענו לסקרים', cell: percent((n) => n.participation) },
  { header: 'הגישו', cell: percent((n) => n.homework) },
];

/** Head of a department: its courses in numbers. There are no students on this page, and nothing in it opens a course. */
export default function DepartmentPage() {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get('/department').then(setReport, (e) => setError(e instanceof ApiError && e.status === 403 ? 'הדף הזה לראשי מחלקות בלבד.' : errorMessage(e)));
  }, []);

  return (
    <AppShell back="/" wide>
      <PageHeader title={report?.department ?? 'המחלקה שלי'} meta="ממוצעים של כל קורס, בלי שמות סטודנטים. אין מספרים לכיתה של פחות מ-5." />
      {error ? (
        <ErrorText>{error}</ErrorText>
      ) : (
        <Section title="הקורסים במחלקה">
          <DataTable
            caption="הקורסים במחלקה"
            columns={COLUMNS}
            rows={report?.courses ?? []}
            rowKey={(c) => c.id}
            loading={!report}
            empty={
              <EmptyState icon={BookOpen} title="עוד אין קורסים במחלקה">
                קורס מופיע כאן אחרי שהמרצה בוחר/ת את המחלקה בפרטי הקורס.
              </EmptyState>
            }
          />
        </Section>
      )}
    </AppShell>
  );
}
