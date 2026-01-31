import { getConfig } from '../../config';
import { getLogger } from '../../utils/logger';
import type { Chunk, Embedding, DocumentType } from '../../models/types';

const logger = getLogger().child({ module: 'ApiEmbedderService' });

/**
 * API-based embedding service options
 */
export type ApiEmbedderProvider = 'mistral' | 'openai' | 'cohere';

interface ApiProviderConfig {
  name: string;
  url: string;
  model: string;
  dimensions: number;
  maxBatchSize: number;
  pricePer1M: number; // in USD
}

const PROVIDER_CONFIGS: Record<ApiEmbedderProvider, ApiProviderConfig> = {
  mistral: {
    name: 'Mistral',
    url: 'https://api.mistral.ai/v1/embeddings',
    model: 'mistral-embed',
    dimensions: 1024,
    maxBatchSize: 100,
    pricePer1M: 0.10, // $0.10 per 1M tokens
  },
  openai: {
    name: 'OpenAI',
    url: 'https://api.openai.com/v1/embeddings',
    model: 'text-embedding-3-small',
    dimensions: 1536,
    maxBatchSize: 2048,
    pricePer1M: 0.02, // $0.02 per 1M tokens (very cheap!)
  },
  cohere: {
    name: 'Cohere',
    url: 'https://api.cohere.ai/v1/embed',
    model: 'embed-english-v3.0',
    dimensions: 1024,
    maxBatchSize: 96,
    pricePer1M: 0.10, // $0.10 per 1M tokens
  },
};

/**
 * API-based embedder service
 * Use when you need:
 * - Better multilingual support
 * - Higher quality embeddings
 * - Don't want to load local models
 * - Can afford API costs
 */
export class ApiEmbedderService {
  private config = getConfig();
  private provider: ApiEmbedderProvider;
  private providerConfig: ApiProviderConfig;
  private apiKey: string;

  constructor(provider: ApiEmbedderProvider = 'openai') {
    this.provider = provider;
    this.providerConfig = PROVIDER_CONFIGS[provider];
    
    // Get API key based on provider
    const apiKeys: Record<ApiEmbedderProvider, string | undefined> = {
      mistral: this.config.mistralApiKey,
      openai: this.config.openaiApiKey,
      cohere: process.env.COHERE_API_KEY,
    };
    
    const key = apiKeys[provider];
    if (!key) {
      throw new Error(`API key not found for ${provider}`);
    }
    this.apiKey = key;
  }

  /**
   * Generate embedding for a single text
   */
  async embed(text: string): Promise<Float32Array> {
    const startTime = Date.now();
    
    try {
      const response = await fetch(this.providerConfig.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.providerConfig.model,
          input: text,
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`${this.provider} API error: ${response.status} - ${error}`);
      }

      const data = await response.json() as {
        data: Array<{ embedding: number[] }>;
        usage: { prompt_tokens: number };
      };

      const embedding = new Float32Array(data.data[0].embedding);
      
      logger.debug({
        provider: this.provider,
        dimensions: embedding.length,
        tokens: data.usage.prompt_tokens,
        durationMs: Date.now() - startTime,
      }, 'API embedding generated');

      return embedding;
    } catch (error) {
      logger.error({ error, provider: this.provider }, 'Failed to generate API embedding');
      throw error;
    }
  }

  /**
   * Generate embeddings for multiple chunks in batch
   */
  async embedChunks(
    chunks: Chunk[],
    documentId: string,
    projectId: string,
    documentType: DocumentType
  ): Promise<Embedding[]> {
    const startTime = Date.now();
    const embeddings: Embedding[] = [];
    const { randomUUID } = await import('crypto');

    // Process in batches
    const batchSize = this.providerConfig.maxBatchSize;
    let totalTokens = 0;

    for (let i = 0; i < chunks.length; i += batchSize) {
      const batch = chunks.slice(i, i + batchSize);
      
      logger.debug(
        { batchIndex: i / batchSize, batchSize: batch.length, provider: this.provider },
        'Processing API embedding batch'
      );

      // Batch API call
      const response = await fetch(this.providerConfig.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.providerConfig.model,
          input: batch.map(c => c.content),
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`${this.provider} API error: ${response.status} - ${error}`);
      }

      const data = await response.json() as {
        data: Array<{ embedding: number[]; index: number }>;
        usage: { prompt_tokens: number };
      };

      totalTokens += data.usage.prompt_tokens;

      // Map results to embeddings
      for (const item of data.data) {
        const chunk = batch[item.index];
        const embedding: Embedding = {
          id: randomUUID(),
          chunkId: chunk.id,
          documentId,
          projectId,
          vector: new Float32Array(item.embedding),
          content: chunk.content,
          contentLength: chunk.content.length,
          documentType,
          section: chunk.metadata.section,
          weight: chunk.metadata.weight,
          createdAt: new Date(),
        };
        embeddings.push(embedding);
      }
    }

    const duration = Date.now() - startTime;
    const estimatedCost = (totalTokens / 1_000_000) * this.providerConfig.pricePer1M;

    logger.info({
      count: embeddings.length,
      documentId,
      provider: this.provider,
      totalTokens,
      estimatedCost: `$${estimatedCost.toFixed(6)}`,
      durationMs: duration,
    }, 'API embeddings generated');

    return embeddings;
  }

  /**
   * Get provider info
   */
  getInfo(): ApiProviderConfig {
    return this.providerConfig;
  }

  /**
   * Estimate cost for text
   */
  estimateCost(text: string): number {
    // Rough estimate: 1 token ≈ 4 characters
    const tokens = Math.ceil(text.length / 4);
    return (tokens / 1_000_000) * this.providerConfig.pricePer1M;
  }
}

/**
 * Factory to get appropriate embedder service
 */
export async function getEmbedderServiceFactory(useApi: boolean = false, provider?: ApiEmbedderProvider) {
  if (useApi) {
    return new ApiEmbedderService(provider || 'openai');
  }
  
  // Default to local
  const { getEmbedderService } = await import('./embedder.service');
  return getEmbedderService();
}
