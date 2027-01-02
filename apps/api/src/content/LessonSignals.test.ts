import { describe, expect, it } from 'vitest';
import type { FeedPost, Poll } from '../engagement/types.js';
import { LessonSignals } from './LessonSignals.js';

const post = (text: string, votes: number, answered = false) => ({ text, votes, answered }) as FeedPost;
const poll = (question: string, counts: number[], correctIndex: number | null, status = 'closed') =>
  ({ question, status, correctIndex, results: counts.length ? { counts, total: counts.reduce((a, b) => a + b, 0), correctIndex } : null }) as unknown as Poll;

const signals = (posts: FeedPost[], polls: Poll[]) =>
  new LessonSignals(
    { get: async (id: string) => ({ id, title: 'שיעור' }) as never, listByCourse: async () => [] },
    { listBySession: async () => posts },
    { listBySession: async () => polls },
    { summary: async () => ({ responses: 3, counts: { clear: 2, too_fast: 1, too_slow: 0, unclear: 0 }, comments: ['לא לכאן'] }) as never },
  );

describe('LessonSignals', () => {
  it('gives the eight open questions with the most votes, first the most wanted', async () => {
    const posts = [post('נענתה', 99, true), ...Array.from({ length: 10 }, (_, i) => post(`ש${i}`, i))];
    const { unansweredQuestions } = await signals(posts, []).of('s1');
    expect(unansweredQuestions).toEqual([9, 8, 7, 6, 5, 4, 3, 2].map((i) => ({ text: `ש${i}`, upvotes: i })));
  });

  it('gives each closed poll with the share of right answers, and none when there is no right answer or no vote', async () => {
    const { polls } = await signals([], [poll('נכונה', [1, 2], 1), poll('דעה', [3, 1], null), poll('בלי הצבעות', [0, 0], 0), poll('פתוח', [5, 5], 0, 'open'), poll('בלי תוצאות', [], 0)]).of('s1');
    expect(polls).toEqual([
      { question: 'נכונה', answered: 3, correctPercent: 67 },
      { question: 'דעה', answered: 4, correctPercent: null },
      { question: 'בלי הצבעות', answered: 0, correctPercent: null },
    ]);
  });

  it('gives the counts of the feedback without the comments, and the lesson itself', async () => {
    const s = signals([], []);
    expect((await s.of('s1')).feedback).toEqual({ responses: 3, counts: { clear: 2, too_fast: 1, too_slow: 0, unclear: 0 } });
    expect(await s.session('s1')).toMatchObject({ id: 's1' });
  });
});
