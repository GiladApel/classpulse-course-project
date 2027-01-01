import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { SessionService } from '../attendance/SessionService.js';
import type { RecordingPipeline } from '../content/RecordingPipeline.js';
import type { Recording } from '../content/types.js';
import { type AppEnv } from './auth.js';
import { accepted, created, createRouter, file, Id, json, ok, optionalText, staff, staffAi, text } from './contract.js';
import { ValidationError } from './errors.js';
import * as S from './schemas.js';

const RecordingBody = z.object({
  filename: text(200),
  mimeType: optionalText(100),
  sizeBytes: z.number().min(1).max(Number.MAX_SAFE_INTEGER),
  offsetSec: z
    .number()
    .min(-6 * 3600)
    .max(6 * 3600)
    .default(0),
});

/** Below Cloudflare's 100 MB request cap with room to spare. */
export const MAX_CHUNK_BYTES = 50 * 1024 * 1024;

export const recordingDto = (r: Recording) => ({
  id: r.id,
  sessionId: r.sessionId,
  kind: r.kind,
  filename: r.filename,
  sizeBytes: r.sizeBytes,
  offsetSec: r.offsetSec,
  status: r.status,
  error: r.error,
  summary: r.summary,
  published: r.published,
});

/** Lecture recordings: chunked upload → background summary → timeline → publish. Lecturer-only. */
export class ContentController {
  constructor(
    private readonly recordings: RecordingPipeline,
    private readonly sessions: SessionService,
  ) {}

  routes(): OpenAPIHono<AppEnv> {
    const app = createRouter();

    app.openapi(
      createRoute({
        method: 'post',
        path: '/sessions/{id}/recordings',
        ...staff,
        tags: ['Recordings'],
        summary: 'Start a recording or transcript upload',
        request: { params: Id, body: json(RecordingBody) },
        responses: created(S.StartedRecording),
      }),
      async (c) => {
        const session = await this.sessions.staffSession(c.req.param('id'), c.get('user').id);
        const b = c.req.valid('json');
        const recording = await this.recordings.start(session, b);
        return c.json({ ...recordingDto(recording), chunkBytes: MAX_CHUNK_BYTES }, 201);
      },
    );

    // Raw bytes (not multipart) so a 50 MB chunk is one buffer; ?offset= is the chunk's first byte.
    app.openapi(
      createRoute({
        method: 'put',
        path: '/recordings/{id}/data',
        ...staff,
        tags: ['Recordings'],
        summary: 'Upload a 50 MB chunk',
        request: { params: Id, query: z.object({ offset: z.coerce.number().int().min(0).openapi({ param: { name: 'offset', in: 'query', required: true } }) }), body: { required: true, content: { 'application/octet-stream': { schema: file('One chunk, up to 50 MB') } } } },
        responses: ok(S.Received),
      }),
      async (c) => {
        const recording = await this.owned(c.req.param('id'), c.get('user').id);
        const { offset } = c.req.valid('query');
        const length = Number(c.req.header('content-length') ?? 0);
        if (length > MAX_CHUNK_BYTES) throw new ValidationError('chunk is larger than 50 MB');
        const data = Buffer.from(await c.req.arrayBuffer());
        if (data.length === 0 || data.length > MAX_CHUNK_BYTES) throw new ValidationError('chunk must be 1 byte to 50 MB');
        return c.json({ received: await this.recordings.appendChunk(recording, offset, data) }, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/recordings/{id}/complete',
        ...staffAi,
        tags: ['Recordings'],
        summary: 'Queue processing',
        request: { params: Id },
        responses: accepted(S.Recording),
      }),
      async (c) => {
        const recording = await this.owned(c.req.param('id'), c.get('user').id);
        return c.json(recordingDto(await this.recordings.complete(recording)), 202);
      },
    );

    app.openapi(
      createRoute({
        method: 'get',
        path: '/recordings/{id}/timeline',
        ...staff,
        tags: ['Recordings'],
        summary: 'Summary timeline with "I\'m lost" spikes',
        request: { params: Id },
        responses: ok(S.Timeline),
      }),
      async (c) => {
        const recording = await this.owned(c.req.param('id'), c.get('user').id);
        return c.json(await this.recordings.timeline(await this.sessions.get(recording.sessionId), recording), 200);
      },
    );

    // The lecturer's own report on the lecture; never part of the recording students can read.
    app.openapi(
      createRoute({
        method: 'get',
        path: '/recordings/{id}/coaching',
        ...staff,
        tags: ['Recordings'],
        summary: 'The lecturer report',
        request: { params: Id },
        responses: ok(S.Coaching),
      }),
      async (c) => {
        const r = await this.owned(c.req.param('id'), c.get('user').id);
        return c.json({ coaching: r.coaching, error: r.coachingError, status: r.status }, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/recordings/{id}/coaching/retry',
        ...staffAi,
        tags: ['Recordings'],
        summary: 'Rebuild a failed report',
        request: { params: Id },
        responses: ok(S.Coaching),
      }),
      async (c) => {
        const r = await this.recordings.retryCoaching(await this.owned(c.req.param('id'), c.get('user').id));
        return c.json({ coaching: r.coaching, error: r.coachingError, status: r.status }, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'get',
        path: '/courses/{id}/coaching',
        ...staff,
        tags: ['Recordings'],
        summary: 'Report scores across lessons',
        request: { params: Id },
        responses: ok(S.CoachingTrend),
      }),
      async (c) => {
        const course = await this.sessions.staffCourse(c.req.param('id'), c.get('user').id);
        const trend = await this.recordings.coachingTrend(course.id);
        return c.json(trend.map((p) => ({ ...p, startedAt: p.startedAt.toISOString() })), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/recordings/{id}/publish',
        ...staff,
        tags: ['Recordings'],
        summary: 'Publish the summary',
        request: { params: Id, body: json(z.object({ published: z.boolean() })) },
        responses: ok(S.Recording),
      }),
      async (c) => {
        const recording = await this.owned(c.req.param('id'), c.get('user').id);
        const b = c.req.valid('json');
        return c.json(recordingDto(await this.recordings.publish(recording, b.published)), 200);
      },
    );

    return app;
  }

  private async owned(recordingId: string, lecturerId: string): Promise<Recording> {
    const recording = await this.recordings.get(recordingId);
    await this.sessions.staffSession(recording.sessionId, lecturerId);
    return recording;
  }
}
