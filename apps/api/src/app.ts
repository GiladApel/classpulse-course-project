import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import { requestId } from 'hono/request-id';
import type { Container } from './container.js';
import { AdminController } from './http/AdminController.js';
import { AttendanceController } from './http/AttendanceController.js';
import { type AppEnv, requireUser } from './http/auth.js';
import { ChallengeController } from './http/ChallengeController.js';
import { CourseController } from './http/CourseController.js';
import { CopilotController } from './http/CopilotController.js';
import { ContentController } from './http/ContentController.js';
import { EngagementController } from './http/EngagementController.js';
import { createRouter, ok, signedIn } from './http/contract.js';
import { DOCS_POLICY, docsPage } from './http/docsPage.js';
import { handleError } from './http/errors.js';
import { HomeworkController } from './http/HomeworkController.js';
import { InstitutionController } from './http/InstitutionController.js';
import { LearningController } from './http/LearningController.js';
import { LectureContentController } from './http/LectureContentController.js';
import { measured, operations, type RequestLog } from './http/operations.js';
import { PollController } from './http/PollController.js';
import { PracticeController } from './http/PracticeController.js';
import { FeatureConfig } from './http/schemas.js';
import { SessionController } from './http/SessionController.js';

/** The OpenAPI 3.1 document, built from the same schemas that check the requests. */
export const openApiDocument = (app: OpenAPIHono<AppEnv>) =>
  app.getOpenAPI31Document({
    openapi: '3.1.0',
    info: { title: 'ClassPulse Campus API', version: '2.0.0', description: 'Sign in through PocketBase, then send its token as `Authorization: Bearer <token>`. The role a route needs (`lecturer`, `assistant` of a course, `head` of a department, or `admin`) is listed with its security; without one, any signed-in user may call it.' },
    servers: [{ url: '/api' }],
  });

export function createApp(c: Container, log?: (r: RequestLog) => void): OpenAPIHono<AppEnv> {
  const app = createRouter();
  app.onError(handleError);
  app.use('*', requestId(), measured(c.metrics, log));
  // Replies are data, never a page: nothing in them runs, even if a browser is made to open one.
  app.use('*', async (ctx, next) => {
    await next();
    ctx.header('X-Content-Type-Options', 'nosniff');
    if (!ctx.res.headers.has('Content-Security-Policy')) ctx.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  });
  app.openapi(createRoute({ method: 'get', path: '/health', tags: ['System'], summary: 'Liveness', responses: ok(z.object({ ok: z.boolean() })) }), (ctx) => ctx.json({ ok: true }, 200));
  // The contract and its page are public: they describe the API and hold no data.
  app.openAPIRegistry.registerComponent('securitySchemes', 'bearer', { type: 'http', scheme: 'bearer', description: 'The PocketBase token of the signed-in user' });
  app.get('/openapi.json', (ctx) => ctx.json(openApiDocument(app)));
  app.get('/docs', (ctx) => ctx.html(docsPage, 200, { 'Content-Security-Policy': DOCS_POLICY }));

  app.route('/', operations(c.metrics));

  const institution = new InstitutionController(c.departments, c.grades, c.calendar, c.courses, c.sessions);
  app.route('/', institution.publicRoutes());

  app.use('*', requireUser(c.resolveUser, (id) => c.staff.assistsAnyCourse(id), c.limits));
  app.openapi(createRoute({ method: 'get', path: '/config', ...signedIn, tags: ['System'], summary: 'What this server offers: export formats and reminders', responses: ok(FeatureConfig) }), (ctx) => ctx.json({ exportFormats: c.exports.formats(), pushKey: c.reminder.publicKey }, 200));
  app.route('/', new AdminController(c.admins, c.departments, c.personalData).routes());
  app.route('/', new CourseController(c.courses, c.sessions, c.linker, c.staff).routes());
  app.route('/', new SessionController(c.sessions, c.attendance, c.exports, c.commentsExport).routes());
  app.route('/', new AttendanceController(c.attendance, c.sessions, c.tokens, c.clock).routes());
  app.route('/', new ChallengeController(c.challenges, c.sessions, c.attendance).routes());
  app.route('/', new EngagementController(c.sessions, c.confusion, c.feed, c.feedback).routes());
  app.route('/', new PollController(c.polls, c.sessions).routes());
  app.route('/', new ContentController(c.recordings, c.sessions).routes());
  app.route('/', new HomeworkController(c.homework, c.sessions).routes());
  app.route('/', new LectureContentController(c.practice, c.materials, c.sessions).routes());
  app.route('/', new CopilotController(c.copilot, c.sessions).routes());
  app.route('/', new LearningController(c.insights, c.concepts, c.courses, c.sessions).routes());
  app.route('/', new PracticeController(c.daily, c.quiz, c.reminder, c.concepts, c.courses, c.sessions).routes());
  app.route('/', institution.routes());
  return app;
}
