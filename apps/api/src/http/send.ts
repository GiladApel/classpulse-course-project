import type { Context } from 'hono';
import type { ExportOutput } from '../infra/export/SpreadsheetExporter.js';
import type { AppEnv } from './auth.js';

/** An export as a download, or as the link to the sheet it was written to. */
export const send = (c: Context<AppEnv>, out: ExportOutput) =>
  out.kind === 'link'
    ? c.json({ url: out.url }, 200)
    : c.body(new Uint8Array(out.data), 200, {
        'Content-Type': out.contentType,
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(out.filename)}`,
      });
