import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import type { AttendanceExportService } from '../attendance/AttendanceExportService.js';
import type { AttendanceService } from '../attendance/AttendanceService.js';
import type { SessionService } from '../attendance/SessionService.js';
import type { CommentsExportService } from '../engagement/CommentsExportService.js';
import type { ExportOutput } from '../infra/export/SpreadsheetExporter.js';
import { type AppEnv } from './auth.js';
import { created, createRouter, file, Id, json, staff, ok, optionalText, text } from './contract.js';
import { recordDto, sessionDto } from './dto.js';
import * as S from './schemas.js';

const Format = z.object({ format: z.enum(['xlsx', 'csv', 'sheets']) });
const spreadsheet = {
  200: {
    description: 'The file, or a link to the Google Sheet',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': { schema: file('xlsx') },
      'text/csv': { schema: file('csv') },
      'application/json': { schema: S.ExportLink },
    },
  },
  default: ok(S.ExportLink).default,
};

const send = (c: Context<AppEnv>, out: ExportOutput) =>
  out.kind === 'link'
    ? c.json({ url: out.url }, 200)
    : c.body(new Uint8Array(out.data), 200, {
        'Content-Type': out.contentType,
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(out.filename)}`,
      });

/** Lecturer-only session endpoints. */
export class SessionController {
  constructor(
    private readonly sessions: SessionService,
    private readonly attendance: AttendanceService,
    private readonly exports: AttendanceExportService,
    private readonly commentsExport: CommentsExportService,
  ) {}

  routes(): OpenAPIHono<AppEnv> {
    // Guard per route: a blanket app.use() here would also cover other controllers' /sessions/:id/* student routes.
    const app = createRouter();

    app.openapi(
      createRoute({
        method: 'post',
        path: '/sessions',
        ...staff,
        tags: ['Lessons'],
        summary: 'Start a lesson',
        request: { body: json(z.object({ courseId: text(50), title: optionalText(120) })) },
        responses: created(S.Session),
      }),
      async (c) => {
        const b = c.req.valid('json');
        const session = await this.sessions.start(c.get('user').id, b);
        return c.json(sessionDto(session), 201);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/sessions/{id}/end',
        ...staff,
        tags: ['Lessons'],
        summary: 'End a lesson',
        request: { params: Id },
        responses: ok(S.Session),
      }),
      async (c) => {
        const session = await this.sessions.staffSession(c.req.param('id'), c.get('user').id);
        return c.json(sessionDto(await this.sessions.end(session)), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'put',
        path: '/sessions/{id}/questions',
        ...staff,
        tags: ['Lessons'],
        summary: 'Questions only after class',
        request: { params: Id, body: json(z.object({ paused: z.boolean() })) },
        responses: ok(S.Session),
      }),
      async (c) => {
        const session = await this.sessions.staffSession(c.req.param('id'), c.get('user').id);
        const b = c.req.valid('json');
        return c.json(sessionDto(await this.sessions.setQuestionsPaused(session, b.paused)), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'get',
        path: '/sessions/{id}/qr',
        ...staff,
        tags: ['Lessons'],
        summary: 'Current QR token',
        request: { params: Id },
        responses: ok(S.QrTicket),
      }),
      async (c) => {
        const session = await this.sessions.staffSession(c.req.param('id'), c.get('user').id);
        return c.json(this.sessions.currentQrToken(session), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/sessions/{id}/attendance',
        ...staff,
        tags: ['Lessons'],
        summary: 'Manual approval',
        request: { params: Id, body: json(z.object({ studentNumber: text(20), studentName: text(80), note: optionalText(200) })) },
        responses: created(S.AttendanceRecord),
      }),
      async (c) => {
        const session = await this.sessions.staffSession(c.req.param('id'), c.get('user').id);
        const b = c.req.valid('json');
        const record = await this.attendance.manualApprove(
          session,
          b.studentNumber,
          b.studentName,
          b.note,
        );
        return c.json(recordDto(record), 201);
      },
    );

    app.openapi(
      createRoute({
        method: 'get',
        path: '/sessions/{id}/export',
        ...staff,
        tags: ['Lessons'],
        summary: 'Attendance export',
        request: { params: Id, query: Format },
        responses: spreadsheet,
      }),
      async (c) => {
        const session = await this.sessions.staffSession(c.req.param('id'), c.get('user').id);
        const format = c.req.valid('query').format;
        return send(c, await this.exports.export(session, format));
      },
    );

    // The lecture's questions and comments as a spreadsheet (anonymous where the screen is).
    app.openapi(
      createRoute({
        method: 'get',
        path: '/sessions/{id}/comments/export',
        ...staff,
        tags: ['Lessons'],
        summary: 'Questions and comments export',
        request: { params: Id, query: Format },
        responses: spreadsheet,
      }),
      async (c) => {
        const session = await this.sessions.staffSession(c.req.param('id'), c.get('user').id);
        const format = c.req.valid('query').format;
        return send(c, await this.commentsExport.export(session, format));
      },
    );

    return app;
  }
}
