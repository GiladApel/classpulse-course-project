import type { SessionRepository } from '../attendance/repositories.js';
import type { AssignmentRepository, PracticeQuestionRepository } from '../content/repositories.js';
import type { PollRepository } from '../engagement/repositories.js';
import { OPEN_GUESS } from './MasteryEstimator.js';
import { itemKey, type TaggableItem } from './types.js';

/** Everything in a course that a student can answer right or wrong. An opinion poll is not here: it has no right answer. */
export class CourseQuestions {
  constructor(
    private readonly sessions: Pick<SessionRepository, 'listByCourse'>,
    private readonly polls: Pick<PollRepository, 'listBySession'>,
    private readonly practice: Pick<PracticeQuestionRepository, 'listBySession'>,
    private readonly assignments: Pick<AssignmentRepository, 'listByCourse'>,
  ) {}

  async of(courseId: string): Promise<TaggableItem[]> {
    const lessons = await this.sessions.listByCourse(courseId);
    const inLessons: TaggableItem[] = [];
    // Lesson by lesson: a semester is some fifty queries, too many to send at once.
    for (const { id, title } of lessons) {
      const [polls, practice] = await Promise.all([this.polls.listBySession(id), this.practice.listBySession(id)]);
      inLessons.push(
        ...polls
          .filter((p) => p.status === 'closed' && p.correctIndex !== null)
          .map((p): TaggableItem => ({ key: itemKey.poll(p.id), kind: 'poll', where: title, text: `${p.question} (${p.options.join(' / ')})`, guess: 1 / p.options.length })),
        ...practice.map((q): TaggableItem => ({ key: itemKey.practice(q.id), kind: 'practice', where: title, text: q.question, guess: OPEN_GUESS })),
      );
    }
    const sections = (await this.assignments.listByCourse(courseId)).flatMap((a) =>
      (a.outline?.questions ?? []).flatMap((q) =>
        q.sections.map((s): TaggableItem => ({ key: itemKey.section(a.id, s.id), kind: 'homework', where: a.title, text: `${q.title}: ${s.asked}`, guess: OPEN_GUESS })),
      ),
    );
    return [...inLessons, ...sections];
  }
}
