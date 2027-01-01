import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { SessionService } from '../attendance/SessionService.js';
import { PollService } from '../engagement/PollService.js';
import type { Poll } from '../engagement/types.js';
import { type AppEnv, requireLecturer } from './auth.js';
import { created, createRouter, emptyBodyAllowed, file, form, Id, json, ok, signedIn, staff, staffAi, text } from './contract.js';
import { participant } from './EngagementController.js';
import { ValidationError } from './errors.js';
import * as S from './schemas.js';

const MAX_SLIDE_BYTES = 10 * 1024 * 1024;

/** For the lecturer: includes the correct answer, which students only see after close. */
export const pollDto = (p: Poll) => ({
  id: p.id,
  sessionId: p.sessionId,
  question: p.question,
  options: p.options,
  correctIndex: p.correctIndex,
  status: p.status,
  source: p.source,
  results: p.results,
  closesAt: p.closesAt?.toISOString() ?? null,
});

const durationSec = z.number().min(1).max(100_000).nullish();
const PollBody = z.object({
  question: text(300),
  options: z.array(z.string().max(120)),
  correctIndex: z.number().min(0).max(5).nullish(),
  source: z.enum(['manual', 'ai']).default('manual'),
  /** Launches the poll at once. */
  open: z.boolean().optional(),
  durationSec,
});

export class PollController {
  constructor(
    private readonly polls: PollService,
    private readonly sessions: SessionService,
  ) {}

  routes(): OpenAPIHono<AppEnv> {
    const app = createRouter();

    // Multipart: "slide" (image).
    app.openapi(
      createRoute({
        method: 'post',
        path: '/polls/drafts',
        ...staffAi,
        tags: ['Polls'],
        summary: '3 AI drafts from a slide',
        request: { body: form({ slide: file('An image of the slide, up to 10 MB') }, 'slide') },
        responses: ok(S.PollDrafts),
      }),
      async (c) => {
        const slide = (await c.req.parseBody()).slide;
        if (!(slide instanceof File)) throw new ValidationError('slide image is required');
        if (slide.size > MAX_SLIDE_BYTES) throw new ValidationError('slide is larger than 10 MB');
        if (!slide.type.startsWith('image/')) throw new ValidationError('slide must be an image');
        return c.json({ drafts: await this.polls.draftFromSlide({ mimeType: slide.type, data: Buffer.from(await slide.arrayBuffer()) }) }, 200);
      },
    );

    // {question, options, correctIndex?, source?}; "open: true" launches it at once.
    app.openapi(
      createRoute({
        method: 'post',
        path: '/sessions/{id}/polls',
        ...staff,
        tags: ['Polls'],
        summary: 'Create (and open) a poll',
        request: { params: Id, body: json(PollBody) },
        responses: created(S.Poll),
      }),
      async (c) => {
        const session = await this.sessions.staffSession(c.req.param('id'), c.get('user').id);
        const b = c.req.valid('json');
        PollService.checkDuration(b.durationSec ?? undefined); // before creating, so a bad duration leaves no draft behind
        let poll = await this.polls.create(session, { question: b.question, options: b.options, correctIndex: b.correctIndex ?? null }, b.source);
        if (b.open) poll = await this.polls.open(session, poll.id, b.durationSec ?? undefined);
        return c.json(pollDto(poll), 201);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/polls/{id}/open',
        ...staff,
        middleware: [requireLecturer, emptyBodyAllowed],
        tags: ['Polls'],
        summary: 'Open a draft',
        request: { params: Id, body: { content: { 'application/json': { schema: z.object({ durationSec }) } } } },
        responses: ok(S.Poll),
      }),
      async (c) => {
        const poll = await this.polls.get(c.req.param('id'));
        const session = await this.sessions.staffSession(poll.sessionId, c.get('user').id);
        return c.json(pollDto(await this.polls.open(session, poll.id, c.req.valid('json').durationSec ?? undefined)), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/polls/{id}/close',
        ...staff,
        tags: ['Polls'],
        summary: 'Close and reveal',
        request: { params: Id },
        responses: ok(S.PollResults),
      }),
      async (c) => {
        const poll = await this.polls.get(c.req.param('id'));
        await this.sessions.staffSession(poll.sessionId, c.get('user').id);
        return c.json(await this.polls.close(poll.id), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/polls/{id}/votes',
        ...signedIn,
        tags: ['Polls'],
        summary: 'Vote',
        request: { params: Id, body: json(z.object({ optionIndex: z.number().min(0).max(5) })) },
        responses: created(S.Done),
      }),
      async (c) => {
        const b = c.req.valid('json');
        await this.polls.vote(c.req.param('id'), participant(c.get('user')), b.optionIndex);
        return c.json({ ok: true }, 201);
      },
    );

    return app;
  }
}
