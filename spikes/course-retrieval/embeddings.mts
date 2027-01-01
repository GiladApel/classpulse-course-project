/**
 * Field test T12: which Gemini embedding call gives one vector per passage, and does it find the right passage in Hebrew?
 *
 *   npx tsx spikes/course-retrieval/embeddings.mts <transcript.vtt>
 *
 * Needs GEMINI_API_KEY in the repo's .env. Prints a table; nothing is written.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GoogleGenAI } from '@google/genai';

process.loadEnvFile(join(import.meta.dirname, '../../.env'));
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
const vtt = readFileSync(process.argv[2], 'utf8').replace(/\r\n/g, '\n');
const passages = [...vtt.matchAll(/(\d\d:\d\d:\d\d)\.\d+ --> .*\n([\s\S]*?)(?=\n\n|$)/g)].map((m) => ({ at: m[1], text: m[2].trim() }));

/** Questions in other words than the lecture's, with the passage that answers each. */
const QUESTIONS: [string, string][] = [
  ['למה לא תמיד כדאי לקחת את המטבע הכי גדול?', '00:03:30'],
  ['מתי מותר לחתוך מוצר ולקחת רק חלק ממנו?', '00:04:30'],
  ['מה הסיבוכיות של activity selection', '00:09:40'],
  ['איך מוכיחים שהבחירה של הפעילויות נכונה?', '00:10:40'],
  ['מה עושים כשלכל הרצאה יש חשיבות שונה', '00:11:50'],
  ['דוגמה שהחמדן נכשל ב-knapsack 0/1', '00:06:40'],
  ['איזה תנאים צריך כדי שגרידי יעבוד', '00:01:30'],
  ['לפי מה ממיינים כשבוחרים שיעורים לאולם אחד', '00:08:40'],
];

const unit = (v: number[]) => {
  const n = Math.hypot(...v);
  return v.map((x) => x / n);
};
const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);

for (const model of ['gemini-embedding-001', 'gemini-embedding-2']) {
  const config = (taskType: string) => ({ taskType, outputDimensionality: 768 });
  let t = Date.now();
  const together = await ai.models.embedContent({ model, contents: passages.map((p) => p.text), config: config('RETRIEVAL_DOCUMENT') });
  console.log(`\n${model}: ${passages.length} passages in one call → ${together.embeddings?.length} vector(s), ${Date.now() - t} ms`);
  t = Date.now();
  const docs: number[][] = [];
  if (together.embeddings?.length === passages.length) docs.push(...together.embeddings.map((e) => unit(e.values!)));
  else for (const p of passages) docs.push(unit((await ai.models.embedContent({ model, contents: p.text, config: config('RETRIEVAL_DOCUMENT') })).embeddings![0].values!));
  console.log(`  one call per passage was ${docs.length && together.embeddings?.length !== passages.length ? `needed: ${Date.now() - t} ms` : 'not needed'}`);
  let first = 0;
  for (const [q, at] of QUESTIONS) {
    t = Date.now();
    const v = unit((await ai.models.embedContent({ model, contents: q, config: config('RETRIEVAL_QUERY') })).embeddings![0].values!);
    const ms = Date.now() - t;
    const ranked = passages.map((p, i) => ({ at: p.at, s: dot(v, docs[i]) })).sort((a, b) => b.s - a.s);
    const rank = ranked.findIndex((r) => r.at === at) + 1;
    if (rank === 1) first++;
    console.log(`  rank ${rank}  best ${ranked[0].s.toFixed(3)}  median ${ranked[ranked.length >> 1].s.toFixed(3)}  ${ms} ms  ${q}`);
  }
  console.log(`  right passage first: ${first}/${QUESTIONS.length}`);
  for (const q of ['מתי המבחן?', 'איך עושים פיצה?', 'מה זה אלגוריתם דייקסטרה']) {
    const v = unit((await ai.models.embedContent({ model, contents: q, config: config('RETRIEVAL_QUERY') })).embeddings![0].values!);
    console.log(`  not in the lecture: best ${Math.max(...docs.map((d) => dot(v, d))).toFixed(3)}  ${q}`);
  }
}
