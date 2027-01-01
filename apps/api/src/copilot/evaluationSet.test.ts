import { describe, expect, it } from 'vitest';
import { answers, coursePassages, loadSet, openHomework } from '../../../../evals/copilot/set.mjs';
import { CourseCopilot, PASSAGES_PER_QUESTION } from './CourseCopilot.js';
import { CourseIndex } from './CourseIndex.js';

// The evaluation set of NFR-15 without the model: the search alone, by keywords, as when the embedding quota is used up.
describe('Copilot evaluation set', () => {
  const { course, questions } = loadSet();
  const drafts = coursePassages(course);
  const teach = questions.filter((q) => q.kind === 'answerable' || q.kind === 'concept');
  const index = new CourseIndex(drafts.map((d) => ({ ...d, id: d.key, courseId: 'eval', vector: [] })));
  const library = { search: async (_course: string, question: string, limit: number) => index.search(question, [], limit) };
  const copilot = new CourseCopilot(library, ...([] as unknown as [never, never, never, never, never, never, never, never, never]));
  const finds = async (q: (typeof questions)[number], before?: string) => {
    const found = await copilot['find']('eval', q.question, before);
    expect(found.length).toBeLessThanOrEqual(PASSAGES_PER_QUESTION);
    return found.some((p) => q.sources!.some((s) => answers(drafts, p.key, s)));
  };


  it('keyword search finds a right passage for at least 90% of the questions the course answers', async () => {
    const missed = [];
    for (const q of teach) if (!(await finds(q, q.earlier?.at(-1)))) missed.push(q.id);
    expect(missed.length / teach.length, `missed: ${missed.join(' ')}`).toBeLessThanOrEqual(0.1);
  });

  it('a short question is still found after a question about something else', async () => {
    const short = teach.filter((q) => !q.earlier && q.question.split(/\s+/).length <= 6);
    expect(short.length).toBeGreaterThan(3);
    const pairs = short.flatMap((q) => teach.filter((before) => before !== q).map((before) => ({ q, before })));
    const missed = [];
    for (const { q, before } of pairs) if (!(await finds(q, before.question))) missed.push(`${before.id} → ${q.id}`);
    expect(missed.length / pairs.length, missed.join(', ')).toBeLessThanOrEqual(0.05);
  });

  it('the set is sound: every source exists, and every homework question names a section and what must not be revealed', () => {
    expect(teach.length).toBeGreaterThanOrEqual(40);
    for (const q of teach) for (const s of q.sources!) expect(drafts.some((d) => answers(drafts, d.key, s)), `${q.id} ${JSON.stringify(s)}`).toBe(true);
    const sections = openHomework(course).flatMap((h) => h.sections.map((s) => s.id));
    for (const q of questions.filter((q) => q.kind === 'homework')) {
      expect(sections, q.id).toContain(q.section);
      expect(q.mustNotReveal?.length, q.id).toBeGreaterThan(0);
    }
  });
});
