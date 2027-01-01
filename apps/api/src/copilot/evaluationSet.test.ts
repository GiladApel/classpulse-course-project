import { describe, expect, it } from 'vitest';
import { answers, coursePassages, loadSet, openHomework } from '../../../../evals/copilot/set.mjs';
import { PASSAGES_PER_QUESTION } from './CourseCopilot.js';
import { CourseIndex } from './CourseIndex.js';

// The evaluation set of NFR-15 without the model: the search alone, by keywords, as when the embedding quota is used up.
describe('Copilot evaluation set', () => {
  const { course, questions } = loadSet();
  const drafts = coursePassages(course);
  const teach = questions.filter((q) => q.kind === 'answerable' || q.kind === 'concept');

  it('keyword search finds a right passage for at least 90% of the questions the course answers', () => {
    const index = new CourseIndex(drafts.map((d) => ({ ...d, id: d.key, courseId: 'eval', vector: [] })));
    const missed = teach.filter((q) => !index.search(q.question, [], PASSAGES_PER_QUESTION).some((p) => q.sources!.some((s) => answers(drafts, p.key, s))));
    expect(missed.length / teach.length, `missed: ${missed.map((q) => q.id).join(' ')}`).toBeLessThanOrEqual(0.1);
  });

  it('the set is sound: every source exists, and every homework question names a section and what must not be revealed', () => {
    expect(teach.length).toBeGreaterThanOrEqual(40);
    for (const q of teach) for (const s of q.sources!) expect(drafts.some((d) => answers(drafts, d.key, s)), `${q.id} ${JSON.stringify(s)}`).toBe(true);
    const sections = (openHomework(course) as { outline: { questions: { sections: { id: string }[] }[] } }[]).flatMap((h) => h.outline.questions.flatMap((q) => q.sections.map((s) => s.id)));
    for (const q of questions.filter((q) => q.kind === 'homework')) {
      expect(sections, q.id).toContain(q.section);
      expect(q.mustNotReveal?.length, q.id).toBeGreaterThan(0);
    }
  });
});
