/**
 * Writes the API contract (FR-API-01, FR-API-02) from the routes themselves:
 *   docs/api/openapi.json         the OpenAPI 3.1 document
 *   docs/api/README.md            the list of routes, for reading
 *   apps/web/src/lib/api.gen.ts   the types the web client's calls are checked against
 *
 *   npm run contract              write them
 *   npm run contract -- --check   fail if one of them is stale (CI)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import openapiTS, { astToString } from 'openapi-typescript';
import { createApp, openApiDocument } from '../src/app.js';
import { makeTestPorts } from '../src/test/testContainer.js';

const ROOT = join(import.meta.dirname, '../../..');
const document = openApiDocument(createApp(makeTestPorts().container));
const types = astToString(await openapiTS(document as never, { defaultNonNullable: false, alphabetize: true }));

interface Operation {
  tags: string[];
  summary: string;
  security?: { bearer: string[] }[];
}
const WHO = (op: Operation) => (op.security ? (op.security[0].bearer.join(' or ') || 'signed in') : 'anyone');
const operations = Object.entries(document.paths ?? {}).flatMap(([path, item]) => Object.entries(item as Record<string, Operation>).map(([method, op]) => ({ path, method, op })));
const reference = [
  '# API reference',
  '',
  '> Generated from the routes by `npm run contract`; do not edit. Requests and responses in full: [openapi.json](openapi.json), or the page the API serves at `/api/docs`.',
  '> Signing in, errors and limits: [EDD, API](../07-edd/README.md#api). Why it is generated: [ADR-021](../adr/ADR-021-api-contract.md).',
  ...[...new Set(operations.map((o) => o.op.tags[0]))].flatMap((tag) => [
    '',
    `## ${tag}`,
    '',
    '| Method | Path | Who | Purpose |',
    '|--------|------|-----|---------|',
    ...operations.filter((o) => o.op.tags[0] === tag).map(({ path, method, op }) => `| ${method.toUpperCase()} | \`${path}\` | ${WHO(op)} | ${op.summary} |`),
  ]),
  '',
].join('\n');

const files = {
  [join(ROOT, 'docs/api/README.md')]: reference,
  [join(ROOT, 'docs/api/openapi.json')]: `${JSON.stringify(document, null, 2)}\n`,
  [join(ROOT, 'apps/web/src/lib/api.gen.ts')]: `// Generated from the API's routes by \`npm run contract\`. Do not edit.\n${types}`,
};

const current = (path: string) => {
  try {
    return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
  } catch {
    return '';
  }
};
const stale = Object.entries(files).filter(([path, text]) => current(path) !== text);
if (process.argv.includes('--check')) {
  for (const [path] of stale) console.error(`${relative(ROOT, path)} does not match the API: run npm run contract`);
  process.exit(stale.length ? 1 : 0);
}
for (const [path, text] of stale) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}
console.log(`${Object.keys(document.paths ?? {}).length} paths; ${stale.length ? `wrote ${stale.length} file(s)` : 'already up to date'}`);
process.exit(0);
