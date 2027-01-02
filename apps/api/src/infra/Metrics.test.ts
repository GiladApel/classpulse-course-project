import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { T0 } from '../test/fixtures.js';
import { FixedClock } from './Clock.js';
import { logLine } from './jsonLogs.js';
import { Metrics } from './Metrics.js';

const CHECK_IN = '/sessions/:id/checkins';
const make = () => {
  const clock = new FixedClock(T0);
  return { clock, metrics: new Metrics(clock, { ai: { size: 2 } }) };
};

describe('Metrics', () => {
  it('breaks the success objective exactly when over 0.5 % failed, and at least three did', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2000 }), fc.integer({ min: 0, max: 20 }), (good, bad) => {
        const { metrics } = make();
        for (let i = 0; i < good; i++) metrics.request('GET', '/courses', 200, 0.01);
        for (let i = 0; i < bad; i++) metrics.request('GET', '/courses', 500, 0.01);
        expect(metrics.objectives().ok).toBe(bad < 3 || bad * 200 <= good + bad);
      }),
      { numRuns: 60 },
    );
  });

  it('a refused request is the API working, not failing', () => {
    const { metrics } = make();
    for (const status of [400, 403, 404, 409, 422, 429]) metrics.request('GET', '/courses', status, 0.01);
    expect(metrics.objectives()).toMatchObject({ ok: true, requests: 6, failed: 0 });
  });

  it('watches the time of check-ins, and only theirs', () => {
    const { metrics } = make();
    for (let i = 0; i < 50; i++) metrics.request('POST', '/sessions/:id/polls/generate', 200, 9);
    for (let i = 0; i < 95; i++) metrics.request('POST', CHECK_IN, 201, 0.1);
    for (let i = 0; i < 5; i++) metrics.request('POST', CHECK_IN, 201, 0.8);
    expect(metrics.objectives().ok).toBe(true);
    metrics.request('POST', CHECK_IN, 201, 0.8);
    expect(metrics.objectives().broken).toEqual(['6 of 101 check-ins took over 0.5 s']);
  });

  it('forgets a failure after an hour', () => {
    const { clock, metrics } = make();
    for (let i = 0; i < 5; i++) metrics.request('GET', '/courses', 500, 0.01);
    clock.advance(59 * 60_000);
    expect(metrics.objectives().ok).toBe(false);
    clock.advance(60_000);
    expect(metrics.objectives()).toMatchObject({ ok: true, requests: 0 });
  });

  it('writes a cumulative histogram and the queues', () => {
    const { metrics } = make();
    metrics.request('GET', '/courses', 200, 0.07);
    metrics.request('GET', '/courses', 200, 40);
    metrics.aiCall('summarize', 'busy', 2);
    const text = metrics.text();
    const line = (le: string) => text.match(new RegExp(`http_request_duration_seconds_bucket\\{.*le="${le.replace('+', '\\+')}"\\} (\\d+)`))![1];
    expect([line('0.05'), line('0.1'), line('30'), line('+Inf')]).toEqual(['0', '1', '1', '2']);
    expect(text).toContain('ai_call_duration_seconds_count{task="summarize",outcome="busy"} 1');
    expect(text).toContain('background_jobs_pending{queue="ai"} 2');
  });
});

describe('the JSON log', () => {
  it('is one line with the message, the fields and the error', () => {
    const line = logLine('error', ['Grading', 's1', 'failed:', new Error('two\nlines'), { requestId: 'r1' }], new Date(T0));
    expect(line).not.toContain('\n');
    expect(JSON.parse(line)).toMatchObject({ level: 'error', msg: 'Grading s1 failed:', requestId: 'r1', error: { name: 'Error', message: 'two\nlines' } });
  });

  it('leaves out what an error carries about the request', () => {
    const e = Object.assign(new Error('Something went wrong'), { status: 400, url: 'http://pb/?filter=dana@x.com', response: { email: 'dana@x.com' } });
    expect(logLine('error', [e], new Date(T0))).not.toContain('dana');
    expect(JSON.parse(logLine('error', [e], new Date(T0))).error.status).toBe(400);
  });
});
