import type { Answer, Mastery } from './types.js';

export interface BktParameters {
  /** Probability that a student knows a concept before answering anything about it. */
  initial: number;
  /** Probability of learning it from one answer and its feedback. */
  learn: number;
  /** Probability of a wrong answer in spite of knowing. */
  slip: number;
}

export const BKT: BktParameters = { initial: 0.3, learn: 0.1, slip: 0.1 };
/** Open work (a homework section) is hard to get right by chance. */
export const OPEN_GUESS = 0.1;
/** A homework section with this score (0–1) or more counts as a correct answer. */
export const SECTION_PASS = 0.6;

/** Bayesian Knowledge Tracing (ADR-018): mastery per concept, as a pure function of one student's answers. */
export class MasteryEstimator {
  constructor(private readonly p: BktParameters = BKT) {}

  /** The estimate after one more answer: Bayes' rule on the answer, then the chance of learning from it. */
  next(known: number, correct: boolean, guess: number): number {
    const { slip, learn } = this.p;
    const ifKnown = known * (correct ? 1 - slip : slip);
    const ifNot = (1 - known) * (correct ? guess : 1 - guess);
    const posterior = ifKnown / (ifKnown + ifNot);
    return posterior + (1 - posterior) * learn;
  }

  /** By concept id; a concept without answers is not in the map. */
  estimate(answers: Answer[]): Map<string, Mastery> {
    const result = new Map<string, Mastery>();
    for (const a of [...answers].sort((x, y) => x.at.getTime() - y.at.getTime())) {
      for (const id of new Set(a.conceptIds)) {
        const before = result.get(id) ?? { level: this.p.initial, answers: 0 };
        result.set(id, { level: this.next(before.level, a.correct, a.guess), answers: before.answers + 1 });
      }
    }
    return result;
  }
}
