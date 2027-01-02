import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { InMemoryDepartmentHeadRepository } from './infra/memory/InMemoryDepartmentHeadRepository.js';
import { InMemoryPersonalData } from './infra/memory/InMemoryPersonalData.js';
import { InMemoryUserRepository } from './infra/memory/InMemoryUserRepository.js';
import { makeTestPorts, USERS } from './test/testContainer.js';

describe('HTTP: a copy of my data, and its deletion (FR-EV-03)', () => {
  let store: InMemoryPersonalData;
  let app: ReturnType<typeof createApp>;
  const call = (who: string, method: string, path: string) => app.request(path, { method, headers: { Authorization: `Bearer ${who}` } });

  beforeEach(() => {
    store = new InMemoryPersonalData({ u1: { attendance_records: [{ lesson: 'הרצאה 1' }, { lesson: 'הרצאה 2' }] }, u2: { attendance_records: [{ lesson: 'של אבי' }] } });
    const userRepo = new InMemoryUserRepository(Object.values(USERS).map((u) => ({ ...u })), { lect1: { courses: 1 }, u4: { departments: 1 }, u1: { attendance: 2 } });
    app = createApp(makeTestPorts({ personalData: store, userRepo, departmentHeadRepo: new InMemoryDepartmentHeadRepository() }).container);
  });

  it('a student downloads a file with their own rows, and what it leaves out', async () => {
    const res = await call('dana', 'GET', '/me/data');
    expect(res.headers.get('Content-Disposition')).toContain('classpulse-my-data.json');
    expect(res.headers.get('Content-Type')).toContain('application/json');
    const file = await res.json();
    expect(file.account).toEqual({ name: 'דנה כהן', email: 'd@x', studentNumber: '111111111', role: 'student' });
    expect(file.attendance_records).toHaveLength(2);
    expect(file.leftOut[0]).toContain('טיוטה');
    expect(JSON.stringify(file)).not.toContain('אבי');
    expect((await app.request('/me/data')).status).toBe(401);
  });

  it('only an admin deletes, and only somebody who does not teach', async () => {
    expect((await call('dana', 'DELETE', '/admin/users/u1/data')).status).toBe(403);
    expect((await call('lect', 'DELETE', '/admin/users/u1/data')).status).toBe(403);
    const refused = async (id: string) => ((await (await call('boss', 'DELETE', `/admin/users/${id}/data`)).json()) as { code: string }).code;
    expect(await refused('lect1')).toBe('USER_TEACHES');
    expect(await refused('u4')).toBe('USER_TEACHES'); // heads a department
    expect(await refused('adm1')).toBe('OWN_ACCOUNT');
    expect(await refused('nope')).toBe('NOT_FOUND');
    expect(Object.keys(store.rows)).toEqual(['u1', 'u2']);

    const second = createApp(makeTestPorts({ personalData: store, adminEmails: ['boss@x', 'd@x'] }).container);
    const admin = await second.request('/admin/users/u1/data', { method: 'DELETE', headers: { Authorization: 'Bearer boss' } });
    expect(await admin.json()).toMatchObject({ code: 'ADMIN_USER', message: 'אי אפשר למחוק מנהל' });
    expect(Object.keys(store.rows)).toEqual(['u1', 'u2']);

    const done = await call('boss', 'DELETE', '/admin/users/u1/data');
    expect(await done.json()).toEqual({ rows: 2 });
    expect(Object.keys(store.rows)).toEqual(['u2']);
  });
});
