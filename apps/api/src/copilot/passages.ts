import type { LectureSummary } from '../content/types.js';
import type { PassageDraft } from './types.js';

const MAX_WORDS = 220;
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

interface Cue {
  startSec?: number;
  text: string;
}

const seconds = (clock: string) =>
  clock
    .split(':')
    .map((p) => Number.parseFloat(p.replace(',', '.')))
    .reduce((total, p) => total * 60 + p, 0);

/** The timed lines of a VTT or SRT file, or of a text whose lines start with [MM:SS]; any other text gives its paragraphs. */
export function transcriptCues(transcript: string): Cue[] {
  const text = transcript.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
  const timed = [...text.matchAll(/^((?:\d+:)?\d{1,2}:\d{2}(?:[.,]\d+)?) --> .*\n((?:.+\n?)*)/gm)];
  if (timed.length > 0) return timed.map((m) => ({ startSec: Math.floor(seconds(m[1])), text: clean(m[2]) })).filter((c) => c.text);
  const stamped = [...text.matchAll(/^\[((?:\d+:)?\d{1,2}:\d{2})\]\s*(.*)$/gm)];
  if (stamped.length > 0) return stamped.map((m) => ({ startSec: seconds(m[1]), text: clean(m[2]) })).filter((c) => c.text);
  return text
    .split(/\n\s*\n|\n/)
    .map((p) => ({ text: clean(p) }))
    .filter((c) => c.text);
}
const clean = (s: string) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

/** Joins short lines and splits long ones, so a passage holds about a minute or two of speech and starts at its first line. */
function chunk(cues: Cue[]): Cue[] {
  const out: Cue[] = [];
  let current: Cue | null = null;
  for (const cue of cues.flatMap(split)) {
    if (current && words(current.text) + words(cue.text) <= MAX_WORDS) current.text += ` ${cue.text}`;
    else out.push((current = { ...cue }));
  }
  return out;
}
function split(cue: Cue): Cue[] {
  const list = cue.text.split(' ');
  if (list.length <= MAX_WORDS) return [cue];
  return Array.from({ length: Math.ceil(list.length / MAX_WORDS) }, (_, i) => ({ ...cue, text: list.slice(i * MAX_WORDS, (i + 1) * MAX_WORDS).join(' ') }));
}

/** Each kind of published material as passages. Keys are unique within a lesson's material of that kind. */
export const passagesOf = {
  transcript: (sessionId: string, recordingId: string, transcript: string): PassageDraft[] =>
    chunk(transcriptCues(transcript)).map((c, i) => ({ key: `transcript:${recordingId}:${i}`, sessionId, kind: 'transcript', startSec: c.startSec, text: c.text })),

  summary: (sessionId: string, recordingId: string, s: LectureSummary): PassageDraft[] => [
    { key: `summary:${recordingId}:tldr`, sessionId, kind: 'summary', text: s.tldr },
    ...s.chapters.map((c, i): PassageDraft => ({ key: `summary:${recordingId}:${i}`, sessionId, kind: 'summary', startSec: c.startSec, text: `${c.title}. ${c.summary}` })),
    ...(s.concepts.length ? [{ key: `summary:${recordingId}:concepts`, sessionId, kind: 'summary' as const, text: s.concepts.map((c) => `${c.term}: ${c.explanation}`).join('\n') }] : []),
  ],

  /** `pages` is the text of each page; a page without text (a picture) gives no passage. */
  file: (sessionId: string, materialId: string, pages: string[]): PassageDraft[] =>
    pages.flatMap((text, p) =>
      chunk([{ text: clean(text) }])
        .filter((c) => words(c.text) >= 3)
        .map((c, i): PassageDraft => ({ key: `file:${materialId}:${p + 1}:${i}`, sessionId, kind: 'file', materialId, page: p + 1, text: c.text })),
    ),

  practice: (sessionId: string, questionId: string, question: string): PassageDraft => ({ key: `practice:${questionId}`, sessionId, kind: 'practice', text: question }),

  poll: (sessionId: string, pollId: string, question: string, options: string[], correctIndex: number | null): PassageDraft => ({
    key: `poll:${pollId}`,
    sessionId,
    kind: 'poll',
    text: `${question} ${options.join(' / ')}${correctIndex === null ? '' : `. התשובה הנכונה: ${options[correctIndex]}`}`,
  }),
};
