import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { CourseService } from '../attendance/CourseService.js';
import type { SessionService } from '../attendance/SessionService.js';
import type { ConceptMap } from '../learning/ConceptMap.js';
import type { Concept } from '../learning/types.js';
import type { DailyPractice } from '../practice/DailyPractice.js';
import type { PracticeReminder } from '../practice/PracticeReminder.js';
import type { QuizBank } from '../practice/QuizBank.js';
import type { QuizQuestion } from '../practice/types.js';
import { type AppEnv } from './auth.js';
import { createRouter, created, Id, json, lecturer, ok, optionalText, signedIn, text } from './contract.js';
import { participant } from './EngagementController.js';
import * as S from './schemas.js';

const Done = z.object({ ok: z.boolean() });
const quizDto = ({ id, question, options, correctIndex, explanation }: QuizQuestion) => ({ id, question, options, correctIndex, explanation });

/** Daily practice: each student's questions for today, and the lecturer's bank of questions per concept. */
export class PracticeController {
  constructor(
    private readonly practice: DailyPractice,
    private readonly bank: QuizBank,
    private readonly reminder: PracticeReminder,
    private readonly concepts: Pick<ConceptMap, 'get'>,
    private readonly courses: Pick<CourseService, 'requireMember'>,
    private readonly sessions: Pick<SessionService, 'getCourse' | 'getOwnedCourse'>,
  ) {}

  routes(): OpenAPIHono<AppEnv> {
    const app = createRouter();
    const tags = ['Practice'];

    app.openapi(
      createRoute({ method: 'get', path: '/courses/{id}/daily', ...signedIn, tags, summary: 'Your practice questions for today, without the answers', request: { params: Id }, responses: ok(S.DailyPractice) }),
      async (c) => {
        const course = await this.sessions.getCourse(c.req.param('id'));
        const { studentNumber } = participant(c.get('user'));
        await this.courses.requireMember(course.id, studentNumber);
        const { items, done, nextDay } = await this.practice.today(course.id, studentNumber);
        return c.json({ questions: items.map(({ key, question, options }) => ({ key, question, options })), done, nextDay }, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/courses/{id}/daily',
        ...signedIn,
        tags,
        summary: 'Answer one practice question; the reply marks it',
        request: { params: Id, body: json(z.object({ key: z.string().min(1).max(80), optionIndex: z.number().int().min(0) })) },
        responses: ok(S.PracticeResult),
      }),
      async (c) => {
        const course = await this.sessions.getCourse(c.req.param('id'));
        const student = participant(c.get('user'));
        await this.courses.requireMember(course.id, student.studentNumber);
        const { key, optionIndex } = c.req.valid('json');
        return c.json(await this.practice.answer(course.id, student, key, optionIndex), 200);
      },
    );

    app.openapi(
      createRoute({ method: 'get', path: '/concepts/{id}/quiz', ...lecturer, tags, summary: "A concept's practice questions, with the answers", request: { params: Id }, responses: ok(S.QuizQuestions) }),
      async (c) => c.json((await this.bank.ofConcept(await this.owned(c.req.param('id'), c.get('user').id))).map(quizDto), 200),
    );

    app.openapi(
      createRoute({ method: 'post', path: '/concepts/{id}/quiz/drafts', ...lecturer, tags, summary: "AI drafts of practice questions, from the course's published material; nothing is saved", request: { params: Id }, responses: ok(S.QuizDrafts) }),
      async (c) => c.json({ drafts: await this.bank.draft(await this.owned(c.req.param('id'), c.get('user').id)) }, 200),
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/concepts/{id}/quiz',
        ...lecturer,
        tags,
        summary: 'Publish a practice question',
        request: {
          params: Id,
          body: json(z.object({ question: text(500), options: z.array(text(200)).min(2).max(6), correctIndex: z.number().int().min(0), explanation: optionalText(1000) })),
        },
        responses: created(S.QuizQuestion),
      }),
      async (c) => {
        const concept = await this.owned(c.req.param('id'), c.get('user').id);
        return c.json(quizDto(await this.bank.publish(concept, c.req.valid('json'))), 201);
      },
    );

    app.openapi(
      createRoute({ method: 'delete', path: '/quiz/{id}', ...lecturer, tags, summary: 'Delete a practice question', request: { params: Id }, responses: ok(Done) }),
      async (c) => {
        const question = await this.bank.get(c.req.param('id'));
        await this.sessions.getOwnedCourse(question.courseId, c.get('user').id);
        await this.bank.remove(question);
        return c.json({ ok: true }, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'put',
        path: '/reminders',
        ...signedIn,
        tags,
        summary: 'Turn on practice reminders in this browser',
        request: { body: json(z.object({ endpoint: z.string().url().max(1000), p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) })) },
        responses: ok(Done),
      }),
      async (c) => {
        await this.reminder.subscribe(participant(c.get('user')), c.req.valid('json'));
        return c.json({ ok: true }, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/reminders/status',
        ...signedIn,
        tags,
        summary: 'Whether this browser gets your practice reminders',
        request: { body: json(z.object({ endpoint: z.string().min(1).max(1000) })) },
        responses: ok(z.object({ on: z.boolean() })),
      }),
      async (c) => c.json({ on: await this.reminder.isOn(c.get('user').id, c.req.valid('json').endpoint) }, 200),
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/reminders/off',
        ...signedIn,
        tags,
        summary: 'Turn off practice reminders in this browser',
        request: { body: json(z.object({ endpoint: z.string().min(1).max(1000) })) },
        responses: ok(Done),
      }),
      async (c) => {
        await this.reminder.unsubscribe(c.get('user').id, c.req.valid('json').endpoint);
        return c.json({ ok: true }, 200);
      },
    );

    return app;
  }

  private async owned(conceptId: string, lecturerId: string): Promise<Concept> {
    const concept = await this.concepts.get(conceptId);
    await this.sessions.getOwnedCourse(concept.courseId, lecturerId);
    return concept;
  }
}
