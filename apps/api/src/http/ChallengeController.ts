import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { AttendanceService } from '../attendance/AttendanceService.js';
import type { SessionService } from '../attendance/SessionService.js';
import type { ChallengeManager } from '../challenge/ChallengeManager.js';
import type { ChallengeData, Headcount } from '../challenge/types.js';
import { ConflictError } from '../shared/errors.js';
import { type AppEnv } from './auth.js';
import { created, createRouter, file, form, Id, json, ok, optionalText, signedIn, staff, staffAi } from './contract.js';
import { recordDto } from './dto.js';
import { ValidationError } from './errors.js';
import * as S from './schemas.js';

const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

const headcountDto = (h: Headcount) => ({
  id: h.id,
  peopleCount: h.peopleCount,
  confidence: h.confidence,
  boxes: h.boxes,
  checkinsAtSnap: h.checkinsAtSnap,
});

/** Never includes the challenge secret. */
export const challengeDto = (c: ChallengeData) => ({
  id: c.id,
  sessionId: c.sessionId,
  headcountId: c.headcountId ?? null,
  type: c.type,
  status: c.status,
  startedAt: c.startedAt.toISOString(),
  expiresAt: c.expiresAt.toISOString(),
});

export class ChallengeController {
  constructor(
    private readonly challenges: ChallengeManager,
    private readonly sessions: SessionService,
    private readonly attendance: AttendanceService,
  ) {}

  routes(): OpenAPIHono<AppEnv> {
    const app = createRouter();

    app.openapi(
      createRoute({
        method: 'post',
        path: '/sessions/{id}/headcounts',
        ...staffAi,
        tags: ['Attendance checks'],
        summary: 'Class photo → count and boxes',
        request: { params: Id, body: form({ photo: file('An image, up to 15 MB') }, 'photo') },
        responses: created(S.Headcount),
      }),
      async (c) => {
        const session = await this.sessions.staffSession(c.req.param('id'), c.get('user').id);
        const body = await c.req.parseBody();
        const photo = body.photo;
        if (!(photo instanceof File)) throw new ValidationError('photo file is required');
        if (photo.size > MAX_PHOTO_BYTES) throw new ValidationError('photo is larger than 15 MB');
        if (!photo.type.startsWith('image/')) throw new ValidationError('photo must be an image');
        const result = await this.challenges.snapHeadcount(session, { mimeType: photo.type, data: Buffer.from(await photo.arrayBuffer()) });
        return c.json({ ...result, headcount: headcountDto(result.headcount) }, 201);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/headcounts/{id}/detect',
        ...staffAi,
        tags: ['Attendance checks'],
        summary: 'Run the detection again on the same photo (before a check used it, while the lesson runs)',
        request: { params: Id },
        responses: ok(S.Headcount),
      }),
      async (c) => {
        const headcount = await this.challenges.getHeadcount(c.req.param('id'));
        const session = await this.sessions.staffSession(headcount.sessionId, c.get('user').id);
        const result = await this.challenges.redetect(session, headcount.id);
        return c.json({ ...result, headcount: headcountDto(result.headcount) }, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'put',
        path: '/headcounts/{id}/boxes',
        ...staff,
        tags: ['Attendance checks'],
        summary: 'Replace the person boxes (before a check used the photo)',
        request: { params: Id, body: json(z.object({ boxes: z.array(S.Box) })) },
        responses: ok(S.Headcount),
      }),
      async (c) => {
        const headcount = await this.challenges.getHeadcount(c.req.param('id'));
        const session = await this.sessions.staffSession(headcount.sessionId, c.get('user').id);
        const result = await this.challenges.correctBoxes(session, headcount.id, c.req.valid('json').boxes);
        return c.json({ ...result, headcount: headcountDto(result.headcount) }, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/sessions/{id}/challenges',
        ...staff,
        tags: ['Attendance checks'],
        summary: 'Launch a Visual Ping',
        request: { params: Id, body: json(z.object({ type: z.enum(['visual_ping']), headcountId: optionalText(50), afterClass: z.boolean().optional() })) },
        responses: created(S.Challenge),
      }),
      async (c) => {
        const session = await this.sessions.staffSession(c.req.param('id'), c.get('user').id);
        const b = c.req.valid('json');
        return c.json(challengeDto(await this.challenges.launch(session, b.type, b.headcountId || undefined, { afterClass: b.afterClass === true })), 201);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/challenges/{id}/close',
        ...staff,
        tags: ['Attendance checks'],
        summary: 'Close a challenge early',
        request: { params: Id },
        responses: ok(S.Verdicts),
      }),
      async (c) => {
        const challenge = await this.ownedChallenge(c.req.param('id'), c.get('user').id);
        const verdicts = await this.challenges.close(challenge.id, true);
        return c.json({ verdicts: Object.fromEntries(verdicts) }, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/challenges/{id}/responses',
        ...signedIn,
        tags: ['Attendance checks'],
        summary: 'Tap your seat',
        request: { params: Id, body: json(z.object({ tap: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).optional() })) },
        responses: created(S.Done),
      }),
      async (c) => {
        const user = c.get('user');
        if (!user.studentNumber) throw new ConflictError('ONBOARDING_REQUIRED', 'Student ID missing');
        const b = c.req.valid('json');
        await this.challenges.submitResponse(c.req.param('id'), { id: user.id, studentNumber: user.studentNumber }, { tap: b.tap });
        return c.json({ ok: true }, 201);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/attendance/{id}/confirm',
        ...staff,
        tags: ['Attendance checks'],
        summary: 'Keep a flagged record',
        request: { params: Id },
        responses: ok(S.AttendanceRecord),
      }),
      async (c) => {
        const record = await this.attendance.get(c.req.param('id'));
        await this.sessions.staffSession(record.sessionId, c.get('user').id);
        return c.json(recordDto(await this.attendance.confirm(record.id)), 200);
      },
    );

    return app;
  }

  private async ownedChallenge(challengeId: string, lecturerId: string): Promise<ChallengeData> {
    const challenge = await this.challenges.get(challengeId);
    await this.sessions.staffSession(challenge.sessionId, lecturerId);
    return challenge;
  }
}
