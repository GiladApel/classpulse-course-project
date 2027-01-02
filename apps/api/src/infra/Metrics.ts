import { monitorEventLoopDelay } from 'node:perf_hooks';
import type { Clock } from './Clock.js';

/** The objectives of NFR-13, over the last hour. */
export const OBJECTIVES = { succeeded: 0.995, checkInSeconds: 0.5, checkInsInTime: 0.95 };
/** One slow or failed request in a quiet hour is not an incident. */
const MIN_FAILURES = 3;
const MIN_CHECK_INS = 20;
const WINDOW_MIN = 60;

const BUCKETS = [0.05, 0.1, 0.25, OBJECTIVES.checkInSeconds, 1, 2.5, 5, 10, 30];
const CHECK_IN = /^\/sessions\/[^/]+\/checkins$/;

interface Minute {
  requests: number;
  failed: number;
  checkIns: number;
  inTime: number;
}

export interface ObjectivesReport {
  ok: boolean;
  windowMinutes: number;
  requests: number;
  failed: number;
  checkIns: number;
  checkInsInTime: number;
  broken: string[];
}

/** Counts and a histogram of durations for one set of labels, in the text format of Prometheus. */
class Series {
  private readonly rows = new Map<string, { labels: string; buckets: number[]; sum: number; count: number }>();

  add(labels: Record<string, string>, seconds: number): void {
    const key = Object.entries(labels).map(([k, v]) => `${k}="${v.replace(/[\\"\n]/g, '_')}"`).join(',');
    const row = this.rows.get(key) ?? { labels: key, buckets: BUCKETS.map(() => 0), sum: 0, count: 0 };
    BUCKETS.forEach((b, i) => seconds <= b && row.buckets[i]++);
    row.sum += seconds;
    row.count++;
    this.rows.set(key, row);
  }

  text(name: string, help: string): string[] {
    return [
      `# HELP ${name} ${help}`,
      `# TYPE ${name} histogram`,
      ...[...this.rows.values()].flatMap((r) => [
        ...BUCKETS.map((b, i) => `${name}_bucket{${r.labels},le="${b}"} ${r.buckets[i]}`),
        `${name}_bucket{${r.labels},le="+Inf"} ${r.count}`,
        `${name}_sum{${r.labels}} ${r.sum.toFixed(3)}`,
        `${name}_count{${r.labels}} ${r.count}`,
      ]),
    ];
  }
}

/** What the API did since it started, for `/metrics`, and whether the last hour met the objectives, for the watch script (NFR-13). */
export class Metrics {
  private readonly http = new Series();
  private readonly ai = new Series();
  private readonly minutes = new Map<number, Minute>();
  private readonly delay = monitorEventLoopDelay({ resolution: 20 });

  constructor(
    private readonly clock: Clock,
    private readonly queues: Record<string, { size: number }>,
  ) {
    this.delay.enable();
  }

  /** `route` is the pattern and never the address: no id reaches the metrics, and their number stays bounded. */
  request(method: string, route: string, status: number, seconds: number): void {
    this.http.add({ method, route, status: String(status) }, seconds);
    const now = this.minute();
    for (const old of this.minutes.keys()) if (old <= now - WINDOW_MIN) this.minutes.delete(old);
    const m = this.minutes.get(now) ?? { requests: 0, failed: 0, checkIns: 0, inTime: 0 };
    m.requests++;
    if (status >= 500) m.failed++;
    if (method === 'POST' && CHECK_IN.test(route)) {
      m.checkIns++;
      if (seconds <= OBJECTIVES.checkInSeconds) m.inTime++;
    }
    this.minutes.set(now, m);
  }

  aiCall(task: string, outcome: 'ok' | 'busy' | 'failed', seconds: number): void {
    this.ai.add({ task, outcome }, seconds);
  }

  objectives(): ObjectivesReport {
    const since = this.minute() - WINDOW_MIN;
    const sum = (k: keyof Minute) => [...this.minutes].reduce((n, [at, m]) => n + (at > since ? m[k] : 0), 0);
    const [requests, failed, checkIns, inTime] = [sum('requests'), sum('failed'), sum('checkIns'), sum('inTime')];
    const broken = [
      ...(failed >= MIN_FAILURES && 1 - failed / requests < OBJECTIVES.succeeded ? [`${failed} of ${requests} requests failed`] : []),
      ...(checkIns >= MIN_CHECK_INS && inTime / checkIns < OBJECTIVES.checkInsInTime ? [`${checkIns - inTime} of ${checkIns} check-ins took over ${OBJECTIVES.checkInSeconds} s`] : []),
    ];
    return { ok: broken.length === 0, windowMinutes: WINDOW_MIN, requests, failed, checkIns, checkInsInTime: inTime, broken };
  }

  text(): string {
    const gauge = (name: string, help: string, rows: [string, number][]) => [`# HELP ${name} ${help}`, `# TYPE ${name} gauge`, ...rows.map(([labels, v]) => `${name}${labels} ${v}`)];
    return [
      ...this.http.text('http_request_duration_seconds', 'Requests to the API by route and status'),
      ...this.ai.text('ai_call_duration_seconds', 'Calls to the AI by task and outcome'),
      ...gauge('background_jobs_pending', 'Jobs waiting or running', Object.entries(this.queues).map(([name, q]) => [`{queue="${name}"}`, q.size])),
      ...gauge('event_loop_delay_p99_seconds', 'How late timers run', [['', Number.isFinite(this.delay.percentile(99)) ? this.delay.percentile(99) / 1e9 : 0]]),
      ...gauge('process_resident_memory_bytes', 'Memory of the API process', [['', process.memoryUsage.rss()]]),
      ...gauge('process_uptime_seconds', 'Time since the API started', [['', Math.round(process.uptime())]]),
      '',
    ].join('\n');
  }

  private minute(): number {
    return Math.floor(this.clock.now().getTime() / 60_000);
  }
}
