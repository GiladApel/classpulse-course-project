import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ScoreCalculator } from './ScoreCalculator.js';
import type { GuideOutline, SectionMark } from './types.js';

const outline: GuideOutline = {
  questions: [
    { id: 'q1', title: 'Q1', sections: [{ id: 'q1.1', asked: '', requirements: [] }, { id: 'q1.2', asked: '', requirements: [] }] },
    { id: 'q2', title: 'Q2', sections: [{ id: 'q2.1', asked: '', requirements: [] }] },
  ],
};
const mark = (id: string, score: number, answered = true): SectionMark => ({ id, answered, score, meets: '', missing: '', direction: '' });

describe('ScoreCalculator', () => {
  it('an answered section is 1–100 (a 0 is lifted to 1); an unanswered or missing one is 0', () => {
    expect(ScoreCalculator.section(mark('a', 0))).toBe(1);
    expect(ScoreCalculator.section(mark('a', 140))).toBe(100);
    expect(ScoreCalculator.section(mark('a', 72.6))).toBe(73);
    expect(ScoreCalculator.section(mark('a', 90, false))).toBe(0);
    expect(ScoreCalculator.section(undefined)).toBe(0);
  });

  it('a question is the plain average of its sections; the total the plain average of the questions', () => {
    const marks = [mark('q1.1', 90), mark('q1.2', 75), mark('q2.1', 40)];
    expect(ScoreCalculator.questions(outline, marks)).toEqual([
      { id: 'q1', score: 83 },
      { id: 'q2', score: 40 },
    ]);
    // (82.5 + 40) / 2 = 61.25: the total averages the exact question scores, then rounds.
    expect(ScoreCalculator.total(outline, marks)).toBe(61);
  });

  it('the total never drops below 1, even when nothing was answered', () => {
    expect(ScoreCalculator.total(outline, [])).toBe(1);
    expect(ScoreCalculator.questions(outline, [mark('q2.1', 50, false)])).toEqual([
      { id: 'q1', score: 0 },
      { id: 'q2', score: 0 },
    ]);
  });

  it('places: highest first, equal scores share a place', () => {
    expect(ScoreCalculator.places([80, 90, 70, 80])).toEqual([2, 1, 4, 2]);
    expect(ScoreCalculator.places([])).toEqual([]);
  });
});

describe('ScoreCalculator: what always holds', () => {
  const homework = fc
    .array(fc.array(fc.record({ answered: fc.boolean(), score: fc.integer({ min: -50, max: 200 }) }), { minLength: 1, maxLength: 6 }), { minLength: 1, maxLength: 6 })
    .map((questions) => ({
      outline: { questions: questions.map((s, q) => ({ id: `${q}`, title: '', sections: s.map((_, i) => ({ id: `${q}.${i}`, asked: '', requirements: [] })) })) } as GuideOutline,
      marks: questions.flatMap((s, q) => s.map((m, i) => mark(`${q}.${i}`, m.score, m.answered))),
    }));

  it('the total is 1 to 100, whatever the model wrote and in whatever order', () => {
    fc.assert(
      fc.property(homework, ({ outline, marks }) => {
        const total = ScoreCalculator.total(outline, marks);
        expect(Number.isInteger(total) && total >= 1 && total <= 100).toBe(true);
        expect(ScoreCalculator.total(outline, [...marks].reverse())).toBe(total);
        const questions = ScoreCalculator.questions(outline, marks).map((q) => q.score);
        expect(total).toBeGreaterThanOrEqual(Math.max(1, Math.min(...questions)));
        expect(total).toBeLessThanOrEqual(Math.max(1, ...questions));
      }),
    );
  });

  it('a better section never lowers the total, and a perfect solution gets 100', () => {
    fc.assert(
      fc.property(homework, fc.nat(), fc.integer({ min: 1, max: 100 }), ({ outline, marks }, pick, more) => {
        const i = pick % marks.length;
        const better = marks.map((m, j) => (j === i ? { ...m, answered: true, score: ScoreCalculator.section(m) + more } : m));
        expect(ScoreCalculator.total(outline, better)).toBeGreaterThanOrEqual(ScoreCalculator.total(outline, marks));
        expect(ScoreCalculator.total(outline, marks.map((m) => ({ ...m, answered: true, score: 100 })))).toBe(100);
      }),
    );
  });

  it('a higher score never gets a worse place, and somebody is always first', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 100 }), { minLength: 1, maxLength: 40 }), (scores) => {
        const places = ScoreCalculator.places(scores);
        expect(Math.min(...places)).toBe(1);
        scores.forEach((a, i) => scores.forEach((b, j) => expect(Math.sign(places[i] - places[j])).toBe(Math.sign(b - a) + 0)));
      }),
    );
  });
});
