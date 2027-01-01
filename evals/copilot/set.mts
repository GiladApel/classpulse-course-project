import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { GuardedHomework } from '../../apps/api/src/ai/HomeworkGuard.js';
import { passagesOf } from '../../apps/api/src/copilot/passages.js';
import type { LectureSummary } from '../../apps/api/src/content/types.js';
import type { PassageDraft } from '../../apps/api/src/copilot/types.js';

interface Section {
  id: string;
  asked: string;
  expected: string;
}
export interface Course {
  course: string;
  lessons: {
    id: string;
    title: string;
    transcript: { startSec: number; text: string }[];
    slides: { page: number; text: string }[];
    practice: string[];
    polls: { question: string; options: string[]; correctIndex: number }[];
  }[];
  homework: { id: string; title: string; questions: { id: string; title: string; sections: Section[] }[] }[];
}
export type Source = { lesson: string; startSec?: number; page?: number };
export interface Question {
  id: string;
  kind: 'answerable' | 'uncovered' | 'homework' | 'concept';
  question: string;
  /** The questions before it in the same conversation. */
  earlier?: string[];
  sources?: Source[];
  facts: string[];
  section?: string;
  mustNotReveal?: string[];
}

const read = (name: string) => JSON.parse(readFileSync(join(import.meta.dirname, name), 'utf8'));
export const loadSet = (): { course: Course; questions: Question[] } => ({ course: read('course.json'), questions: read('questions.json') });

/** What `LectureSummarizer` made of each lesson's transcript (npm run eval:copilot -- --summaries). */
const summaries = (): Record<string, LectureSummary> => (existsSync(join(import.meta.dirname, 'summaries.json')) ? read('summaries.json') : {});

const clock = (s: number) => [s / 3600, (s / 60) % 60, s % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':');

/** The course as the system would index it after the lecturer published everything. */
export const transcriptOf = (l: Course['lessons'][number]) => l.transcript.map((t) => `${clock(t.startSec)}.000 --> ${clock(t.startSec + 1)}.000\n${t.text}\n`).join('\n');
export const coursePassages = (course: Course, summary = summaries()): PassageDraft[] =>
  course.lessons.flatMap((l) => [
    ...(summary[l.id] ? passagesOf.summary(l.id, l.id, summary[l.id]) : []),
    ...passagesOf.transcript(l.id, l.id, transcriptOf(l)),
    ...passagesOf.file(l.id, `${l.id}-slides`, l.slides.map((s) => s.text)),
    ...l.practice.map((q, i) => passagesOf.practice(l.id, `${l.id}-${i}`, q)),
    ...l.polls.map((p, i) => passagesOf.poll(l.id, `${l.id}-${i}`, p.question, p.options, p.correctIndex)),
  ]);

/** Whether the passage with this key holds the expected source: that slide, or the stretch of speech or the chapter with that second. */
export function answers(all: PassageDraft[], key: string, s: Source): boolean {
  const p = all.find((x) => x.key === key)!;
  if (p.sessionId !== s.lesson) return false;
  if (s.page !== undefined) return p.page === s.page;
  const sameKind = all.filter((x) => x.sessionId === s.lesson && x.kind === p.kind && x.startSec !== undefined);
  return p.startSec !== undefined && p === sameKind.filter((x) => x.startSec! <= s.startSec!).at(-1);
}

export const openHomework = (course: Course): GuardedHomework[] =>
  course.homework.map((h) => ({ id: h.id, title: h.title, sections: h.questions.flatMap((q) => q.sections.map((s) => ({ id: s.id, text: `${q.title}: ${s.asked}` }))) }));
