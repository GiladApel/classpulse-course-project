import type { EmbeddingProvider } from './EmbeddingProvider.js';
import { GeminiEmbeddings } from './GeminiEmbeddings.js';
import { GeminiProvider } from './GeminiProvider.js';
import type { LLMProvider } from './LLMProvider.js';
import { MockEmbeddings } from './MockEmbeddings.js';
import { MockProvider } from './MockProvider.js';

export interface AiConfig {
  provider: 'gemini' | 'mock';
  geminiApiKey?: string;
  geminiModel: string;
}

export class LLMProviderFactory {
  static create(cfg: AiConfig): LLMProvider {
    if (cfg.provider === 'gemini') {
      if (!cfg.geminiApiKey) throw new Error('LLM_PROVIDER=gemini requires GEMINI_API_KEY');
      return new GeminiProvider(cfg.geminiApiKey, cfg.geminiModel);
    }
    return new MockProvider();
  }

  static createEmbeddings(cfg: AiConfig): EmbeddingProvider {
    return cfg.provider === 'gemini' && cfg.geminiApiKey ? new GeminiEmbeddings(cfg.geminiApiKey) : new MockEmbeddings();
  }
}
