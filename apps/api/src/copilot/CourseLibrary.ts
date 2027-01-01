import type { SessionRepository } from '../attendance/repositories.js';
import type { EmbeddingProvider } from '../ai/EmbeddingProvider.js';
import { LLMBusyError } from '../ai/LLMProvider.js';
import type { BackgroundQueue } from '../infra/BackgroundQueue.js';
import { CourseIndex } from './CourseIndex.js';
import type { PassageRepository, PublishedMaterial } from './repositories.js';
import type { Passage, PassageDraft } from './types.js';

/** Finds the passages of a course that may answer a question. */
export interface RetrievalService {
  search(courseId: string, question: string, limit: number): Promise<Passage[]>;
}

/** Told when a lesson's published material changed. */
export interface MaterialWatcher {
  lessonChanged(sessionId: string): void;
}

/** Vectors are saved after each batch, so a long course keeps its progress when the embedding quota runs out. */
const EMBED_BATCH = 50;

const sameText = (a: PassageDraft, b: PassageDraft) => a.text === b.text && a.startSec === b.startSec;

/**
 * The searchable copy of a course's published material (ADR-017). `sync` compares what is published now with the stored
 * passages and changes only the difference, so it can run after any change, in any order, and again after a failure.
 */
export class CourseLibrary implements RetrievalService, MaterialWatcher {
  private readonly indexes = new Map<string, Promise<CourseIndex>>();
  private readonly waiting = new Set<string>();
  /** The first sync of each course since the API started: it catches up with changes a restart interrupted. */
  private readonly opened = new Map<string, Promise<void>>();

  constructor(
    private readonly passages: PassageRepository,
    private readonly material: PublishedMaterial,
    private readonly embeddings: EmbeddingProvider,
    private readonly sessions: Pick<SessionRepository, 'get'>,
    private readonly queue: BackgroundQueue,
    /** Gemini's free tier embeds 100 texts a minute (field test T12), so the rest of a long course waits a minute. */
    private readonly retryMs = 60_000,
  ) {}

  /** Syncs the lesson's course in the background; changes that arrive before it starts share one run. */
  lessonChanged(sessionId: string): void {
    if (this.waiting.has(sessionId)) return;
    this.waiting.add(sessionId);
    this.queue.add(`library of lesson ${sessionId}`, async () => {
      this.waiting.delete(sessionId);
      const lesson = await this.sessions.get(sessionId);
      if (lesson) await this.sync(lesson.courseId);
    });
  }

  async sync(courseId: string): Promise<void> {
    const stored = new Map((await this.passages.listByCourse(courseId)).map((p) => [p.key, p]));
    const filesRead = new Set([...stored.values()].flatMap((p) => p.materialId ?? []));
    const { drafts, files } = await this.material.published(courseId, filesRead);
    const wanted = new Map(drafts.map((d) => [d.key, d]));
    // A file is read once: its stored passages stay as long as the file does.
    const keeps = (p: Passage) => {
      if (p.materialId) return files.has(p.materialId);
      const draft = wanted.get(p.key);
      return draft !== undefined && sameText(draft, p);
    };
    const gone = [...stored.values()].filter((p) => !keeps(p));
    for (const p of gone) {
      await this.passages.delete(p.id);
      stored.delete(p.key);
    }
    for (const draft of wanted.values()) {
      if (!stored.has(draft.key)) stored.set(draft.key, await this.passages.create({ ...draft, courseId, vector: [] }));
    }
    this.indexes.delete(courseId);

    // Searchable by keywords from here on; the vectors follow.
    const bare = [...stored.values()].filter((p) => p.vector.length === 0);
    try {
      for (let i = 0; i < bare.length; i += EMBED_BATCH) {
        const batch = bare.slice(i, i + EMBED_BATCH);
        const vectors = await this.embeddings.embed(batch.map((p) => p.text), 'document');
        for (const [j, p] of batch.entries()) await this.passages.saveVector(p.id, vectors[j]);
      }
    } catch (e) {
      if (!(e instanceof LLMBusyError)) throw e;
      setTimeout(() => this.queue.add(`library ${courseId}`, () => this.sync(courseId)), this.retryMs).unref();
    } finally {
      if (bare.length > 0) this.indexes.delete(courseId);
    }
  }

  async search(courseId: string, question: string, limit: number): Promise<Passage[]> {
    const first = this.open(courseId);
    let index = await this.index(courseId);
    if (index.passages.length === 0) {
      // Nothing stored yet: a course from before the Copilot, or one just being indexed.
      await first;
      index = await this.index(courseId);
      if (index.passages.length === 0) return [];
    }
    const [vector] = await this.embeddings.embed([question], 'question').catch((e) => {
      console.warn('Question embedding failed, searching by keywords only:', e instanceof Error ? e.message : e);
      return [[]];
    });
    return index.search(question, vector, limit);
  }

  private open(courseId: string): Promise<void> {
    const known = this.opened.get(courseId);
    if (known) return known;
    const first = new Promise<void>((resolve) => this.queue.add(`library ${courseId}`, () => this.sync(courseId).finally(resolve)));
    this.opened.set(courseId, first);
    return first;
  }

  /** Resolves when the work queued so far is done (tests, shutdown). */
  idle(): Promise<void> {
    return this.queue.idle();
  }

  private index(courseId: string): Promise<CourseIndex> {
    const known = this.indexes.get(courseId);
    if (known) return known;
    const loading = this.passages.listByCourse(courseId).then((list) => new CourseIndex(list));
    this.indexes.set(courseId, loading);
    loading.catch(() => this.indexes.delete(courseId));
    return loading;
  }
}
