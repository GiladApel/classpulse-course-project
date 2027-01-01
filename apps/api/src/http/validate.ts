import { ValidationError } from './errors.js';

type Body = Record<string, unknown>;

export function str(body: Body, key: string, opts: { max?: number; optional?: boolean } = {}): string {
  const v = body[key];
  if (v === undefined || v === null || v === '') {
    if (opts.optional) return '';
    throw new ValidationError(`${key} is required`);
  }
  if (typeof v !== 'string') throw new ValidationError(`${key} must be a string`);
  const s = v.trim();
  if (opts.max && s.length > opts.max) throw new ValidationError(`${key} is too long`);
  return s;
}

export async function jsonBody(req: { json(): Promise<unknown> }): Promise<Body> {
  try {
    const b = await req.json();
    if (b && typeof b === 'object') return b as Body;
  } catch {
    /* fall through */
  }
  throw new ValidationError('JSON body required');
}
