import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { AttendanceService } from '../attendance/AttendanceService.js';
import type { QrTokenService } from '../attendance/QrTokenService.js';
import type { SessionService } from '../attendance/SessionService.js';
import type { Clock } from '../infra/Clock.js';
import { ConflictError } from '../shared/errors.js';
import { type AppEnv } from './auth.js';
import { created, createRouter, Id, json, lecturer, ok, signedIn, text } from './contract.js';
import { recordDto } from './dto.js';
import * as S from './schemas.js';

export class AttendanceController {
  constructor(
    private readonly attendance: AttendanceService,
    private readonly sessions: SessionService,
    private readonly tokens: QrTokenService,
    private readonly clock: Clock,
  ) {}

  routes(): OpenAPIHono<AppEnv> {
    const app = createRouter();

    app.openapi(
      createRoute({
        method: 'post',
        path: '/checkins',
        ...signedIn,
        tags: ['Attendance'],
        summary: 'Check in',
        request: { body: json(z.object({ token: text(128), deviceId: text(64) })) },
        responses: { ...ok(S.CheckIn), ...created(S.CheckIn) },
      }),
      async (c) => {
        const user = c.get('user');
        if (!user.studentNumber) throw new ConflictError('ONBOARDING_REQUIRED', 'Student ID missing');
        const b = c.req.valid('json');
        const session = await this.sessions.get(this.tokens.parse(b.token).sessionId);
        const { record, alreadyCheckedIn } = await this.attendance.checkIn({
          session,
          studentId: user.id,
          studentNumber: user.studentNumber,
          studentName: user.name,
          deviceId: b.deviceId,
          token: b.token,
          now: this.clock.now(),
        });
        const body = { record: recordDto(record), alreadyCheckedIn, sessionTitle: session.title };
        return alreadyCheckedIn ? c.json(body, 200) : c.json(body, 201);
      },
    );

    app.openapi(
      createRoute({
        method: 'delete',
        path: '/attendance/{id}',
        ...lecturer,
        tags: ['Attendance'],
        summary: 'Remove a record',
        request: { params: Id, query: z.object({ reason: z.string().optional() }) },
        responses: ok(S.AttendanceRecord),
      }),
      async (c) => {
        const record = await this.attendance.get(c.req.param('id'));
        await this.sessions.getOwned(record.sessionId, c.get('user').id);
        const reason = c.req.valid('query').reason?.slice(0, 200) || 'הוסר ע״י המרצה';
        return c.json(recordDto(await this.attendance.remove(record.id, reason)), 200);
      },
    );

    return app;
  }
}
