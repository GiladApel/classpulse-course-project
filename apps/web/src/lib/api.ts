import type { components, paths } from './api.gen';
import { pb } from './pb';

const BASE = import.meta.env.VITE_API_URL ?? '/api';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export type Schemas = components['schemas'];

type Method = 'get' | 'post' | 'put' | 'delete';
type Json = { 'application/json': unknown };
/** The paths of the API that answer a method, from the contract (`npm run contract`). */
type PathOf<M extends Method> = { [P in keyof paths]: paths[P][M] extends { responses: unknown } ? P : never }[keyof paths];
type Op<P extends keyof paths, M extends Method> = paths[P][M];

type Success<O> = O extends { responses: infer R } ? { [S in keyof R & (200 | 201 | 202)]: R[S] extends { content: infer C extends Json } ? C['application/json'] : never }[keyof R & (200 | 201 | 202)] : never;

/** JSON as the contract types it, a form for a multipart route, raw bytes for an upload chunk. */
type BodyOf<C> =
  | (C extends Json ? C['application/json'] : never)
  | (C extends { 'multipart/form-data': unknown } ? FormData : never)
  | (C extends { 'application/octet-stream': unknown } ? Blob : never);
type PathPart<O> = O extends { parameters: { path: infer T extends object } } ? { path: T } : object;
type QueryPart<O> = O extends { parameters: { query: infer T extends object } } ? { query: T } : O extends { parameters: { query?: infer T extends object } } ? { query?: T } : object;
type BodyPart<O> = O extends { requestBody: { content: infer C } } ? { body: BodyOf<C> } : O extends { requestBody?: { content: infer C } } ? { body?: BodyOf<C> } : object;
type Options<O> = PathPart<O> & QueryPart<O> & BodyPart<O>;
/** The options may be left out only when the route needs none. */
type Args<O> = object extends Options<O> ? [options?: Options<O>] : [options: Options<O>];

interface Sent {
  path?: Record<string, string>;
  query?: Record<string, unknown>;
  body?: unknown;
}

async function request(method: string, route: string, { path = {}, query = {}, body }: Sent = {}): Promise<Response> {
  const search = new URLSearchParams(Object.entries(query).flatMap(([k, v]) => (v === undefined ? [] : [[k, String(v)]])));
  const url = `${BASE}${route.replace(/\{(\w+)\}/g, (_, name: string) => encodeURIComponent(path[name]))}${search.size ? `?${search}` : ''}`;
  const isForm = body instanceof FormData;
  const isBlob = body instanceof Blob;
  const type: Record<string, string> = isForm ? {} : { 'Content-Type': isBlob ? 'application/octet-stream' : 'application/json' };
  const res = await fetch(url, {
    method,
    headers: { ...type, Authorization: `Bearer ${pb.authStore.token}` },
    body: body === undefined ? undefined : isForm || isBlob ? body : JSON.stringify(body),
  });
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    throw new ApiError(res.status, e.code ?? `HTTP_${res.status}`, e.message ?? res.statusText);
  }
  return res;
}

const call =
  <M extends Method>(method: M) =>
  async <P extends PathOf<M>>(route: P, ...[options]: Args<Op<P, M>>): Promise<Success<Op<P, M>>> =>
    (await request(method.toUpperCase(), route, options as Sent)).json();

/** One function per HTTP method; the route decides what it takes and what it returns (FR-API-02). */
export const api = {
  get: call('get'),
  post: call('post'),
  put: call('put'),
  del: call('delete'),
  /** Downloads a file response, or returns the JSON body when the server answers with a link. */
  async download<P extends PathOf<'get'>>(route: P, ...[options]: Args<Op<P, 'get'>>): Promise<{ url?: string }> {
    const res = await request('GET', route, options as Sent);
    const name = /filename\*=UTF-8''([^;]+)/.exec(res.headers.get('content-disposition') ?? '')?.[1];
    if (!name && res.headers.get('content-type')?.includes('application/json')) return res.json();
    const href = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href, download: name ? decodeURIComponent(name) : 'export' });
    a.click();
    URL.revokeObjectURL(href);
    return {};
  },
};

export type RecordDto = Omit<Schemas['AttendanceRecord'], 'sessionId'> & { sessionId?: string };
export type SessionDto = Schemas['Session'];

/** Only a real 9-digit student ID is shown; a key the system generated for an email sign-in means nothing to people. */
export const shownStudentId = (n: string | undefined) => (n && /^[0-9]{9}$/.test(n) ? n : '');
