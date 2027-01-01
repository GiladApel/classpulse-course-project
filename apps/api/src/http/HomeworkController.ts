import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import { MAX_NOTES } from '../ai/HomeworkGuideGenerator.js';
import type { SessionService } from '../attendance/SessionService.js';
import type { HomeworkAnalysisService } from '../content/HomeworkAnalysisService.js';
import type { FileInput } from '../content/repositories.js';
import type { Assignment, AssignmentInsights, Submission } from '../content/types.js';
import { ForbiddenError } from '../shared/errors.js';
import { type AppEnv } from './auth.js';
import { accepted, created, createRouter, file, form, Id, json, lecturer, ok, signedIn } from './contract.js';
import { participant } from './EngagementController.js';
import { ValidationError } from './errors.js';
import * as S from './schemas.js';

const solutionForm = form({ files: { type: 'array', items: file('A PDF or a photo'), description: 'One PDF, or up to 10 photos; up to 20 MB together' } }, 'files');

export const MAX_HOMEWORK_BYTES = 20 * 1024 * 1024;
export const MAX_SOLUTION_BYTES = 20 * 1024 * 1024;
export const MAX_SOLUTION_IMAGES = 10;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export const assignmentDto = (a: Assignment) => ({
  id: a.id,
  courseId: a.courseId,
  sessionId: a.sessionId ?? null,
  title: a.title,
  dueAt: a.dueAt?.toISOString() ?? null,
  guideStatus: a.guideStatus,
  guideError: a.guideError,
  outline: a.outline,
});

/** The AI's grade of a hand-in is a draft for the lecturer: a student's own copy leaves it out. */
export const submissionDto = (s: Submission, lecturer = false) => ({
  id: s.id,
  assignmentId: s.assignmentId,
  studentNumber: s.studentNumber,
  studentName: s.studentName,
  status: s.status,
  error: s.error,
  checkCount: s.checkCount,
  report: s.report,
  total: s.total,
  late: s.late,
  submittedAt: s.submittedAt.toISOString(),
  reviewedAt: s.reviewedAt?.toISOString() ?? null,
  handedInAt: s.handedInAt?.toISOString() ?? null,
  files: s.files,
  ...(lecturer ? { finalStatus: s.finalStatus ?? null, finalError: s.finalError, finalReport: s.finalReport, finalTotal: s.finalTotal } : {}),
});

const notesOf = (v: unknown) => {
  const notes = typeof v === 'string' ? v.trim() : '';
  if (notes.length > MAX_NOTES) throw new ValidationError(`ההנחיות ארוכות מ-${MAX_NOTES} תווים`);
  return notes;
};

/** One PDF, or up to MAX_SOLUTION_IMAGES photos of a handwritten solution. */
async function solutionFiles(form: Record<string, unknown>): Promise<FileInput[]> {
  const files = form['files'] ?? [];
  const list = (Array.isArray(files) ? files : [files]).filter((f): f is File => f instanceof File && f.size > 0);
  if (list.length === 0) throw new ValidationError('files are required');
  const pdfs = list.filter((f) => f.type === 'application/pdf');
  const images = list.filter((f) => IMAGE_TYPES.includes(f.type));
  if (pdfs.length + images.length !== list.length) throw new ValidationError('אפשר להעלות PDF או תמונות (JPG, PNG)');
  if (pdfs.length > 1 || (pdfs.length === 1 && images.length > 0)) throw new ValidationError('העלו קובץ PDF אחד, או תמונות');
  if (images.length > MAX_SOLUTION_IMAGES) throw new ValidationError(`עד ${MAX_SOLUTION_IMAGES} תמונות`);
  if (list.reduce((sum, f) => sum + f.size, 0) > MAX_SOLUTION_BYTES) throw new ValidationError('הקבצים גדולים מ-20MB');
  return Promise.all(list.map(toInput));
}

const toInput = async (f: File): Promise<FileInput> => ({ data: Buffer.from(await f.arrayBuffer()), filename: f.name.slice(0, 200), mimeType: f.type });

export class HomeworkController {
  constructor(
    private readonly homework: HomeworkAnalysisService,
    private readonly sessions: SessionService,
  ) {}

  routes(): OpenAPIHono<AppEnv> {
    const app = createRouter();

    // Multipart {title, file (PDF), dueAt?, sessionId?, notes?}: the AI reads the PDF in the background.
    app.openapi(
      createRoute({
        method: 'post',
        path: '/courses/{id}/assignments',
        ...lecturer,
        tags: ['Homework'],
        summary: 'Publish homework',
        request: { params: Id, body: form(
            { file: file('The homework as a PDF, up to 20 MB'), title: { type: 'string' }, dueAt: { type: 'string', format: 'date-time' }, sessionId: { type: 'string' }, notes: { type: 'string' } },
            'file',
            'title',
          ) },
        responses: created(S.Assignment),
      }),
      async (c) => {
        const course = await this.sessions.getOwnedCourse(c.req.param('id'), c.get('user').id);
        const body = await c.req.parseBody();
        const file = body.file;
        if (!(file instanceof File) || file.size === 0) throw new ValidationError('file is required');
        if (file.type !== 'application/pdf') throw new ValidationError('המטלה צריכה להיות קובץ PDF');
        if (file.size > MAX_HOMEWORK_BYTES) throw new ValidationError('הקובץ גדול מ-20MB');
        const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '';
        const dueAt = typeof body.dueAt === 'string' && body.dueAt ? new Date(body.dueAt) : undefined;
        if (dueAt && Number.isNaN(dueAt.getTime())) throw new ValidationError('dueAt must be an ISO date');
        let sessionId: string | undefined;
        if (typeof body.sessionId === 'string' && body.sessionId) {
          const session = await this.sessions.get(body.sessionId);
          if (session.courseId !== course.id) throw new ValidationError('the lesson is not in this course');
          sessionId = session.id;
        }
        const notes = notesOf(body.notes);
        const assignment = await this.homework.publish(course, { title, dueAt, sessionId, notes }, await toInput(file));
        return c.json(assignmentDto(assignment), 201);
      },
    );

    // The whole rubric, with the expected answers and the lecturer's notes: never sent to students.
    app.openapi(
      createRoute({
        method: 'get',
        path: '/assignments/{id}/rubric',
        ...lecturer,
        tags: ['Homework'],
        summary: 'The hidden rubric and notes',
        request: { params: Id },
        responses: ok(S.Rubric),
      }),
      async (c) => {
        const assignment = await this.ownedAssignment(c.req.param('id'), c.get('user').id);
        return c.json(await this.homework.rubric(assignment), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'put',
        path: '/assignments/{id}/rubric',
        ...lecturer,
        tags: ['Homework'],
        summary: 'Rebuild with new notes',
        request: { params: Id, body: json(z.object({ notes: z.string().nullish() })) },
        responses: ok(S.Assignment),
      }),
      async (c) => {
        const assignment = await this.ownedAssignment(c.req.param('id'), c.get('user').id);
        return c.json(assignmentDto(await this.homework.regenerateRubric(assignment, notesOf(c.req.valid('json').notes))), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/assignments/{id}/guide/retry',
        ...lecturer,
        tags: ['Homework'],
        summary: 'Retry a failed rubric',
        request: { params: Id },
        responses: ok(S.Assignment),
      }),
      async (c) => {
        const assignment = await this.ownedAssignment(c.req.param('id'), c.get('user').id);
        return c.json(assignmentDto(await this.homework.retryGuide(assignment)), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'delete',
        path: '/assignments/{id}',
        ...lecturer,
        tags: ['Homework'],
        summary: 'Delete homework',
        request: { params: Id },
        responses: ok(S.Done),
      }),
      async (c) => {
        const assignment = await this.ownedAssignment(c.req.param('id'), c.get('user').id);
        await this.homework.remove(assignment);
        return c.json({ ok: true }, 200);
      },
    );

    // Multipart files[]: a practice check; the files are not kept.
    app.openapi(
      createRoute({
        method: 'post',
        path: '/assignments/{id}/checks',
        ...signedIn,
        tags: ['Homework'],
        summary: 'Feedback check',
        request: { params: Id, body: solutionForm },
        responses: accepted(S.Submission),
      }),
      async (c) => {
        const student = participant(c.get('user'));
        const assignment = await this.homework.getAssignment(c.req.param('id'));
        const submission = await this.homework.check(assignment, student, await solutionFiles(await c.req.parseBody({ all: true })));
        return c.json(submissionDto(submission), 202);
      },
    );

    // Multipart files[]: the final hand-in, kept for the lecturer and graded by the AI in the background.
    app.openapi(
      createRoute({
        method: 'post',
        path: '/assignments/{id}/handin',
        ...signedIn,
        tags: ['Homework'],
        summary: 'Final hand-in',
        request: { params: Id, body: solutionForm },
        responses: accepted(S.Submission),
      }),
      async (c) => {
        const student = participant(c.get('user'));
        const assignment = await this.homework.getAssignment(c.req.param('id'));
        const submission = await this.homework.handIn(assignment, student, await solutionFiles(await c.req.parseBody({ all: true })));
        return c.json(submissionDto(submission), 202);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/submissions/{id}/final/retry',
        ...lecturer,
        tags: ['Homework'],
        summary: 'Retry grading',
        request: { params: Id },
        responses: ok(S.Submission),
      }),
      async (c) => {
        const submission = await this.homework.getSubmission(c.req.param('id'));
        await this.ownedAssignment(submission.assignmentId, c.get('user').id);
        return c.json(submissionDto(await this.homework.retryFinal(submission), true), 200);
      },
    );

    // The lecturer's table: every student's row with the AI's grade of their hand-in.
    app.openapi(
      createRoute({
        method: 'get',
        path: '/assignments/{id}/submissions',
        ...lecturer,
        tags: ['Homework'],
        summary: "All students' checks and hand-ins",
        request: { params: Id },
        responses: ok(z.array(S.Submission)),
      }),
      async (c) => {
        const assignment = await this.ownedAssignment(c.req.param('id'), c.get('user').id);
        return c.json((await this.homework.listSubmissions(assignment.id)).map((s) => submissionDto(s, true)), 200);
      },
    );

    // A student may read only their own submission; the lecturer any submission in their course.
    app.openapi(
      createRoute({
        method: 'get',
        path: '/submissions/{id}',
        ...signedIn,
        tags: ['Homework'],
        summary: 'A check or hand-in',
        request: { params: Id },
        responses: ok(S.SubmissionView),
      }),
      async (c) => {
        const user = c.get('user');
        const submission = await this.homework.getSubmission(c.req.param('id'));
        const lecturer = submission.studentId !== user.id;
        if (lecturer) {
          if (user.role !== 'lecturer') throw new ForbiddenError('Not your submission');
          await this.ownedAssignment(submission.assignmentId, user.id);
        }
        const view = await this.homework.view(submission, { lecturer });
        return c.json({ ...view, submission: submissionDto(view.submission, lecturer) }, 200);
      },
    );

    // Lecturer only: the graded hand-ins with names. Students get no ranking.
    app.openapi(
      createRoute({
        method: 'get',
        path: '/assignments/{id}/chart',
        ...lecturer,
        tags: ['Homework'],
        summary: 'Chart of graded hand-ins',
        request: { params: Id },
        responses: ok(S.Chart),
      }),
      async (c) => {
        const assignment = await this.ownedAssignment(c.req.param('id'), c.get('user').id);
        return c.json(await this.homework.chart(assignment), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/assignments/{id}/insights',
        ...lecturer,
        tags: ['Homework'],
        summary: 'Build common mistakes and similar pairs',
        request: { params: Id },
        responses: ok(S.Insights),
      }),
      async (c) => {
        const assignment = await this.ownedAssignment(c.req.param('id'), c.get('user').id);
        return c.json(await this.lecturerInsights(assignment.id, await this.homework.buildInsights(assignment)), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'get',
        path: '/assignments/{id}/insights',
        ...lecturer,
        tags: ['Homework'],
        summary: 'Read them',
        request: { params: Id },
        responses: ok(S.Insights),
      }),
      async (c) => {
        const assignment = await this.ownedAssignment(c.req.param('id'), c.get('user').id);
        return c.json(await this.lecturerInsights(assignment.id, await this.homework.getInsights(assignment.id)), 200);
      },
    );

    return app;
  }

  private async ownedAssignment(id: string, lecturerId: string): Promise<Assignment> {
    const assignment = await this.homework.getAssignment(id);
    await this.sessions.getOwnedCourse(assignment.courseId, lecturerId);
    return assignment;
  }

  /** Similar pairs name the students so the lecturer can review them by hand; nothing here is ever sent to students. */
  private async lecturerInsights(assignmentId: string, insights: AssignmentInsights | null) {
    if (!insights) return null;
    const byId = new Map((await this.homework.listSubmissions(assignmentId)).map((s) => [s.id, s]));
    const who = (id: string) => ({ submissionId: id, studentName: byId.get(id)?.studentName ?? '?', studentNumber: byId.get(id)?.studentNumber ?? '?' });
    return {
      submissionCount: insights.submissionCount,
      commonMistakes: insights.commonMistakes,
      similarPairs: insights.similarPairs.map((p) => ({ a: who(p.a), b: who(p.b), similarity: p.similarity })),
      builtAt: insights.builtAt.toISOString(),
    };
  }
}
