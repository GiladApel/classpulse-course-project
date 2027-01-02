import type { Metrics } from '../infra/Metrics.js';
import type { EmbeddingProvider } from './EmbeddingProvider.js';
import { LLMBusyError, type LLMProvider, type StructuredRequest } from './LLMProvider.js';

async function timed<T>(metrics: Metrics, task: string, call: () => Promise<T>): Promise<T> {
  const start = performance.now();
  const done = (outcome: 'ok' | 'busy' | 'failed') => metrics.aiCall(task, outcome, (performance.now() - start) / 1000);
  try {
    const reply = await call();
    done('ok');
    return reply;
  } catch (e) {
    done(e instanceof LLMBusyError ? 'busy' : 'failed');
    throw e;
  }
}

/** Counts and times every call to the model, whoever the provider is (decorator, NFR-13). */
export class MeasuredProvider implements LLMProvider {
  constructor(
    private readonly inner: LLMProvider,
    private readonly metrics: Metrics,
  ) {}
  generateStructured<T>(req: StructuredRequest): Promise<T> {
    return timed(this.metrics, req.task, () => this.inner.generateStructured<T>(req));
  }
}

export class MeasuredEmbeddings implements EmbeddingProvider {
  constructor(
    private readonly inner: EmbeddingProvider,
    private readonly metrics: Metrics,
  ) {}
  embed(...args: Parameters<EmbeddingProvider['embed']>): ReturnType<EmbeddingProvider['embed']> {
    return timed(this.metrics, 'embed', () => this.inner.embed(...args));
  }
}
