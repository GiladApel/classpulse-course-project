import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { SessionService } from '../attendance/SessionService.js';
import { MAX_MATERIAL_BYTES, type MaterialService } from '../content/MaterialService.js';
import type { PracticeService } from '../content/PracticeService.js';
import type { Material, PracticeQuestion } from '../content/types.js';
import { type AppEnv } from './auth.js';
import { created, createRouter, file, form, formSchema, Id, json, ok, optionalText, staff, staffAi, text } from './contract.js';
import { ValidationError } from './errors.js';
import { jsonBody, str } from './validate.js';
import * as S from './schemas.js';

export const practiceDto = (q: PracticeQuestion) => ({
  id: q.id,
  sessionId: q.sessionId,
  question: q.question,
  source: q.source,
});

export const materialDto = (m: Material) => ({
  id: m.id,
  sessionId: m.sessionId,
  title: m.title,
  kind: m.kind,
  url: m.url,
  filename: m.filename,
  addedAt: m.addedAt.toISOString(),
});

/** What the lecturer adds to a lecture page: open practice questions and materials. Students read them from PocketBase. */
export class LectureContentController {
  constructor(
    private readonly practice: PracticeService,
    private readonly materials: MaterialService,
    private readonly sessions: SessionService,
  ) {}

  routes(): OpenAPIHono<AppEnv> {
    const app = createRouter();

    app.openapi(
      createRoute({
        method: 'post',
        path: '/sessions/{id}/practice',
        ...staff,
        tags: ['Lecture page'],
        summary: 'Publish a review question',
        request: { params: Id, body: json(z.object({ question: text(300), source: z.enum(['manual', 'ai']).default('manual') })) },
        responses: created(S.PracticeQuestion),
      }),
      async (c) => {
        const session = await this.sessions.staffSession(c.req.param('id'), c.get('user').id);
        const b = c.req.valid('json');
        return c.json(practiceDto(await this.practice.add(session, b.question, b.source)), 201);
      },
    );

    // Multipart "deck": the lecture's slides as a PDF (or one image). Returns drafts only; the lecturer adds the ones they want.
    app.openapi(
      createRoute({
        method: 'post',
        path: '/sessions/{id}/practice/drafts',
        ...staffAi,
        tags: ['Lecture page'],
        summary: 'AI drafts from the slide deck',
        request: { params: Id, body: form({ deck: file('A PDF or an image, up to 50 MB') }, 'deck') },
        responses: ok(S.PracticeDrafts),
      }),
      async (c) => {
        await this.sessions.staffSession(c.req.param('id'), c.get('user').id);
        const deck = (await c.req.parseBody()).deck;
        if (!(deck instanceof File)) throw new ValidationError('deck is required');
        if (deck.size > MAX_MATERIAL_BYTES) throw new ValidationError('deck is larger than 50 MB');
        if (deck.type !== 'application/pdf' && !deck.type.startsWith('image/')) throw new ValidationError('deck must be a PDF or an image');
        return c.json({ drafts: await this.practice.draftFromLecture({ mimeType: deck.type, data: Buffer.from(await deck.arrayBuffer()) }) }, 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'delete',
        path: '/practice/{id}',
        ...staff,
        tags: ['Lecture page'],
        summary: 'Delete a review question',
        request: { params: Id },
        responses: ok(S.Done),
      }),
      async (c) => {
        const q = await this.practice.get(c.req.param('id'));
        await this.sessions.staffSession(q.sessionId, c.get('user').id);
        await this.practice.remove(q.id);
        return c.json({ ok: true }, 200);
      },
    );

    // Multipart {file, title?} for a file, JSON {url, title?} for a link.
    app.openapi(
      createRoute({
        method: 'post',
        path: '/sessions/{id}/materials',
        ...staff,
        tags: ['Lecture page'],
        summary: 'Add a file or link',
        request: { params: Id, body: { content: { 'multipart/form-data': { schema: formSchema({ file: file('Any file, up to 50 MB'), title: { type: 'string' } }, 'file') }, 'application/json': { schema: z.object({ url: text(2000), title: optionalText(200) }) } } } },
        responses: created(S.Material),
      }),
      async (c) => {
        const session = await this.sessions.staffSession(c.req.param('id'), c.get('user').id);
        if (c.req.header('content-type')?.startsWith('multipart/form-data')) {
          const body = await c.req.parseBody();
          const file = body.file;
          if (!(file instanceof File)) throw new ValidationError('file is required');
          if (file.size > MAX_MATERIAL_BYTES) throw new ValidationError('file is larger than 50 MB');
          const title = typeof body.title === 'string' ? body.title.slice(0, 200) : '';
          const data = Buffer.from(await file.arrayBuffer());
          return c.json(materialDto(await this.materials.addFile(session, title, { data, filename: file.name.slice(0, 200), mimeType: file.type })), 201);
        }
        const b = await jsonBody(c.req);
        return c.json(materialDto(await this.materials.addLink(session, str(b, 'title', { max: 200, optional: true }), str(b, 'url', { max: 2000 }))), 201);
      },
    );

    app.openapi(
      createRoute({
        method: 'put',
        path: '/materials/{id}',
        ...staff,
        tags: ['Lecture page'],
        summary: 'Rename a material',
        request: { params: Id, body: json(z.object({ title: text(200) })) },
        responses: ok(S.Material),
      }),
      async (c) => {
        const m = await this.materials.get(c.req.param('id'));
        await this.sessions.staffSession(m.sessionId, c.get('user').id);
        return c.json(materialDto(await this.materials.rename(m.id, c.req.valid('json').title)), 200);
      },
    );

    app.openapi(
      createRoute({
        method: 'delete',
        path: '/materials/{id}',
        ...staff,
        tags: ['Lecture page'],
        summary: 'Delete material',
        request: { params: Id },
        responses: ok(S.Done),
      }),
      async (c) => {
        const m = await this.materials.get(c.req.param('id'));
        await this.sessions.staffSession(m.sessionId, c.get('user').id);
        await this.materials.remove(m.id);
        return c.json({ ok: true }, 200);
      },
    );

    return app;
  }
}
