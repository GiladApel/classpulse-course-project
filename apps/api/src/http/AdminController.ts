import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { UserAdminService } from '../admin/UserAdminService.js';
import type { ManagedUser } from '../admin/types.js';
import type { Departments } from '../department/Departments.js';
import { type AppEnv, requireAdmin } from './auth.js';
import { createRouter, Id, json, needsRole, ok, optionalText, signedIn } from './contract.js';
import * as S from './schemas.js';

const userDto = (u: ManagedUser, heads: Map<string, string>) => ({ id: u.id, name: u.name, email: u.email, studentNumber: u.studentNumber, role: u.role, department: heads.get(u.id) ?? '' });

/** Who am I, and the admin's user list, role changes and deleting unused accounts. */
export class AdminController {
  constructor(
    private readonly admins: UserAdminService,
    private readonly departments: Pick<Departments, 'byHead' | 'setHead'>,
  ) {}

  routes(): OpenAPIHono<AppEnv> {
    const app = createRouter();
    const admin = { middleware: requireAdmin((email) => this.admins.isAdmin(email)), security: needsRole('admin') };

    app.openapi(
      createRoute({
        method: 'get',
        path: '/me',
        ...signedIn,
        tags: ['Admin'],
        summary: 'Is the caller an admin, and the department they head',
        responses: ok(S.Me),
      }),
      async (c) => {
        const { id, email } = c.get('user');
        return c.json({ admin: this.admins.isAdmin(email), department: (await this.departments.byHead()).get(id) ?? '' }, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'get',
        path: '/admin/users',
        ...admin,
        tags: ['Admin'],
        summary: 'Find users',
        request: { query: z.object({ q: z.string().optional() }) },
        responses: ok(z.object({ users: z.array(S.User) })),
      }),
      async (c) => {
        const q = (c.req.valid('query').q ?? '').slice(0, 100);
        const heads = await this.departments.byHead();
        return c.json({ users: (await this.admins.search(q)).map((u) => userDto(u, heads)) }, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'post',
        path: '/admin/users/{id}/role',
        ...admin,
        tags: ['Admin'],
        summary: 'Make a lecturer or student',
        request: { params: Id, body: json(z.object({ role: z.enum(['student', 'lecturer']) })) },
        responses: ok(S.User),
      }),
      async (c) => {
        return c.json(userDto(await this.admins.setRole(c.get('user').id, c.req.param('id'), c.req.valid('json').role), await this.departments.byHead()), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'put',
        path: '/admin/users/{id}/department',
        ...admin,
        tags: ['Admin'],
        summary: 'Make the head of a department; an empty name takes it away',
        request: { params: Id, body: json(z.object({ department: optionalText(80) })) },
        responses: ok(S.Done),
      }),
      async (c) => {
        await this.departments.setHead(c.req.param('id'), c.req.valid('json').department);
        return c.json({ ok: true }, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'delete',
        path: '/admin/users/{id}',
        ...admin,
        tags: ['Admin'],
        summary: 'Delete an account with no activity',
        request: { params: Id },
        responses: ok(S.Done),
      }),
      async (c) => {
        await this.admins.remove(c.get('user').id, c.req.param('id'));
        return c.json({ ok: true }, 200);
      },
    );

    return app;
  }
}
