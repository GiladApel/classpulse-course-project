import type { QuizDrafter } from '../ai/QuizDrafter.js';
import type { SessionRepository } from '../attendance/repositories.js';
import type { RetrievalService } from '../copilot/CourseLibrary.js';
import type { PollRepository } from '../engagement/repositories.js';
import type { Clock } from '../infra/Clock.js';
import { dayOf } from '../infra/israelTime.js';
import type { ConceptMap } from '../learning/ConceptMap.js';
import { CourseCache } from '../learning/CourseCache.js';
import { type Concept, itemKey } from '../learning/types.js';
import { ConflictError, DomainError, NotFoundError } from '../shared/errors.js';
import type { QuizQuestionRepository } from './repositories.js';
import type { PracticeItem, QuizDraft, QuizQuestion } from './types.js';

const PASSAGES = 6;
const POOL_FRESH_MS = 10 * 60_000;
/** Each request for drafts is a model call, and the whole installation shares the day's quota. */
const DRAFTS_A_DAY = 30;

/** The questions a course can be practised with (FR-AP-02): the lecturer's bank, and the closed polls. */
export class QuizBank {
  private readonly pool: CourseCache<PracticeItem[]>;
  /** Requests for drafts per course on `draftDay`; a restart forgets them. */
  private readonly drafted = new Map<string, number>();
  private draftDay = '';

  constructor(
    private readonly questions: QuizQuestionRepository,
    private readonly concepts: Pick<ConceptMap, 'list' | 'items' | 'revision' | 'touch'>,
    private readonly sessions: Pick<SessionRepository, 'listByCourse'>,
    private readonly polls: Pick<PollRepository, 'listBySession'>,
    private readonly library: RetrievalService,
    private readonly drafter: Pick<QuizDrafter, 'draft'>,
    private readonly clock: Clock,
  ) {
    this.pool = new CourseCache((courseId) => this.collect(courseId), (courseId) => concepts.revision(courseId), POOL_FRESH_MS, clock);
  }

  async ofConcept(concept: Concept): Promise<QuizQuestion[]> {
    return (await this.questions.listByCourse(concept.courseId)).filter((q) => q.conceptId === concept.id).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  /** AI drafts for one concept; nothing is saved until the lecturer publishes the ones they want. */
  async draft(concept: Concept): Promise<QuizDraft[]> {
    requireAccepted(concept);
    const passages = await this.library.search(concept.courseId, `${concept.name} ${concept.explanation}`.slice(0, 500), PASSAGES);
    if (passages.length === 0) throw new ConflictError('NO_MATERIAL', 'עוד אין בקורס חומר שפורסם, ולכן אין ממה לכתוב שאלות');
    this.countDraft(concept.courseId);
    return this.drafter.draft(concept, passages, (await this.ofConcept(concept)).map((q) => q.question));
  }

  async publish(concept: Concept, draft: QuizDraft): Promise<QuizQuestion> {
    requireAccepted(concept);
    const question = draft.question.trim();
    const options = draft.options.map((o) => o.trim());
    if (!question || options.length < 2 || options.some((o) => !o)) throw new DomainError('INVALID_QUESTION', 'חסרה שאלה או תשובה');
    if (new Set(options).size !== options.length) throw new DomainError('INVALID_QUESTION', 'יש שתי תשובות זהות');
    if (draft.correctIndex < 0 || draft.correctIndex >= options.length) throw new DomainError('INVALID_QUESTION', 'לא סומנה התשובה הנכונה');
    const created = await this.questions.create({ courseId: concept.courseId, conceptId: concept.id, question, options, correctIndex: draft.correctIndex, explanation: draft.explanation.trim(), createdAt: this.clock.now() });
    this.concepts.touch(concept.courseId);
    return created;
  }

  async get(id: string): Promise<QuizQuestion> {
    const q = await this.questions.get(id);
    if (!q) throw new NotFoundError('Question');
    return q;
  }

  async remove(question: QuizQuestion): Promise<void> {
    await this.questions.delete(question.id);
    this.concepts.touch(question.courseId);
  }

  /** Everything a student of the course can practise now, kept until the course's questions change. */
  practicable(courseId: string): Promise<PracticeItem[]> {
    return this.pool.get(courseId);
  }

  private countDraft(courseId: string): void {
    const today = dayOf(this.clock.now());
    if (today !== this.draftDay) this.drafted.clear();
    this.draftDay = today;
    const count = this.drafted.get(courseId) ?? 0;
    if (count >= DRAFTS_A_DAY) throw new ConflictError('DRAFT_LIMIT', 'נגמרו ההצעות להיום בקורס הזה. אפשר להמשיך מחר.');
    this.drafted.set(courseId, count + 1);
  }

  private async collect(courseId: string): Promise<PracticeItem[]> {
    const [concepts, tagged, bank, lessons] = await Promise.all([this.concepts.list(courseId), this.concepts.items(courseId), this.questions.listByCourse(courseId), this.sessions.listByCourse(courseId)]);
    const accepted = new Set(concepts.filter((c) => c.status === 'accepted').map((c) => c.id));
    const conceptsOf = new Map(tagged.map((t) => [t.key, t.conceptIds]));
    const items = bank
      .filter((q) => accepted.has(q.conceptId))
      .map((q): PracticeItem => ({ key: itemKey.quiz(q.id), question: q.question, options: q.options, correctIndex: q.correctIndex, explanation: q.explanation, conceptIds: [q.conceptId] }));
    for (const { id } of lessons) {
      for (const p of await this.polls.listBySession(id)) {
        if (p.status !== 'closed' || p.correctIndex === null) continue;
        const key = itemKey.poll(p.id);
        items.push({ key, question: p.question, options: p.options, correctIndex: p.correctIndex, explanation: '', conceptIds: conceptsOf.get(key) ?? [] });
      }
    }
    return items;
  }
}

function requireAccepted(concept: Concept): void {
  if (concept.status !== 'accepted') throw new ConflictError('CONCEPT_NOT_ACCEPTED', 'קודם צריך לאשר את המושג');
}
