import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { CourseService } from '../attendance/CourseService.js';
import type { CourseStaff } from '../attendance/CourseStaff.js';
import type { SessionService } from '../attendance/SessionService.js';
import type { StudentLinker } from '../attendance/StudentLinker.js';
import type { CourseSlot, Enrollment } from '../attendance/types.js';
import { type AppEnv } from './auth.js';
import { created, createRouter, file, formSchema, Id, json, lecturer, ok, optionalText, signedIn, staff, text } from './contract.js';
import { ValidationError } from './errors.js';
import { jsonBody, str } from './validate.js';
import * as S from './schemas.js';

export const MAX_ROSTER_BYTES = 5 * 1024 * 1024;

const enrollmentDto = (e: Enrollment) => ({ id: e.id, email: e.email, studentNumber: e.studentNumber, name: e.name });
const slotDto = (s: CourseSlot) => ({ id: s.id, weekday: s.weekday, starts: s.starts, ends: s.ends, room: s.room });

const CourseBody = z.object({ code: text(20), name: text(120) });
const EnrollmentId = Id.extend({ eid: z.string().openapi({ param: { name: 'eid', in: 'path' } }) });
const AssistantId = Id.extend({ uid: z.string().openapi({ param: { name: 'uid', in: 'path' } }) });
const optionalDate = z
  .string()
  .nullish()
  .transform((v, ctx) => {
    if (!v) return undefined;
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) ctx.addIssue({ code: 'custom', message: 'must be a date' });
    return d;
  });
const TimetableBody = z.object({
  slots: z.array(z.object({ weekday: z.number().min(0).max(6), starts: text(5), ends: text(5), room: optionalText(40) })),
  termStart: optionalDate,
  termEnd: optionalDate,
});

/** The lecturer's course setup (a course, its roster and its weekly timetable), and linking a student to it by email. */
export class CourseController {
  constructor(
    private readonly courses: CourseService,
    private readonly sessions: SessionService,
    private readonly linker: Pick<StudentLinker, 'link'>,
    private readonly staff: CourseStaff,
  ) {}

  routes(): OpenAPIHono<AppEnv> {
    const app = createRouter();

    // Called by the web app after sign-in: links the user to every roster row with their email. Idempotent.
    app.openapi(
      createRoute({
        method: 'post',
        path: '/me/link',
        ...signedIn,
        tags: ['Courses'],
        summary: 'Link the caller to roster rows by sign-in email; give them a student key',
        responses: ok(S.RosterLink),
      }),
      async (c) => {
        const user = c.get('user');
        if (user.role === 'lecturer') return c.json({ studentNumber: '', courses: 0 }, 200);
        return c.json(await this.linker.link({ ...user }), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/courses',
        ...lecturer,
        tags: ['Courses'],
        summary: 'Create a course',
        request: { body: json(CourseBody) },
        responses: created(S.Course),
      }),
      async (c) => {
        const b = c.req.valid('json');
        const course = await this.courses.create(c.get('user').id, b.code, b.name);
        return c.json({ id: course.id, code: course.code, name: course.name }, 201);
      },
    );

    app.openapi(
      createRoute({
        method: 'put',
        path: '/courses/{id}',
        ...staff,
        tags: ['Courses'],
        summary: "Change the course's code and name",
        request: { params: Id, body: json(CourseBody) },
        responses: ok(S.Course),
      }),
      async (c) => {
        const course = await this.sessions.staffCourse(c.req.param('id'), c.get('user').id);
        const b = c.req.valid('json');
        const saved = await this.courses.update(course, b.code, b.name);
        return c.json({ id: saved.id, code: saved.code, name: saved.name }, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'delete',
        path: '/courses/{id}',
        ...lecturer,
        tags: ['Courses'],
        summary: 'Delete the course and everything in it (not while a lesson is live)',
        request: { params: Id },
        responses: ok(S.Done),
      }),
      async (c) => {
        const course = await this.sessions.ownCourse(c.req.param('id'), c.get('user').id);
        await this.courses.remove(course);
        return c.json({ ok: true }, 200);
      },
    );

    // Multipart {file} for an Excel/CSV file, JSON {text} for a pasted list.
    app.openapi(
      createRoute({
        method: 'post',
        path: '/courses/{id}/roster',
        ...staff,
        tags: ['Courses'],
        summary: 'Import a roster',
        request: { params: Id, body: { content: { 'multipart/form-data': { schema: formSchema({ file: file('Excel or CSV, up to 5 MB') }, 'file') }, 'application/json': { schema: z.object({ text: text(200_000) }) } } } },
        responses: ok(S.RosterImport),
      }),
      async (c) => {
        const course = await this.sessions.staffCourse(c.req.param('id'), c.get('user').id);
        if (c.req.header('content-type')?.startsWith('multipart/form-data')) {
          const file = (await c.req.parseBody()).file;
          if (!(file instanceof File) || file.size === 0) throw new ValidationError('file is required');
          if (file.size > MAX_ROSTER_BYTES) throw new ValidationError('file is too large');
          return c.json(await this.courses.importRoster(course, { file: Buffer.from(await file.arrayBuffer()) }), 200);
        }
        return c.json(await this.courses.importRoster(course, { text: str(await jsonBody(c.req), 'text', { max: 200_000 }) }), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/courses/{id}/enrollments',
        ...staff,
        tags: ['Courses'],
        summary: 'Add one student',
        request: { params: Id, body: json(z.object({ email: optionalText(120), studentNumber: optionalText(20), name: optionalText(80) })) },
        responses: created(S.Enrollment),
      }),
      async (c) => {
        const course = await this.sessions.staffCourse(c.req.param('id'), c.get('user').id);
        const b = c.req.valid('json');
        const e = await this.courses.enroll(course, b);
        return c.json(enrollmentDto(e), 201);
      },
    );

    // Fixes a mistyped email on the roster.
    app.openapi(
      createRoute({
        method: 'put',
        path: '/courses/{id}/enrollments/{eid}',
        ...staff,
        tags: ['Courses'],
        summary: 'Fix a roster email',
        request: { params: EnrollmentId, body: json(z.object({ email: text(120) })) },
        responses: ok(S.Enrollment),
      }),
      async (c) => {
        const course = await this.sessions.staffCourse(c.req.param('id'), c.get('user').id);
        const e = await this.courses.updateEmail(course, c.req.param('eid'), c.req.valid('json').email);
        return c.json(enrollmentDto(e), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'delete',
        path: '/courses/{id}/enrollments/{eid}',
        ...staff,
        tags: ['Courses'],
        summary: 'Remove a student',
        request: { params: EnrollmentId },
        responses: ok(S.Done),
      }),
      async (c) => {
        const course = await this.sessions.staffCourse(c.req.param('id'), c.get('user').id);
        await this.courses.unenroll(course, c.req.param('eid'));
        return c.json({ ok: true }, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'put',
        path: '/courses/{id}/timetable',
        ...staff,
        tags: ['Courses'],
        summary: 'Replace the weekly timetable',
        request: { params: Id, body: json(TimetableBody) },
        responses: ok(z.object({ slots: z.array(S.Slot) })),
      }),
      async (c) => {
        const course = await this.sessions.staffCourse(c.req.param('id'), c.get('user').id);
        const b = c.req.valid('json');
        const saved = await this.courses.setTimetable(course, b.slots, { start: b.termStart, end: b.termEnd });
        return c.json({ slots: saved.map(slotDto) }, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'get',
        path: '/courses/{id}/signed-in',
        ...staff,
        tags: ['Courses'],
        summary: 'The roster students who have an account, with the name they signed in with',
        request: { params: Id },
        responses: ok(z.array(z.object({ studentNumber: z.string(), name: z.string() }))),
      }),
      async (c) => {
        const course = await this.sessions.staffCourse(c.req.param('id'), c.get('user').id);
        return c.json(await this.courses.signedIn(course.id), 200);
      },
    );

    app.openapi(
      createRoute({ method: 'get', path: '/courses/{id}/assistants', ...staff, tags: ['Courses'], summary: "The course's teaching assistants", request: { params: Id }, responses: ok(z.array(S.StaffMember)) }),
      async (c) => c.json(await this.staff.assistants(await this.sessions.staffCourse(c.req.param('id'), c.get('user').id)), 200),
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/courses/{id}/assistants',
        ...lecturer,
        tags: ['Courses'],
        summary: 'Add a teaching assistant by the email they sign in with',
        request: { params: Id, body: json(z.object({ email: text(120) })) },
        responses: created(S.StaffMember),
      }),
      async (c) => c.json(await this.staff.add(await this.sessions.ownCourse(c.req.param('id'), c.get('user').id), c.req.valid('json').email), 201),
    );

    app.openapi(
      createRoute({ method: 'delete', path: '/courses/{id}/assistants/{uid}', ...lecturer, tags: ['Courses'], summary: 'Remove a teaching assistant', request: { params: AssistantId }, responses: ok(S.Done) }),
      async (c) => {
        await this.staff.remove(await this.sessions.ownCourse(c.req.param('id'), c.get('user').id), c.req.param('uid'));
        return c.json({ ok: true }, 200);
      },
    );

    return app;
  }
}
