type Level = 'info' | 'warn' | 'error';

/** Only what helps to find the fault: an error of PocketBase or of Google also carries the request, with what people wrote in it. */
const errorFields = (e: Error) => {
  const { status } = e as { status?: unknown };
  return { name: e.name, message: e.message, ...(typeof status === 'number' ? { status } : {}), stack: e.stack };
};

/** One log call as one line of JSON (NFR-13). Plain objects become fields, an error becomes `error`, and the rest is the message. */
export function logLine(level: Level, args: unknown[], now: Date): string {
  const words: string[] = [];
  let fields: Record<string, unknown> = {};
  for (const a of args) {
    if (a instanceof Error) fields.error = errorFields(a);
    else if (typeof a === 'object' && a !== null) fields = { ...fields, ...a };
    else words.push(String(a));
  }
  return JSON.stringify({ time: now.toISOString(), level, ...(words.length ? { msg: words.join(' ') } : {}), ...fields });
}

/** On the server every line of the log is JSON; on a developer's terminal it stays readable. */
export function useJsonLogs(now = () => new Date()): void {
  const to = (level: Level, out: NodeJS.WriteStream) => (...args: unknown[]) => void out.write(`${logLine(level, args, now())}\n`);
  console.log = console.info = to('info', process.stdout);
  console.warn = to('warn', process.stderr);
  console.error = to('error', process.stderr);
}
