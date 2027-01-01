import { hebrewTokens, questionTokens } from './hebrewTokens.js';
import type { Passage } from './types.js';

const K1 = 1.2;
const B = 0.75;
/** Reciprocal-rank fusion: how much the top of each ranking outweighs what follows it. */
const RRF_K = 60;
const POOL = 30;

/** One course's passages in memory, searched by keywords (BM25) and by meaning (cosine), merged by rank (ADR-017). */
export class CourseIndex {
  private readonly counts: Map<string, number>[];
  private readonly lengths: number[];
  private readonly averageLength: number;
  private readonly documentsWith = new Map<string, number>();

  constructor(readonly passages: Passage[]) {
    const tokens = passages.map((p) => hebrewTokens(p.text));
    this.lengths = tokens.map((t) => t.length);
    this.averageLength = this.lengths.reduce((a, b) => a + b, 0) / (passages.length || 1);
    this.counts = tokens.map((list) => {
      const count = new Map<string, number>();
      for (const t of list) count.set(t, (count.get(t) ?? 0) + 1);
      for (const t of count.keys()) this.documentsWith.set(t, (this.documentsWith.get(t) ?? 0) + 1);
      return count;
    });
  }

  /** The best passages for a question; without a vector (the embedding service is down) by keywords alone. */
  search(question: string, vector: number[], limit: number): Passage[] {
    const fused = new Map<number, number>();
    for (const ranking of [this.byKeywords(question), this.byMeaning(vector)]) {
      ranking.forEach((i, rank) => fused.set(i, (fused.get(i) ?? 0) + 1 / (RRF_K + rank + 1)));
    }
    return [...fused]
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, limit)
      .map(([i]) => this.passages[i]);
  }

  private byKeywords(question: string): number[] {
    const n = this.passages.length;
    const scores = this.passages.map(() => 0);
    for (const term of new Set(questionTokens(question))) {
      const df = this.documentsWith.get(term);
      if (!df) continue;
      const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
      this.counts.forEach((count, i) => {
        const tf = count.get(term) ?? 0;
        if (tf) scores[i] += (idf * tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * this.lengths[i]) / this.averageLength));
      });
    }
    return CourseIndex.top(scores);
  }

  private byMeaning(vector: number[]): number[] {
    if (vector.length === 0) return [];
    return CourseIndex.top(this.passages.map((p) => (p.vector.length === vector.length ? p.vector.reduce((sum, x, i) => sum + x * vector[i], 0) : 0)));
  }

  private static top(scores: number[]): number[] {
    return scores
      .map((s, i) => [s, i])
      .filter(([s]) => s > 0)
      .sort((a, b) => b[0] - a[0])
      .slice(0, POOL)
      .map(([, i]) => i);
  }
}
