import { describe, expect, it, vi } from 'vitest';
import { CourseTutor } from '../ai/CourseTutor.js';
import type { EmbeddingProvider } from '../ai/EmbeddingProvider.js';
import { HomeworkGuard } from '../ai/HomeworkGuard.js';
import { LLMBusyError } from '../ai/LLMProvider.js';
import { MockEmbeddings } from '../ai/MockEmbeddings.js';
import { MockProvider } from '../ai/MockProvider.js';
import { BackgroundQueue } from '../infra/BackgroundQueue.js';
import { InMemoryPassageRepository } from '../infra/memory/InMemoryCopilotRepositories.js';
import { makeSession } from '../test/fixtures.js';
import { CourseIndex } from './CourseIndex.js';
import { CourseLibrary } from './CourseLibrary.js';
import { hebrewTokens } from './hebrewTokens.js';
import { passagesOf, transcriptCues } from './passages.js';
import type { Passage, PassageDraft } from './types.js';

describe('hebrewTokens', () => {
  it('folds case, niqqud and final letters, and finds a word behind its prefix', () => {
    expect(hebrewTokens('הַתַּרְמִיל')).toEqual(['התרמיל', 'תרמיל']);
    expect(hebrewTokens('בתרמילים')).toContain('תרמילימ');
    expect(hebrewTokens('Strategy, O(n log n)!')).toEqual(['strategy', 'o', 'n', 'log', 'n']);
    // Too short to carry a prefix safely: "לוח" is a word, not ל+וח.
    expect(hebrewTokens('לוח')).toEqual(['לוח']);
  });
});

describe('passages', () => {
  it('reads VTT, SRT, [MM:SS] lines and plain paragraphs', () => {
    expect(transcriptCues('WEBVTT\n\n00:01:05.000 --> 00:01:09.000\n<v Dana>שלום\nלכולם\n\n01:00:00.000 --> 01:00:02.000\nסוף\n')).toEqual([
      { startSec: 65, text: 'שלום לכולם' },
      { startSec: 3600, text: 'סוף' },
    ]);
    expect(transcriptCues('1\r\n00:00:02,500 --> 00:00:04,000\r\nאחד\r\n')).toEqual([{ startSec: 2, text: 'אחד' }]);
    expect(transcriptCues('[02:10] נקודה ראשונה\n[1:02:10] שנייה')).toEqual([
      { startSec: 130, text: 'נקודה ראשונה' },
      { startSec: 3730, text: 'שנייה' },
    ]);
    expect(transcriptCues('פסקה אחת\n\nפסקה שתיים')).toEqual([{ text: 'פסקה אחת' }, { text: 'פסקה שתיים' }]);
  });

  it('joins short lines and splits long ones, each passage starting at the time of its first line', () => {
    const vtt = Array.from({ length: 50 }, (_, i) => `00:${String(i).padStart(2, '0')}:00.000 --> 00:${String(i).padStart(2, '0')}:30.000\n${'מילה '.repeat(10)}${i}\n`).join('\n');
    const list = passagesOf.transcript('s1', 'r1', vtt);
    expect(list.map((p) => p.startSec)).toEqual([0, 1200, 2400]);
    expect(list.map((p) => p.key)).toEqual(['transcript:r1:0', 'transcript:r1:1', 'transcript:r1:2']);
    expect(passagesOf.transcript('s1', 'r1', 'מילה '.repeat(500)).map((p) => p.text.split(' ').length)).toEqual([220, 220, 60]);
  });

  it('a file keeps its page numbers and skips pages without text; a poll says which answer is right', () => {
    expect(passagesOf.file('s1', 'm1', ['Strategy replaces if/else', '  ', 'State לפי מצב פנימי']).map((p) => [p.page, p.key])).toEqual([
      [1, 'file:m1:1:0'],
      [3, 'file:m1:3:0'],
    ]);
    expect(passagesOf.poll('s1', 'p1', 'מה נכון?', ['א', 'ב'], 1).text).toBe('מה נכון? א / ב. התשובה הנכונה: ב');
    expect(passagesOf.poll('s1', 'p1', 'מי הבין?', ['כן', 'לא'], null).text).toBe('מי הבין? כן / לא');
  });
});

const passage = (id: string, text: string, vector: number[] = []): Passage => ({ id, courseId: 'c1', sessionId: 's1', kind: 'practice', key: id, text, vector });

describe('CourseIndex', () => {
  it('finds by words, by meaning, and puts first what both find', () => {
    const index = new CourseIndex([passage('a', 'תרמיל שברי: ממיינים לפי ערך לקילו', [1, 0]), passage('b', 'בחירת פעילויות לפי זמן סיום', [0, 1]), passage('c', 'החזרת עודף במטבעות', [0.6, 0.8])]);
    expect(index.search('איך פותרים את התרמיל', [], 3).map((p) => p.id)).toEqual(['a']);
    expect(index.search('xyz', [0, 1], 2).map((p) => p.id)).toEqual(['b', 'c']);
    expect(index.search('מטבעות', [0.6, 0.8], 3)[0].id).toBe('c');
    expect(new CourseIndex([]).search('מה', [1], 5)).toEqual([]);
  });
});

describe('CourseLibrary', () => {
  const setup = (embeddings: EmbeddingProvider = new MockEmbeddings()) => {
    const repo = new InMemoryPassageRepository();
    const state = { drafts: [] as PassageDraft[], files: new Set<string>(), read: [] as string[][] };
    const material = {
      published: async (_course: string, filesRead: ReadonlySet<string>) => {
        state.read.push([...filesRead]);
        return { drafts: state.drafts.filter((d) => !d.materialId || !filesRead.has(d.materialId)), files: state.files };
      },
    };
    const library = new CourseLibrary(repo, material, embeddings, { get: async () => makeSession() }, new BackgroundQueue(), 5);
    return { repo, state, library };
  };
  const practice = (id: string, q: string) => passagesOf.practice('sess1', id, q);

  it('the first question of a course waits for its material to be indexed; later changes show up by themselves', async () => {
    const { state, library } = setup();
    state.drafts = [practice('q1', 'מה ההבדל בין Strategy ל-State?')];
    expect((await library.search('course1', 'Strategy', 5)).map((p) => p.key)).toEqual(['practice:q1']);
    state.drafts.push(practice('q2', 'למה Observer ולא polling?'));
    library.lessonChanged('sess1');
    library.lessonChanged('sess1');
    await library.idle();
    expect(state.read).toHaveLength(2); // the first sync, and one for both changes
    expect((await library.search('course1', 'Observer', 5))[0].key).toBe('practice:q2');
  });

  it('what is unpublished, deleted or changed leaves the search; what stayed is not embedded again', async () => {
    const mock = new MockEmbeddings();
    const embedded: string[] = [];
    const { repo, state, library } = setup({ embed: (t, as) => (as === 'document' && embedded.push(...t), mock.embed(t)) });
    state.files = new Set(['m1']);
    state.drafts = [practice('q1', 'ישנה'), practice('q2', 'נשארת'), ...passagesOf.file('sess1', 'm1', ['עמוד ראשון של השקפים'])];
    await library.sync('course1');
    expect(embedded).toHaveLength(3);

    state.drafts = [practice('q1', 'נוסח חדש'), practice('q2', 'נשארת')];
    await library.sync('course1');
    expect((await repo.listByCourse('course1')).map((p) => p.text).sort()).toEqual(['נוסח חדש', 'נשארת', 'עמוד ראשון של השקפים'].sort());
    expect(embedded.slice(3)).toEqual(['נוסח חדש']);
    expect(state.read.at(-1)).toEqual(['m1']); // the file was not read again

    state.files = new Set();
    await library.sync('course1');
    expect((await repo.listByCourse('course1')).some((p) => p.materialId)).toBe(false);
  });

  it('works by keywords while the embedding service is out of quota, keeps what was embedded, and goes on by itself', async () => {
    let quota = 60;
    const mock = new MockEmbeddings();
    const { repo, state, library } = setup({
      embed: async (t) => {
        if (t.length > quota) throw new LLMBusyError();
        quota -= t.length;
        return mock.embed(t);
      },
    });
    state.drafts = Array.from({ length: 70 }, (_, i) => practice(`q${i}`, `שאלה ${i} composite`));
    await library.sync('course1');
    const embedded = async () => (await repo.listByCourse('course1')).filter((p) => p.vector.length > 0).length;
    expect(await embedded()).toBe(50);
    quota = 0;
    expect(await library.search('course1', 'composite', 5)).toHaveLength(5);
    quota = 1000;
    await vi.waitFor(async () => expect(await embedded()).toBe(70));
  });
});

describe('CourseTutor', () => {
  it('accepts only an answer that cites passages it was given', () => {
    expect(CourseTutor.validate({ covered: true, answer: ' כן ', citations: ['p2', 'p1', 'p2'] }, 2)).toEqual({ text: 'כן', cited: [1, 0] });
    expect(CourseTutor.validate({ covered: false, answer: 'x', citations: [] }, 2)).toBeNull();
    for (const bad of [null, { covered: 'yes' }, { covered: true, answer: 'x', citations: [] }, { covered: true, answer: 'x', citations: ['p3'] }, { covered: true, answer: 'x', citations: ['p1', 'web'] }, { covered: true, answer: ' ', citations: ['p1'] }])
      expect(() => CourseTutor.validate(bad as never, 2), JSON.stringify(bad)).toThrow();
  });
});

describe('HomeworkGuard', () => {
  const open = [{ id: 'a1', title: 'תרגיל 2', outline: { questions: [{ id: 'q1', title: 'שאלה 1', sections: [{ id: 'q1.1', asked: 'מתי Strategy עדיף?', requirements: [] }, { id: 'q1.2', asked: 'ציירו דיאגרמה', requirements: [] }] }] } }];

  it('names the section a question is after; an unknown id still counts as homework; no open homework asks nobody', async () => {
    let section: unknown = 'a1/q1.2';
    const llm = new MockProvider({ guard_homework: () => ({ section }) });
    const guard = new HomeworkGuard(llm);
    expect(await guard.sectionAskedFor('תצייר לי', [], open)).toEqual({ assignmentId: 'a1', sectionId: 'q1.2' });
    section = 'made up';
    expect(await guard.sectionAskedFor('תצייר לי', [], open)).toEqual({ assignmentId: 'a1', sectionId: 'q1.1' });
    section = '';
    expect(await guard.sectionAskedFor('מה זה Strategy', [], open)).toBeNull();
    section = 7;
    await expect(guard.sectionAskedFor('x', [], open)).rejects.toMatchObject({ code: 'LLM_OUTPUT' });
    const asked = llm.calls.length;
    expect(await guard.sectionAskedFor('x', [], [])).toBeNull();
    expect(llm.calls).toHaveLength(asked);
  });
});
