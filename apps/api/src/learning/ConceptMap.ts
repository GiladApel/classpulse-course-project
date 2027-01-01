import { createHash } from 'node:crypto';
import type { ConceptTagger } from '../ai/ConceptTagger.js';
import { LLMBusyError } from '../ai/LLMProvider.js';
import type { SessionRepository } from '../attendance/repositories.js';
import type { RecordingRepository } from '../content/repositories.js';
import type { MaterialWatcher } from '../copilot/CourseLibrary.js';
import type { BackgroundQueue } from '../infra/BackgroundQueue.js';
import type { Clock } from '../infra/Clock.js';
import { KeyedLock } from '../infra/KeyedLock.js';
import { ConflictError, DomainError, NotFoundError } from '../shared/errors.js';
import type { CourseQuestions } from './CourseQuestions.js';
import type { ConceptRepository, ConceptTagRepository } from './repositories.js';
import type { Concept, ConceptTag, TaggableItem, TagSource } from './types.js';

/** Told when something outside a lesson changed what a course's students answer (a homework's rubric). */
export interface CourseWatcher {
  courseChanged(courseId: string): void;
}

export interface TaggedItem extends TaggableItem {
  conceptIds: string[];
  /** null until it is tagged. */
  source: TagSource | null;
}

const TAG_BATCH = 30;
/** After a failed sync, reads leave the model alone for this long; a change to the course tries at once. */
const RETRY_MS = 10 * 60_000;
/** A lecturer who accepts proposals one by one gets one matching of the questions, this long after the last one. */
const ACCEPTING_MS = 60_000;

/** The same term written with other spaces, letter case or punctuation is the same concept. */
export const conceptKey = (term: string): string =>
  term
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim()
    .slice(0, 120);

const hash = (text: string) => createHash('sha1').update(text).digest('hex').slice(0, 16);

/**
 * A course's concepts, and which of them each question exercises (F12). The AI proposes both; the lecturer's word is
 * final: a removed concept does not return, and a tag the lecturer set is never replaced.
 */
export class ConceptMap implements MaterialWatcher, CourseWatcher {
  /** Courses with nothing left to do. A course that changed, or whose last sync failed, is not here. */
  private readonly upToDate = new Set<string>();
  private readonly waiting = new Set<string>();
  private readonly revisions = new Map<string, number>();
  /** Reads start no sync before this time. */
  private readonly holdUntil = new Map<string, number>();
  /** By course: a tag is read and saved as one step, so the AI cannot write over the lecturer. */
  private readonly tagging = new KeyedLock();

  constructor(
    private readonly concepts: ConceptRepository,
    private readonly tags: ConceptTagRepository,
    private readonly questions: Pick<CourseQuestions, 'of'>,
    private readonly recordings: Pick<RecordingRepository, 'listBySessions'>,
    private readonly sessions: Pick<SessionRepository, 'get' | 'listByCourse'>,
    private readonly tagger: Pick<ConceptTagger, 'tag'>,
    private readonly queue: BackgroundQueue,
    private readonly clock: Clock,
  ) {}

  lessonChanged(sessionId: string): void {
    this.queue.add(`concepts of lesson ${sessionId}`, async () => {
      const lesson = await this.sessions.get(sessionId);
      if (lesson) this.courseChanged(lesson.courseId);
    });
  }

  courseChanged(courseId: string): void {
    this.upToDate.delete(courseId);
    this.holdUntil.delete(courseId);
    this.touch(courseId);
    this.ensure(courseId);
  }

  /** Brings the course up to date in the background, unless it already is. Called on reads, so a failed sync is tried again. */
  ensure(courseId: string): void {
    if (this.upToDate.has(courseId) || this.waiting.has(courseId)) return;
    if (this.clock.now().getTime() < (this.holdUntil.get(courseId) ?? 0)) return;
    this.waiting.add(courseId);
    this.queue.add(`concepts ${courseId}`, async () => {
      this.waiting.delete(courseId);
      // First, so that a change during the sync takes it back.
      this.upToDate.add(courseId);
      try {
        await this.sync(courseId);
      } catch (e) {
        this.upToDate.delete(courseId);
        this.hold(courseId, RETRY_MS);
        if (!(e instanceof LLMBusyError)) throw e;
      } finally {
        this.touch(courseId);
      }
    });
  }

  /** Grows with every change, so a reader knows when what it computed is stale. */
  revision(courseId: string): number {
    return this.revisions.get(courseId) ?? 0;
  }

  async sync(courseId: string): Promise<void> {
    await this.propose(courseId);
    await this.tagItems(courseId);
  }

  /** Concepts of the published summaries become proposals, in the order they were taught. */
  private async propose(courseId: string): Promise<void> {
    const lessons = (await this.sessions.listByCourse(courseId)).sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
    const published = (await this.recordings.listBySessions(lessons.map((l) => l.id))).filter((r) => r.published && r.summary);
    const existing = await this.concepts.listByCourse(courseId);
    // A renamed concept is known by its new name too.
    const keysOf = (c: Concept) => (c.status === 'removed' ? [c.key] : [c.key, conceptKey(c.name)]);
    const known = new Set(existing.flatMap(keysOf));
    const taught = new Set<string>();
    for (const lesson of lessons) {
      for (const { term, explanation } of published.filter((r) => r.sessionId === lesson.id).flatMap((r) => r.summary!.concepts)) {
        const key = conceptKey(term);
        if (!key || taught.has(key)) continue;
        taught.add(key);
        if (!known.has(key)) await this.concepts.create({ courseId, key, name: term.trim().slice(0, 200), explanation: explanation.slice(0, 2000), status: 'proposed', sessionId: lesson.id });
      }
    }
    // A proposal nobody decided on goes with its summary.
    for (const c of existing) if (c.status === 'proposed' && !keysOf(c).some((key) => taught.has(key))) await this.concepts.delete(c.id);
  }

  private async tagItems(courseId: string): Promise<void> {
    const accepted = (await this.concepts.listByCourse(courseId)).filter((c) => c.status === 'accepted');
    const items = await this.questions.of(courseId);
    const stored = await this.tagsByItem(courseId);
    const keys = new Set(items.map((i) => i.key));
    for (const tag of stored.values()) if (!keys.has(tag.item)) await this.tags.delete(tag.id);
    if (accepted.length === 0) return;

    const offered = accepted.map((c) => c.id);
    const settled = (item: TaggableItem) => {
      const tag = stored.get(item.key);
      if (!tag || tag.textHash !== hash(item.text)) return false;
      return tag.source === 'lecturer' || offered.every((id) => tag.offered.includes(id));
    };
    const open = items.filter((i) => !settled(i));
    for (let i = 0; i < open.length; i += TAG_BATCH) {
      const batch = open.slice(i, i + TAG_BATCH);
      const chosen = await this.tagger.tag(batch, accepted);
      await this.tagging.run(courseId, async () => {
        // Read again: the lecturer may have tagged one of these while the model was working.
        const now = await this.tagsByItem(courseId);
        for (const item of batch) {
          const tag = now.get(item.key);
          if (tag?.source === 'lecturer' && tag.textHash === hash(item.text)) continue;
          await this.save(tag, { courseId, item: item.key, conceptIds: chosen.get(item.key) ?? [], source: 'ai', textHash: hash(item.text), offered });
        }
      });
    }
  }

  private async tagsByItem(courseId: string): Promise<Map<string, ConceptTag>> {
    return new Map((await this.tags.listByCourse(courseId)).map((t) => [t.item, t]));
  }

  private async save(existing: ConceptTag | undefined, data: Omit<ConceptTag, 'id'>): Promise<void> {
    await (existing ? this.tags.update(existing.id, data) : this.tags.create(data));
  }

  /** The concepts the lecturer has not removed: the accepted ones, and the proposals waiting for a decision. */
  async list(courseId: string): Promise<Concept[]> {
    return (await this.concepts.listByCourse(courseId)).filter((c) => c.status !== 'removed').sort((a, b) => a.name.localeCompare(b.name, 'he'));
  }

  /** Every question of the course with its accepted concepts. */
  async items(courseId: string): Promise<TaggedItem[]> {
    const [items, tags, concepts] = await Promise.all([this.questions.of(courseId), this.tagsByItem(courseId), this.list(courseId)]);
    const accepted = new Set(concepts.filter((c) => c.status === 'accepted').map((c) => c.id));
    return items.map((item) => {
      const tag = tags.get(item.key);
      return { ...item, conceptIds: tag?.conceptIds.filter((id) => accepted.has(id)) ?? [], source: tag?.source ?? null };
    });
  }

  /**
   * Accepts these proposals, or all of them. Every new concept sends the questions to the model again, so while others
   * still wait for a decision the questions are matched on a visit a minute later, once for all of them.
   */
  async accept(courseId: string, ids?: string[]): Promise<void> {
    const waiting = (await this.list(courseId)).filter((c) => c.status === 'proposed');
    const chosen = waiting.filter((c) => !ids || ids.includes(c.id));
    for (const c of chosen) await this.concepts.update(c.id, { status: 'accepted' });
    if (chosen.length === 0) return;
    if (chosen.length === waiting.length) return this.courseChanged(courseId);
    this.upToDate.delete(courseId);
    this.hold(courseId, ACCEPTING_MS);
    this.touch(courseId);
  }

  async rename(concept: Concept, name: string): Promise<Concept> {
    if (!conceptKey(name)) throw new DomainError('INVALID_CONCEPT', 'חסר שם למושג');
    const same = (await this.list(concept.courseId)).some((c) => c.id !== concept.id && conceptKey(c.name) === conceptKey(name));
    if (same) throw new ConflictError('CONCEPT_EXISTS', 'כבר יש בקורס מושג בשם הזה');
    const renamed = await this.concepts.update(concept.id, { name: name.trim() });
    this.touch(concept.courseId);
    return renamed;
  }

  /** The row stays, so the next summary that mentions the concept does not bring it back. */
  async remove(concept: Concept): Promise<void> {
    await this.concepts.update(concept.id, { status: 'removed' });
    this.touch(concept.courseId);
  }

  async setTags(courseId: string, item: string, conceptIds: string[]): Promise<void> {
    const question = (await this.questions.of(courseId)).find((i) => i.key === item);
    if (!question) throw new NotFoundError('Question');
    const accepted = new Set((await this.list(courseId)).filter((c) => c.status === 'accepted').map((c) => c.id));
    if (conceptIds.some((id) => !accepted.has(id))) throw new DomainError('INVALID_CONCEPT', 'המושג לא ברשימת המושגים של הקורס');
    await this.tagging.run(courseId, async () => {
      const existing = (await this.tagsByItem(courseId)).get(item);
      await this.save(existing, { courseId, item, conceptIds: [...new Set(conceptIds)], source: 'lecturer', textHash: hash(question.text), offered: [...accepted] });
    });
    this.touch(courseId);
  }

  async get(id: string): Promise<Concept> {
    const concept = await this.concepts.get(id);
    if (!concept || concept.status === 'removed') throw new NotFoundError('Concept');
    return concept;
  }

  /** Resolves when the work queued so far is done (tests). */
  async idle(): Promise<void> {
    // A lesson's change queues its course's sync.
    await this.queue.idle();
    await this.queue.idle();
  }

  private hold(courseId: string, ms: number): void {
    this.holdUntil.set(courseId, this.clock.now().getTime() + ms);
  }

  /** What was computed from the course's concepts and questions is stale. */
  touch(courseId: string): void {
    this.revisions.set(courseId, this.revision(courseId) + 1);
  }
}
