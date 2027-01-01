import { hebrewTokens } from '../copilot/hebrewTokens.js';
import { type EmbeddingProvider, unitVector } from './EmbeddingProvider.js';

const SIZE = 64;

/** Deterministic vectors for tests and offline work: texts that share words are close. */
export class MockEmbeddings implements EmbeddingProvider {
  async embed(texts: string[]): Promise<number[][]> {
    return texts.map((text) => {
      const v = new Array<number>(SIZE).fill(0);
      for (const token of hebrewTokens(text)) v[[...token].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % SIZE]++;
      return unitVector(v);
    });
  }
}
