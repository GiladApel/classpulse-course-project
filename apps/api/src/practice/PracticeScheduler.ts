import { DefaultScheduler, Rating } from 'ts-fsrs';
import { BKT } from '../learning/MasteryEstimator.js';
import type { Mastery } from '../learning/types.js';
import { addDays, dayOf } from '../infra/israelTime.js';
import type { PracticeItem, Review } from './types.js';

/** A set is a few minutes (goal G-7). */
export const DAILY_QUESTIONS = 5;
/** A course lasts one semester, so nothing waits longer than this. */
const MAX_INTERVAL_DAYS = 30;

const fsrs = await DefaultScheduler({ version: 'FSRS-6', enableShortTerm: false, enableFuzz: false, maximumInterval: MAX_INTERVAL_DAYS });

export interface DailySet {
  items: PracticeItem[];
  /** The day the next question comes back when the set is empty; null when nothing is scheduled. */
  nextDay: string | null;
}

/** Chooses a student's questions for a day (ADR-022). Pure: the same answers always give the same set. */
export class PracticeScheduler {
  /**
   * The day an item should come back: its answers, in order, go through FSRS as "Good" or "Again". FSRS gets calendar
   * days and not times, so the night the clock changes does not bring a question back on the same day.
   */
  dueDay(reviews: Pick<Review, 'correct' | 'at'>[]): string {
    const noon = (at: Date) => new Date(`${dayOf(at)}T12:00:00Z`);
    const [first, ...rest] = [...reviews].sort((a, b) => a.at.getTime() - b.at.getTime());
    const review = (card: ReturnType<typeof fsrs.newCard>, r: Pick<Review, 'correct' | 'at'>) => fsrs.review({ card, grade: r.correct ? Rating.Good : Rating.Again, now: noon(r.at) }).card;
    return rest.reduce(review, review(fsrs.newCard({ now: noon(first.at) }), first)).dueAt.toISOString().slice(0, 10);
  }

  /**
   * First the questions that are due, the longest overdue first; then new ones, one from each concept in turn, starting
   * from the concept the student knows least. `limit` is what is left of the day's questions.
   */
  select(items: PracticeItem[], reviews: Review[], mastery: Map<string, Mastery>, now: Date, limit = DAILY_QUESTIONS): DailySet {
    const today = dayOf(now);
    const answers = new Map<string, Review[]>();
    for (const r of reviews) answers.set(r.item, [...(answers.get(r.item) ?? []), r]);
    const seen = items.filter((i) => answers.has(i.key)).map((item) => ({ item, dueDay: this.dueDay(answers.get(item.key)!) }));
    seen.sort((a, b) => a.dueDay.localeCompare(b.dueDay));
    const due = seen.filter((s) => s.dueDay <= today).map((s) => s.item);
    const fresh = this.inTurns(items.filter((i) => !answers.has(i.key)), mastery);
    const open = [...due, ...fresh];
    const chosen = open.slice(0, Math.max(0, limit));
    if (chosen.length > 0) return { items: chosen, nextDay: null };
    // The day's questions are used up and more are waiting, or everything was answered and the first comes back later.
    return { items: [], nextDay: open.length > 0 ? addDays(today, 1) : (seen[0]?.dueDay ?? null) };
  }

  private inTurns(items: PracticeItem[], mastery: Map<string, Mastery>): PracticeItem[] {
    const level = (item: PracticeItem) => Math.min(1, ...item.conceptIds.map((id) => mastery.get(id)?.level ?? BKT.initial));
    const turns = new Map<string, number>();
    return items
      .map((item) => {
        const concept = item.conceptIds[0] ?? '';
        const turn = turns.get(concept) ?? 0;
        turns.set(concept, turn + 1);
        return { item, turn, level: level(item) };
      })
      .sort((a, b) => a.turn - b.turn || a.level - b.level)
      .map((x) => x.item);
  }
}
