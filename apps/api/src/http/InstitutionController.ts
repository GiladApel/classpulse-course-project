import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { CourseCalendar } from '../attendance/CourseCalendar.js';
import type { CourseService } from '../attendance/CourseService.js';
import { isStaff } from '../attendance/CourseStaff.js';
import type { SessionService } from '../attendance/SessionService.js';
import type { GradeExport } from '../content/GradeExport.js';
import type { Departments } from '../department/Departments.js';
import { ForbiddenError } from '../shared/errors.js';
import type { AppEnv } from './auth.js';
import { createRouter, file, Id, json, lecturer, needsRole, ok, optionalText, signedIn, staff } from './contract.js';
import * as S from './schemas.js';
import { send } from './send.js';

const tags = ['Institution'];

/** What the course gives to the institution around it: the department's numbers, grades for Moodle, and a calendar. */
export class InstitutionController {
  constructor(
    private readonly departments: Departments,
    private readonly grades: GradeExport,
    private readonly calendar: CourseCalendar,
    private readonly courses: Pick<CourseService, 'requireMember'>,
    private readonly sessions: Pick<SessionService, 'getCourse' | 'staffCourse' | 'ownCourse'>,
  ) {}

  /** A calendar app reads the feed without signing in, so this route is mounted before the sign-in check. */
  publicRoutes(): OpenAPIHono<AppEnv> {
    const app = createRouter();
    app.openapi(
      createRoute({
        method: 'get',
        path: '/calendar/{key}',
        tags,
        summary: "A course's weekly meetings and homework due dates as iCalendar; the key comes from the course page",
        request: { params: z.object({ key: z.string().openapi({ param: { name: 'key', in: 'path' } }) }) },
        responses: { 200: { description: 'The feed', content: { 'text/calendar': { schema: z.string() } } }, default: ok(S.Done).default },
      }),
      async (c) => c.body(await this.calendar.feed(c.req.param('key').replace(/\.ics$/, '')), 200, { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, max-age=900' }),
    );
    return app;
  }

  routes(): OpenAPIHono<AppEnv> {
    const app = createRouter();

    app.openapi(
      createRoute({ method: 'post', path: '/courses/{id}/calendar', ...signedIn, tags, summary: "The address of the course's calendar feed, for its members", request: { params: Id }, responses: ok(z.object({ path: z.string() })) }),
      async (c) => {
        const user = c.get('user');
        const course = await this.sessions.getCourse(c.req.param('id'));
        if (!isStaff(course, user.id)) await this.courses.requireMember(course.id, user.studentNumber);
        return c.json({ path: `/calendar/${await this.calendar.key(course.id)}.ics` }, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'get',
        path: '/courses/{id}/grades',
        ...staff,
        tags,
        summary: "The homework grades as a CSV file for Moodle's grade import",
        request: { params: Id },
        responses: { 200: { description: 'The file', content: { 'text/csv': { schema: file('csv') }, 'application/json': { schema: S.ExportLink } } }, default: ok(S.Done).default },
      }),
      async (c) => send(c, await this.grades.moodle(await this.sessions.staffCourse(c.req.param('id'), c.get('user').id))),
    );

    app.openapi(
      createRoute({ method: 'get', path: '/departments', ...staff, tags, summary: 'The departments a course can be put in', responses: ok(z.array(z.string())) }),
      async (c) => c.json(await this.departments.names(), 200),
    );

    app.openapi(
      createRoute({
        method: 'put',
        path: '/courses/{id}/department',
        ...lecturer,
        tags,
        summary: "Share the course's numbers with a department; an empty name stops it",
        request: { params: Id, body: json(z.object({ department: optionalText(80) })) },
        responses: ok(S.Done),
      }),
      async (c) => {
        await this.departments.assign(await this.sessions.ownCourse(c.req.param('id'), c.get('user').id), c.req.valid('json').department);
        return c.json({ ok: true }, 200);
      },
    );

    app.openapi(
      createRoute({ method: 'get', path: '/department', security: needsRole('head'), tags, summary: "The courses of the caller's department, in numbers", responses: ok(S.DepartmentReport) }),
      async (c) => {
        const department = (await this.departments.byHead()).get(c.get('user').id);
        if (!department) throw new ForbiddenError('Department heads only');
        return c.json({ department, courses: await this.departments.report(department) }, 200);
      },
    );

    return app;
  }
}
