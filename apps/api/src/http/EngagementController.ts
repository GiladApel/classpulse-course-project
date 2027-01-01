import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { SessionService } from '../attendance/SessionService.js';
import type { ConfusionMeter } from '../engagement/ConfusionMeter.js';
import type { FeedbackService } from '../engagement/FeedbackService.js';
import type { FeedService } from '../engagement/FeedService.js';
import { FEEDBACK_RATINGS, type FeedPost, type Participant } from '../engagement/types.js';
import type { UserIdentity } from '../infra/pb/pbClient.js';
import { ConflictError } from '../shared/errors.js';
import { type AppEnv } from './auth.js';
import { created, createRouter, Id, json, lecturer, ok, optionalText, signedIn, text } from './contract.js';
import * as S from './schemas.js';

const PostBody = z.object({ text: text(500), anonymous: z.boolean().default(false) });

/** Never exposes the author of a post. */
export const postDto = (p: FeedPost) => ({
  id: p.id,
  courseId: p.courseId,
  sessionId: p.sessionId ?? null,
  displayName: p.displayName,
  anonymous: p.anonymous,
  text: p.text,
  votes: p.votes,
  answered: p.answered,
  answer: p.answer,
  postedAt: p.postedAt.toISOString(),
});

export function participant(user: UserIdentity): Participant {
  if (!user.studentNumber) throw new ConflictError('ONBOARDING_REQUIRED', 'Student ID missing');
  return { id: user.id, studentNumber: user.studentNumber, name: user.name };
}

export class EngagementController {
  constructor(
    private readonly sessions: SessionService,
    private readonly confusion: ConfusionMeter,
    private readonly feed: FeedService,
    private readonly feedback: FeedbackService,
  ) {}

  routes(): OpenAPIHono<AppEnv> {
    const app = createRouter();

    app.openapi(
      createRoute({
        method: 'post',
        path: '/sessions/{id}/lost',
        ...signedIn,
        tags: ['Live class'],
        summary: '"I\'m lost" (the optional note is a separate anonymous post)',
        request: { params: Id },
        responses: ok(S.LostOutcome),
      }),
      async (c) => {
        const session = await this.sessions.get(c.req.param('id'));
        return c.json(await this.confusion.record(session, participant(c.get('user'))), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'get',
        path: '/sessions/{id}/confusion',
        ...lecturer,
        tags: ['Live class'],
        summary: 'Confusion level',
        request: { params: Id },
        responses: ok(S.Confusion),
      }),
      async (c) => {
        const session = await this.sessions.getOwned(c.req.param('id'), c.get('user').id);
        return c.json(await this.confusion.level(session.id), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/sessions/{id}/posts',
        ...signedIn,
        tags: ['Live class'],
        summary: 'Ask in a live lesson',
        request: { params: Id, body: json(PostBody) },
        responses: created(S.Post),
      }),
      async (c) => {
        const session = await this.sessions.get(c.req.param('id'));
        const b = c.req.valid('json');
        return c.json(postDto(await this.feed.post(session, participant(c.get('user')), b.text, b.anonymous)), 201);
      },
    );

    // The course forum: any course member, during or between lessons.
    app.openapi(
      createRoute({
        method: 'post',
        path: '/courses/{id}/posts',
        ...signedIn,
        tags: ['Live class'],
        summary: 'Ask in the course forum',
        request: { params: Id, body: json(PostBody) },
        responses: created(S.Post),
      }),
      async (c) => {
        const course = await this.sessions.getCourse(c.req.param('id'));
        const b = c.req.valid('json');
        return c.json(postDto(await this.feed.postToCourse(course, participant(c.get('user')), b.text, b.anonymous)), 201);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/posts/{id}/votes',
        ...signedIn,
        tags: ['Live class'],
        summary: 'Upvote',
        request: { params: Id },
        responses: created(S.Done),
      }),
      async (c) => {
        await this.feed.upvote(c.req.param('id'), participant(c.get('user')));
        return c.json({ ok: true }, 201);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/posts/{id}/answered',
        ...lecturer,
        tags: ['Live class'],
        summary: 'Mark answered',
        request: { params: Id, body: json(z.object({ answered: z.boolean() })) },
        responses: ok(S.Post),
      }),
      async (c) => {
        const post = await this.feed.get(c.req.param('id'));
        await this.sessions.getOwnedCourse(post.courseId, c.get('user').id);
        const b = c.req.valid('json');
        return c.json(postDto(await this.feed.markAnswered(post.id, b.answered)), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/posts/{id}/answer',
        ...lecturer,
        tags: ['Live class'],
        summary: 'Write an answer',
        request: { params: Id, body: json(z.object({ text: optionalText(2000) })) },
        responses: ok(S.Post),
      }),
      async (c) => {
        const post = await this.feed.get(c.req.param('id'));
        await this.sessions.getOwnedCourse(post.courseId, c.get('user').id);
        const b = c.req.valid('json');
        return c.json(postDto(await this.feed.answer(post.id, b.text)), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'get',
        path: '/sessions/{id}/feedback/status',
        ...signedIn,
        tags: ['Live class'],
        summary: 'Can I comment',
        request: { params: Id },
        responses: ok(S.FeedbackStatus),
      }),
      async (c) => {
        const session = await this.sessions.get(c.req.param('id'));
        const s = await this.feedback.status(session, participant(c.get('user')));
        return c.json({ ...s, closesAt: s.closesAt?.toISOString() ?? null }, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/sessions/{id}/feedback',
        ...signedIn,
        tags: ['Live class'],
        summary: 'Anonymous comment',
        request: { params: Id, body: json(z.object({ rating: z.enum(FEEDBACK_RATINGS), comment: optionalText(1000) })) },
        responses: created(S.Done),
      }),
      async (c) => {
        const session = await this.sessions.get(c.req.param('id'));
        const b = c.req.valid('json');
        await this.feedback.submit(session, participant(c.get('user')), b.rating, b.comment);
        return c.json({ ok: true }, 201);
      },
    );

    app.openapi(
      createRoute({
        method: 'get',
        path: '/sessions/{id}/feedback',
        ...lecturer,
        tags: ['Live class'],
        summary: 'Aggregate (from 3 answers)',
        request: { params: Id },
        responses: ok(S.FeedbackSummary),
      }),
      async (c) => {
        const session = await this.sessions.getOwned(c.req.param('id'), c.get('user').id);
        return c.json(await this.feedback.summary(session.id), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/sessions/{id}/themes',
        ...lecturer,
        tags: ['Live class'],
        summary: 'AI grouping of open questions',
        request: { params: Id },
        responses: ok(S.Themes),
      }),
      async (c) => {
        const session = await this.sessions.getOwned(c.req.param('id'), c.get('user').id);
        return c.json({ themes: await this.feed.clusterOpen(session.id) }, 200);
      },
    );

    return app;
  }
}
