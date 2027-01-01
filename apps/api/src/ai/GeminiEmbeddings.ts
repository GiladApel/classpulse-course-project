import { GoogleGenAI } from '@google/genai';
import { type EmbeddingProvider, unitVector } from './EmbeddingProvider.js';
import { busyLog, isOverloaded } from './GeminiProvider.js';
import { LLMBusyError, LLMOutputError } from './LLMProvider.js';

const BATCH = 50;
export const EMBEDDING_SIZE = 768;

/** gemini-embedding-001, not the newer -2: that one merges the texts of a call into one vector and ranked worse in Hebrew (field test T12). */
export class GeminiEmbeddings implements EmbeddingProvider {
  private readonly client: GoogleGenAI;

  constructor(
    apiKey: string,
    private readonly model = 'gemini-embedding-001',
  ) {
    this.client = new GoogleGenAI({ apiKey, httpOptions: { retryOptions: { attempts: 3, initialDelay: 1, maxDelay: 8 } } });
  }

  async embed(texts: string[], as: 'document' | 'question'): Promise<number[][]> {
    const vectors: number[][] = [];
    for (let i = 0; i < texts.length; i += BATCH) {
      const contents = texts.slice(i, i + BATCH);
      const taskType = as === 'document' ? 'RETRIEVAL_DOCUMENT' : 'RETRIEVAL_QUERY';
      const res = await this.client.models.embedContent({ model: this.model, contents, config: { taskType, outputDimensionality: EMBEDDING_SIZE } }).catch((e) => {
        if (!isOverloaded(e)) throw e;
        console.warn(busyLog('embed', e));
        throw new LLMBusyError();
      });
      if (res.embeddings?.length !== contents.length) throw new LLMOutputError(`embed: ${res.embeddings?.length ?? 0} vectors for ${contents.length} texts`);
      vectors.push(...res.embeddings.map((e) => unitVector(e.values ?? [])));
    }
    return vectors;
  }
}
