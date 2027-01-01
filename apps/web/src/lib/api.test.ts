import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./pb', () => ({ pb: { authStore: { token: 'tok' } } }));
const { api } = await import('./api');

const respond = (body: unknown, status = 200) => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
};

describe('api', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('fills the path, sends JSON with the token and returns the body', async () => {
    const fetch = respond({ id: 'p1' }, 201);
    expect(await api.post('/sessions/{id}/posts', { path: { id: 's1' }, body: { text: 'שאלה', anonymous: true } })).toEqual({ id: 'p1' });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('/api/sessions/s1/posts');
    expect(init).toMatchObject({ method: 'POST', body: '{"text":"שאלה","anonymous":true}', headers: { Authorization: 'Bearer tok', 'Content-Type': 'application/json' } });
  });

  it('encodes path and query values and leaves out an undefined query', async () => {
    const fetch = respond({});
    await api.del('/attendance/{id}', { path: { id: 'a/b' }, query: { reason: 'יצא & חזר' } });
    await api.get('/admin/users', { query: { q: undefined } });
    expect(new URL(fetch.mock.calls[0][0], 'http://x').searchParams.get('reason')).toBe('יצא & חזר');
    expect(fetch.mock.calls.map(([url]) => url.split('?')[0])).toEqual(['/api/attendance/a%2Fb', '/api/admin/users']);
    expect(fetch.mock.calls[1][0]).toBe('/api/admin/users');
  });

  it('sends a form without a JSON content type, and a refused request throws its code and message', async () => {
    const fetch = respond({ code: 'EMPTY_TITLE', message: 'צריך כותרת' }, 409);
    await expect(api.post('/sessions/{id}/materials', { path: { id: 's1' }, body: new FormData() })).rejects.toMatchObject({ status: 409, code: 'EMPTY_TITLE', message: 'צריך כותרת' });
    expect(fetch.mock.calls[0][1].headers).toEqual({ Authorization: 'Bearer tok' });
  });

  it('a route, a field or a value the contract does not have is a compile error', () => {
    // Checked by `tsc -b`: each line below fails the build if its error ever disappears.
    const never = () => [
      // @ts-expect-error no such route
      api.get('/sessions/{id}/qrcode', { path: { id: 's1' } }),
      // @ts-expect-error the path parameter is missing
      api.post('/sessions/{id}/end'),
      // @ts-expect-error a wrong field name
      api.post('/polls/{id}/votes', { path: { id: 'p1' }, body: { option: 1 } }),
      // @ts-expect-error not one of the roles
      api.post('/admin/users/{id}/role', { path: { id: 'u1' }, body: { role: 'dean' } }),
    ];
    expect(never).toBeTypeOf('function');
  });
});
