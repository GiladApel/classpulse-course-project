import type { GuardedHomework } from '../ai/HomeworkGuard.js';
import type { AssignmentRepository, SubmissionRepository } from '../content/repositories.js';
import type { TextExtractor } from '../content/TextExtractor.js';
import type { Assignment } from '../content/types.js';
import type { Clock } from '../infra/Clock.js';

/** A late hand-in is accepted, so homework stays protected this long after its due date for a student who has not handed in. */
export const LATE_DAYS = 14;
const MAX_TEXT = 6000;

/** Which homework the Copilot must not solve for a student right now, and what it asks for (FR-CP-04). */
export class OpenHomework {
  private readonly texts = new Map<string, string>();

  constructor(
    private readonly assignments: Pick<AssignmentRepository, 'listDueAfter' | 'getFile'>,
    private readonly submissions: Pick<SubmissionRepository, 'findByAssignmentAndStudent'>,
    private readonly extractor: Pick<TextExtractor, 'pages'>,
    private readonly clock: Clock,
  ) {}

  /** `studentNumber` is null for the lecturer, who sees what a student would get before the due date. */
  async of(courseId: string, studentNumber: string | null): Promise<GuardedHomework[]> {
    const now = this.clock.now();
    const recent = await this.assignments.listDueAfter(courseId, new Date(now.getTime() - LATE_DAYS * 24 * 3600_000));
    const open = await Promise.all(
      recent.map(async (a) => {
        if (!a.dueAt || a.dueAt > now) return true;
        return studentNumber !== null && !(await this.submissions.findByAssignmentAndStudent(a.id, studentNumber))?.handedInAt;
      }),
    );
    return Promise.all(recent.filter((_, i) => open[i]).map(async (a) => ({ id: a.id, title: a.title, sections: await this.sections(a) })));
  }

  /** Students can read the homework before its rubric is ready, or when building it failed: then its own text is what is protected. */
  private async sections(a: Assignment): Promise<GuardedHomework['sections']> {
    if (a.outline) return a.outline.questions.flatMap((q) => q.sections.map((s) => ({ id: s.id, text: `${q.title}: ${s.asked}` })));
    return [{ id: 'all', text: await this.text(a.id) }];
  }

  private async text(id: string): Promise<string> {
    const known = this.texts.get(id);
    if (known !== undefined) return known;
    const pages = await this.extractor.pages({ data: await this.assignments.getFile(id), filename: 'homework.pdf', mimeType: 'application/pdf' });
    const text = pages.join(' ').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
    this.texts.set(id, text);
    return text;
  }
}
