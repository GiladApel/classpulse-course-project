import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import { isStaff } from '../attendance/CourseStaff.js';
import type { SessionService } from '../attendance/SessionService.js';
import type { CourseCopilot } from '../copilot/CourseCopilot.js';
import type { AppEnv } from './auth.js';
import { createRouter, Id, json, ok, signedInAi, staff, text } from './contract.js';
import { participant } from './EngagementController.js';
import * as S from './schemas.js';

/** The Course Copilot: a question from any course member, and the week's topics for the lecturer. */
export class CopilotController {
  constructor(
    private readonly copilot: CourseCopilot,
    private readonly sessions: SessionService,
  ) {}

  routes(): OpenAPIHono<AppEnv> {
    const app = createRouter();

    app.openapi(
      createRoute({
        method: 'post',
        path: '/courses/{id}/copilot',
        ...signedInAi,
        tags: ['Course Copilot'],
        summary: "Ask a question about the course's published material",
        request: {
          params: Id,
          body: json(
            z.object({
              question: text(500),
              earlier: z.array(z.string().trim().max(500)).max(3).default([]).openapi({ description: 'The last questions of this conversation, oldest first, so a follow-up makes sense' }),
            }),
          ),
        },
        responses: ok(S.CopilotAnswer),
      }),
      async (c) => {
        const user = c.get('user');
        const course = await this.sessions.getCourse(c.req.param('id'));
        const { question, earlier } = c.req.valid('json');
        const answer = await this.copilot.ask(course, isStaff(course, user.id) ? null : participant(user), question, earlier);
        return c.json(answer, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'get',
        path: '/courses/{id}/copilot/topics',
        ...staff,
        tags: ['Course Copilot'],
        summary: 'What students asked in the last seven days, in topics, without names',
        request: { params: Id },
        responses: ok(S.WeeklyTopics),
      }),
      async (c) => {
        const course = await this.sessions.staffCourse(c.req.param('id'), c.get('user').id);
        return c.json(await this.copilot.weeklyTopics(course.id), 200);
      },
    );

    return app;
  }
}
