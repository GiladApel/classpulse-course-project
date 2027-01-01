import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { CourseService } from '../attendance/CourseService.js';
import type { SessionService } from '../attendance/SessionService.js';
import type { ConceptMap } from '../learning/ConceptMap.js';
import type { CourseInsights } from '../learning/CourseInsights.js';
import type { Concept } from '../learning/types.js';
import { type AppEnv, requireLecturer } from './auth.js';
import { createRouter, emptyBodyAllowed, Id, json, lecturer, ok, signedIn, text } from './contract.js';
import { participant } from './EngagementController.js';
import * as S from './schemas.js';

const Done = z.object({ ok: z.boolean() });

/** The concept map and the early warning: the class for its lecturer, and each student's own map for that student. */
export class LearningController {
  constructor(
    private readonly insights: CourseInsights,
    private readonly concepts: ConceptMap,
    private readonly courses: Pick<CourseService, 'requireMember'>,
    private readonly sessions: Pick<SessionService, 'getCourse' | 'getOwnedCourse'>,
  ) {}

  routes(): OpenAPIHono<AppEnv> {
    const app = createRouter();
    const tags = ['Learning model'];

    app.openapi(
      createRoute({ method: 'get', path: '/attention', ...lecturer, tags, summary: 'How many students may need attention in each of your courses', responses: ok(S.Attention) }),
      async (c) => c.json(await this.insights.attention(c.get('user').id), 200),
    );

    app.openapi(
      createRoute({ method: 'get', path: '/courses/{id}/insights', ...lecturer, tags, summary: 'Who may need attention and why, and how the class knows each concept', request: { params: Id }, responses: ok(S.ClassInsights) }),
      async (c) => {
        const course = await this.sessions.getOwnedCourse(c.req.param('id'), c.get('user').id);
        return c.json(await this.insights.ofClass(course.id), 200);
      },
    );

    app.openapi(
      createRoute({ method: 'get', path: '/courses/{id}/mastery/me', ...signedIn, tags, summary: 'Your own concept map', request: { params: Id }, responses: ok(S.OwnConcepts) }),
      async (c) => {
        const course = await this.sessions.getCourse(c.req.param('id'));
        const { studentNumber } = participant(c.get('user'));
        await this.courses.requireMember(course.id, studentNumber);
        return c.json(await this.insights.ofStudent(course.id, studentNumber), 200);
      },
    );

    app.openapi(
      createRoute({ method: 'get', path: '/courses/{id}/concepts', ...lecturer, tags, summary: "The course's concepts, and the questions that exercise them", request: { params: Id }, responses: ok(S.ConceptList) }),
      async (c) => {
        const course = await this.sessions.getOwnedCourse(c.req.param('id'), c.get('user').id);
        this.concepts.ensure(course.id);
        const [concepts, items] = await Promise.all([this.concepts.list(course.id), this.concepts.items(course.id)]);
        return c.json(
          {
            concepts: concepts.map(({ id, name, explanation, status }) => ({ id, name, explanation, status: status === 'accepted' ? ('accepted' as const) : ('proposed' as const) })),
            items: items.map(({ key, kind, where, text, conceptIds, source }) => ({ key, kind, where, text, conceptIds, source })),
          },
          200,
        );
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/courses/{id}/concepts/accept',
        ...lecturer,
        middleware: [requireLecturer, emptyBodyAllowed],
        tags,
        summary: 'Accept proposed concepts: the ones listed, or all of them',
        request: { params: Id, body: { content: { 'application/json': { schema: z.object({ ids: z.array(z.string()).max(500).optional() }) } } } },
        responses: ok(Done),
      }),
      async (c) => {
        const course = await this.sessions.getOwnedCourse(c.req.param('id'), c.get('user').id);
        await this.concepts.accept(course.id, c.req.valid('json')?.ids);
        return c.json({ ok: true }, 200);
      },
    );

    app.openapi(
      createRoute({ method: 'patch', path: '/concepts/{id}', ...lecturer, tags, summary: 'Rename a concept', request: { params: Id, body: json(z.object({ name: text(200) })) }, responses: ok(Done) }),
      async (c) => {
        await this.concepts.rename(await this.owned(c.req.param('id'), c.get('user').id), c.req.valid('json').name);
        return c.json({ ok: true }, 200);
      },
    );

    app.openapi(
      createRoute({ method: 'delete', path: '/concepts/{id}', ...lecturer, tags, summary: 'Remove a concept; it is not proposed again', request: { params: Id }, responses: ok(Done) }),
      async (c) => {
        await this.concepts.remove(await this.owned(c.req.param('id'), c.get('user').id));
        return c.json({ ok: true }, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'put',
        path: '/courses/{id}/concept-tags',
        ...lecturer,
        tags,
        summary: 'Set the concepts of one question; the AI does not change them again',
        request: { params: Id, body: json(z.object({ item: z.string().min(1).max(80), conceptIds: z.array(z.string()).max(20) })) },
        responses: ok(Done),
      }),
      async (c) => {
        const course = await this.sessions.getOwnedCourse(c.req.param('id'), c.get('user').id);
        const { item, conceptIds } = c.req.valid('json');
        await this.concepts.setTags(course.id, item, conceptIds);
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
