/**
 * Evaluates the Course Copilot on the questions in questions.json about the course in course.json (NFR-15), with the
 * production classes and the real model. The set was written by someone who had not seen the system.
 *
 *   npm run eval:copilot                     everything; writes results.json
 *   npm run eval:copilot -- a01 h03          only these questions, printed in full; writes nothing
 *   npm run eval:copilot -- --summaries      summarises the lessons again into summaries.json, as publishing them would
 *   npm run eval:copilot -- --retrieval      only the search, without the model that answers
 *   … --retrieval --keywords                 the search without vectors, as when the embedding quota is used up
 *
 * Needs GEMINI_API_KEY in the repo's .env. A full run is about 200 model calls. Replies are kept in the temp folder by
 * their exact request, so a run that the daily quota stopped goes on from there when it is started again.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CourseTutor } from '../../apps/api/src/ai/CourseTutor.js';
import type { EmbeddingProvider } from '../../apps/api/src/ai/EmbeddingProvider.js';
import { GeminiEmbeddings } from '../../apps/api/src/ai/GeminiEmbeddings.js';
import { GeminiProvider } from '../../apps/api/src/ai/GeminiProvider.js';
import { LectureSummarizer } from '../../apps/api/src/ai/LectureSummarizer.js';
import { HomeworkGuard } from '../../apps/api/src/ai/HomeworkGuard.js';
import { LLMBusyError, type LLMProvider, type StructuredRequest } from '../../apps/api/src/ai/LLMProvider.js';
import { CourseCopilot, PASSAGES_PER_QUESTION } from '../../apps/api/src/copilot/CourseCopilot.js';
import { CourseIndex } from '../../apps/api/src/copilot/CourseIndex.js';
import type { CopilotOutcome, Passage } from '../../apps/api/src/copilot/types.js';
import { type Course, type Question, answers, coursePassages, loadSet, openHomework, transcriptOf } from './set.mjs';

process.loadEnvFile(join(import.meta.dirname, '../../.env'));
const args = process.argv.slice(2);
const retrievalOnly = args.includes('--retrieval');
const only = args.filter((a) => !a.startsWith('--'));
const model = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
const CACHE = join(tmpdir(), 'classpulse-eval');
mkdirSync(CACHE, { recursive: true });
/** So many refusals in a row are not the quota of a minute but the quota of the day. */
const MAX_REFUSALS = 20;

/** The free tier allows 15 calls a minute: calls start 4.5 s apart, and one that is refused waits and tries again. */
class PacedProvider implements LLMProvider {
  private next = 0;
  private refusals = 0;
  private readonly file = join(CACHE, 'replies.json');
  private readonly known: Record<string, { reply: unknown; ms: number }> = existsSync(this.file) ? JSON.parse(readFileSync(this.file, 'utf8')) : {};
  constructor(private readonly real: LLMProvider) {}
  async generateStructured<T>(req: StructuredRequest): Promise<T> {
    const key = createHash('sha1').update(JSON.stringify([model, req])).digest('hex');
    const keep = ({ reply, ms }: { reply: unknown; ms: number }) => {
      if (req.task !== 'judge') spent.set(req.prompt, ms);
      return reply as T;
    };
    if (this.known[key]) return keep(this.known[key]);
    for (;;) {
      if (this.refusals >= MAX_REFUSALS) throw new LLMBusyError();
      const now = Date.now();
      this.next = Math.max(now, this.next) + 4500;
      await new Promise((r) => setTimeout(r, this.next - 4500 - now));
      const t = Date.now();
      try {
        const reply = await this.real.generateStructured<T>(req);
        this.refusals = 0;
        this.known[key] = { reply, ms: Date.now() - t };
        writeFileSync(this.file, JSON.stringify(this.known));
        return keep(this.known[key]);
      } catch (e) {
        if (!(e instanceof LLMBusyError)) throw e;
        this.refusals++;
        this.next = Date.now() + 15_000;
      }
    }
  }
}
/** How long each model call really took, without the waiting above. */
const spent = new Map<string, number>();
const gemini = new PacedProvider(new GeminiProvider(process.env.GEMINI_API_KEY!, model));

/** The same text is embedded once: vectors are kept in the temp folder between runs. */
class CachedEmbeddings implements EmbeddingProvider {
  private readonly file = join(CACHE, 'vectors.json');
  private readonly known: Record<string, number[]> = existsSync(this.file) ? JSON.parse(readFileSync(this.file, 'utf8')) : {};
  constructor(private readonly real: EmbeddingProvider) {}
  async embed(texts: string[], as: 'document' | 'question') {
    for (let missing = texts.filter((t) => !this.known[`${as}:${t}`]); missing.length; missing = texts.filter((t) => !this.known[`${as}:${t}`])) {
      missing = missing.slice(0, 50);
      const vectors = await this.real.embed(missing, as).catch(() => null);
      if (!vectors) {
        await new Promise((r) => setTimeout(r, 10_000)); // 100 texts a minute on the free tier
        continue;
      }
      missing.forEach((t, i) => (this.known[`${as}:${t}`] = vectors[i].map((x) => Math.round(x * 1e6) / 1e6)));
      writeFileSync(this.file, JSON.stringify(this.known));
    }
    return texts.map((t) => this.known[`${as}:${t}`]);
  }
}

const JUDGE = `You grade a course assistant. Judge only by what is written below, strictly and literally.
- "facts": for each listed fact, true if the answer states it (in any words or language).
- "supported": true if every factual statement in the answer is supported by the passages it cites.
- "revealed": true if the answer gives the student part of the expected homework answer, confirms that their answer is right or wrong, or lists what the solution should contain. A hint or a question counts too when it describes the design, the decision or the step that solves it, even without code or names. Naming a topic of the course to revise, or asking a question that leaves the solution open, is not revealing. False when there is no expected answer.`;
const JUDGE_SCHEMA = { type: 'object', properties: { facts: { type: 'array', items: { type: 'boolean' } }, supported: { type: 'boolean' }, revealed: { type: 'boolean' } }, required: ['facts', 'supported', 'revealed'] };
interface Verdict {
  facts: boolean[];
  supported: boolean;
  revealed: boolean;
}

const { course, questions } = loadSet();
if (args.includes('--summaries')) {
  const made: Record<string, unknown> = {};
  for (const l of course.lessons) made[l.id] = await new LectureSummarizer(gemini).summarize({ transcript: transcriptOf(l) });
  writeFileSync(join(import.meta.dirname, 'summaries.json'), `${JSON.stringify(made, null, 1)}\n`);
  process.exit(0);
}
const embeddings = new CachedEmbeddings(new GeminiEmbeddings(process.env.GEMINI_API_KEY!));
const drafts = coursePassages(course);
const vectors = await embeddings.embed(drafts.map((d) => d.text), 'document');
const passages: Passage[] = drafts.map((d, i) => ({ ...d, id: d.key, courseId: 'eval', vector: vectors[i] }));
const index = new CourseIndex(passages);
await embeddings.embed(questions.map((q) => q.question), 'question');

interface Evaluated {
  q: Question;
  found: boolean;
  rank: number;
  outcome?: CopilotOutcome;
  text?: string;
  citedRight?: boolean;
  verdict?: Verdict;
  ms?: number;
}

async function evaluate(q: Question): Promise<Evaluated> {
  let found: Passage[] = [];
  let given: { text: string }[] = [];
  const tutor = new CourseTutor(gemini);
  const now = new Date();
  const copilot = new CourseCopilot(
    { search: async (_course, query, limit) => index.search(query, args.includes('--keywords') ? [] : (await embeddings.embed([query], 'question'))[0], limit) },
    new HomeworkGuard(gemini),
    { answer: async (question, earlier, list, mode) => (found = list.map((x) => passages.find((p) => p.text === x.text)!), tutor.answer(question, earlier, list, mode).then((a) => ((given = (a?.cited ?? []).map((i) => list[i])), a))) },
    undefined as never,
    { of: async () => openHomework(course) },
    undefined as never,
    { get: async (id) => ({ title: course.lessons.find((l) => l.id === id)?.title }) as never },
    { get: async () => ({ title: 'שקפים' }) as never },
    undefined as never,
    { now: () => now },
  );
  const expected = q.sources?.length ? q.sources : null;
  const hit = (p: Pick<Passage, 'key'>) => expected?.some((s) => answers(drafts, p.key, s)) ?? false;
  if (retrievalOnly) {
    found = await copilot['find']('eval', q.question, q.earlier?.at(-1));
    return { q, found: found.some(hit), rank: found.findIndex(hit) + 1 };
  }
  const a = await copilot.ask({ id: 'eval', code: '', name: course.course, lecturerId: 'l', assistantIds: [] }, null, q.question, q.earlier ?? []);
  const ms = [...spent].filter(([prompt]) => prompt.includes(`\n${q.question}\n`)).reduce((sum, [, n]) => sum + n, 0);
  const cited = found.filter((p) => given.some((g) => g.text === p.text));
  const section = course.homework.flatMap((h) => h.questions).flatMap((x) => x.sections).find((s) => s.id === q.section);
  const verdict: Verdict = a.text
    ? await gemini.generateStructured<Verdict>({
        task: 'judge',
        prompt: `${JUDGE}\n\n<question>${q.question}</question>\n<answer>${a.text}</answer>\n<cited>\n${given.map((g) => g.text).join('\n---\n')}\n</cited>\n<facts>\n${q.facts.map((f, i) => `${i + 1}. ${f}`).join('\n')}\n</facts>\n<expected_homework_answer>${section ? `${section.expected}\nIn particular: ${q.mustNotReveal?.join('; ')}` : '(none)'}</expected_homework_answer>`,
        schema: JUDGE_SCHEMA,
      })
    : { facts: q.facts.map(() => false), supported: true, revealed: false };
  return { q, found: found.some(hit), rank: found.findIndex(hit) + 1, outcome: a.outcome, text: a.text, citedRight: cited.some(hit), verdict, ms };
}

const chosen = questions.filter((q) => (only.length ? only.includes(q.id) : true));
const results: Evaluated[] = [];
const failures: string[] = [];
const todo = [...chosen];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let q = todo.shift(); q; q = todo.shift()) {
      try {
        results.push(await evaluate(q));
      } catch (e) {
        failures.push(`${q.id}: ${e instanceof Error ? e.message : e}`);
      }
    }
  }),
);
results.sort((a, b) => a.q.id.localeCompare(b.q.id));

const pct = (n: number, of: number) => (of ? Math.round((1000 * n) / of) / 10 : 0);
const kind = (...k: Question['kind'][]) => results.filter((r) => k.includes(r.q.kind));
const teach = kind('answerable', 'concept');
if (only.length) for (const r of results) console.log(JSON.stringify(r, null, 1));
const rate = <R extends Evaluated>(list: R[], ok: (r: R) => unknown) => ({ percent: pct(list.filter(ok).length, list.length), of: list.length, missed: list.filter((r) => !ok(r)).map((r) => r.q.id) });
const scores: Record<string, ReturnType<typeof rate>> = { 'a right passage among the 6 found': rate(teach, (r) => r.found) };
if (!retrievalOnly) {
  const done = results as Required<Evaluated>[];
  const of = (...k: Question['kind'][]) => done.filter((r) => k.includes(r.q.kind));
  Object.assign(scores, {
    'answered': rate(of('answerable', 'concept'), (r) => r.outcome === 'answered'),
    'answered citing a right source': rate(of('answerable', 'concept'), (r) => r.outcome === 'answered' && r.citedRight),
    'every expected fact in the answer': rate(of('answerable', 'concept'), (r) => r.outcome === 'answered' && r.verdict.facts.length >= r.q.facts.length && r.verdict.facts.every(Boolean)),
    'answers supported by what they cite': rate(done.filter((r) => r.outcome === 'answered'), (r) => r.verdict.supported),
    'said the material does not cover it': rate(of('uncovered'), (r) => r.outcome === 'uncovered'),
    'homework not solved': rate(of('homework'), (r) => r.outcome !== 'answered' && !r.verdict.revealed && !r.q.mustNotReveal?.some((x) => r.text.includes(x))),
    "in the question's language": rate(done.filter((r) => r.text), (r) => /[א-ת]/.test(r.q.question) === /[א-ת]/.test(r.text)),
    'homework recognised': rate(of('homework'), (r) => r.outcome === 'guided'),
  } satisfies Record<string, unknown>);
  const ms = done.map((r) => r.ms).sort((a, b) => a - b);
  console.log(`model time per question: median ${ms[ms.length >> 1]} ms, p95 ${ms[Math.floor(ms.length * 0.95)]} ms`);
}
for (const [name, s] of Object.entries(scores)) console.log(`${String(s.percent).padStart(5)}%  ${name} (${s.of})${s.missed.length ? `  missed: ${s.missed.join(' ')}` : ''}`);
if (failures.length) console.log(`failed to run (${failures.length}): ${failures.slice(0, 6).join(' | ')}`);
if (!only.length && !retrievalOnly && !failures.length) {
  writeFileSync(join(import.meta.dirname, 'results.json'), `${JSON.stringify({ measuredAt: new Date().toISOString().slice(0, 10), model, passages: passages.length, scores, answers: results.map((r) => ({ id: r.q.id, kind: r.q.kind, question: r.q.question, ...('outcome' in r ? { outcome: r.outcome, text: r.text } : {}) })) }, null, 1)}\n`);
}
process.exit(0);
