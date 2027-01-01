// Writes the learning events of lessons held before events were recorded (ADR-019). It adds rows and changes none.
//   npm run backfill:events -w apps/api              only counts what is missing
//   npm run backfill:events -w apps/api -- --write   writes it
import { missingEvents, writeEvents } from '../src/infra/pb/backfillEvents.js';
import { createSuperuserClient } from '../src/infra/pb/pbClient.js';

try {
  process.loadEnvFile('../../.env');
} catch {
  // env from shell
}

const url = process.env.PB_URL ?? 'http://127.0.0.1:8090';
const pb = await createSuperuserClient(url, process.env.PB_SUPERUSER_EMAIL ?? '', process.env.PB_SUPERUSER_PASSWORD ?? '');
const events = await missingEvents(pb);
const counts = [...new Set(events.map((e) => e.verb))].map((verb) => `${verb}: ${events.filter((e) => e.verb === verb).length}`);
console.log(`${url}: ${events.length} events missing${counts.length ? ` (${counts.join(', ')})` : ''}`);
if (process.argv.includes('--write')) {
  await writeEvents(pb, events);
  console.log('Written.');
}
