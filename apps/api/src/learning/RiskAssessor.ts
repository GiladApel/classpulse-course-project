import type { RiskReason, SignalKind } from './types.js';

/** Every threshold of the early warning, in one place (ADR-018). */
export const RISK = {
  recentLessons: 4,
  missedLessons: 3,
  weakMastery: 0.4,
  /** An estimate from fewer answers says too little about a person. */
  minAnswers: 2,
  weeksSinceTaught: 2,
  failedHomework: 55,
  /** The sentences stay short: at most this many per signal. */
  reasonsPerSignal: 2,
};

const WEEK_MS = 7 * 24 * 3600_000;

/** What is known about one student when the rules run. */
export interface StudentRecord {
  /** The lessons the student could have attended, in time order. */
  lessons: { attended: boolean }[];
  concepts: { name: string; level: number; answers: number; taughtAt: Date }[];
  /** Homework whose due date has passed. `total` is null until the hand-in is graded. */
  homework: { title: string; handedIn: boolean; total: number | null }[];
}

/** Named rules that say who may be falling behind, and why in words. It informs the lecturer and decides nothing. */
export class RiskAssessor {
  constructor(private readonly rules = RISK) {}

  /** The reasons, or none when the student does not need attention: two signals, or the attendance signal alone. */
  assess(s: StudentRecord, now: Date): RiskReason[] {
    const reasons = [...this.attendance(s.lessons), ...this.concepts(s.concepts, now), ...this.homework(s.homework)];
    const signals = new Set(reasons.map((r) => r.kind));
    return signals.size >= 2 || signals.has('attendance') ? reasons : [];
  }

  private attendance(lessons: StudentRecord['lessons']): RiskReason[] {
    const recent = lessons.slice(-this.rules.recentLessons);
    const missed = recent.filter((l) => !l.attended).length;
    if (missed < this.rules.missedLessons) return [];
    return [{ kind: 'attendance', text: missed === recent.length ? `החסיר/ה את ${missed} השיעורים האחרונים` : `החסיר/ה ${missed} מ-${recent.length} השיעורים האחרונים` }];
  }

  private concepts(concepts: StudentRecord['concepts'], now: Date): RiskReason[] {
    const { weakMastery, minAnswers, weeksSinceTaught } = this.rules;
    const weak = concepts.filter((c) => c.level < weakMastery && c.answers >= minAnswers && now.getTime() - c.taughtAt.getTime() >= weeksSinceTaught * WEEK_MS);
    return this.sentences('concept', weak.sort((a, b) => a.level - b.level).map((c) => `שליטה נמוכה ב"${c.name}": ${Math.round(c.level * 100)}%`));
  }

  private homework(homework: StudentRecord['homework']): RiskReason[] {
    return this.sentences('homework', [
      ...homework.filter((h) => !h.handedIn).map((h) => `לא הגיש/ה את "${h.title}"`),
      ...homework.filter((h) => h.handedIn && h.total !== null && h.total < this.rules.failedHomework).map((h) => `ציון ${h.total} ב"${h.title}"`),
    ]);
  }

  private sentences(kind: SignalKind, all: string[]): RiskReason[] {
    return all.slice(0, this.rules.reasonsPerSignal).map((text) => ({ kind, text }));
  }
}
