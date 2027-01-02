import AppShell from '../components/AppShell';
import { Button, ErrorText, PageHeader, Section } from '../components/ui';
import { api } from '../lib/api';
import { Download } from '../lib/icons';
import { useAction } from '../lib/useAction';

const KEPT: [what: string, who: string][] = [
  ['נוכחות בשיעורים', 'אתם וצוות הקורס'],
  ['תשובות בסקרים ובתמונת הכיתה', 'אתם וצוות הקורס'],
  ['מטלות ומשוב', 'אתם וצוות הקורס'],
  ['שאלות בפורום', 'כל הקורס. בשאלה אנונימית השם לא מופיע לאף אחד'],
  ['״הלכתי לאיבוד״ ומשוב על השיעור', 'צוות הקורס, בלי שמות'],
  ['שאלות למורה הפרטי', 'צוות הקורס רואה נושאים, בלי שמות'],
  ['תרגול יומי', 'אתם. התשובות נכנסות להערכה של מה כבר יושב לכם'],
  ['תמונת כיתה', 'מי שהיה בשיעור. נמחקת יממה אחרי סופו'],
];

/** Everybody, at any time: what is stored, who sees it, and a copy of it (FR-EV-03, risk 6 of the privacy assessment). */
export default function MyDataPage() {
  const { run, busy, error } = useAction();
  return (
    <AppShell back="/">
      <PageHeader title="המידע שלי" meta="מה המערכת שומרת עליכם, ואיך מקבלים עותק." />
      <Section title="מה נשמר, ומי רואה">
        <dl className="divide-y divide-zinc-100">
          {KEPT.map(([what, who]) => (
            <div key={what} className="grid gap-x-4 py-2.5 sm:grid-cols-2">
              <dt className="font-medium">{what}</dt>
              <dd className="text-sm text-zinc-600">{who}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section title="כשנראה שצריך עזרה">
        <p className="text-sm text-zinc-700">
          צוות הקורס רואה את שמכם, עם הסיבה, כשכמה סימנים יחד מראים קושי: היעדרויות, תשובות שגויות או מטלות שלא הוגשו. זה סימן לבדוק ולא ציון, והמערכת לא מחליטה כלום לבד.
        </p>
      </Section>
      <Section title="בינה מלאכותית">
        <p className="text-sm text-zinc-700">מטלות, תמונות כיתה, שאלות מהפורום, משוב על השיעור ושאלות למורה הפרטי נשלחים לעיבוד ב-Gemini של Google, בלי השם שלכם. שם שכתבתם בתוך קובץ נשלח איתו.</p>
      </Section>
      <Section title="עותק ומחיקה">
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-zinc-700">אפשר להוריד את כל מה ששמור עליכם. כדי למחוק הכול, כולל החשבון, פונים למרצה.</p>
          <Button icon={Download} disabled={busy} onClick={() => void run(() => api.download('/me/data'))}>
            הורדת המידע שלי
          </Button>
          <ErrorText>{error}</ErrorText>
        </div>
      </Section>
    </AppShell>
  );
}
