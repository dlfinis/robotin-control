/**
 * Embedding Service
 * 
 * Supports multiple embedding providers:
 * - all-MiniLM-L6-v2 (local, default) - 384 dimensions
 * - OpenAI (text-embedding-3-small) - 1536 dimensions
 * - Mistral (mistral-embed) - 1024 dimensions
 */

export type EmbeddingProvider = 'local' | 'openai' | 'mistral';

export interface EmbeddingConfig {
  provider: EmbeddingProvider;
  apiKey?: string;
  model?: string;
  dimensions?: number;
}

export interface EmbeddedChunk {
  id: string;
  content: string;
  docId: string;
  docName: string;
  embedding: number[];
  metadata?: Record<string, any>;
}

// Cache for local model
let localModel: any = null;

/**
 * Get embedding configuration from environment or use defaults
 */
export function getEmbeddingConfig(): EmbeddingConfig {
  const provider = (process.env.EMBEDDING_PROVIDER as EmbeddingProvider) || 'local';
  
  switch (provider) {
    case 'openai':
      return {
        provider: 'openai',
        apiKey: process.env.OPENAI_API_KEY,
        model: process.env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small',
        dimensions: 1536,
      };
    case 'mistral':
      return {
        provider: 'mistral',
        apiKey: process.env.MISTRAL_API_KEY,
        model: 'mistral-embed',
        dimensions: 1024,
      };
    case 'local':
    default:
      return {
        provider: 'local',
        model: 'all-MiniLM-L6-v2',
        dimensions: 384,
      };
  }
}

/**
 * Generate embeddings for a single text
 */
export async function generateEmbedding(text: string, config?: EmbeddingConfig): Promise<number[]> {
  const cfg = config || getEmbeddingConfig();
  
  switch (cfg.provider) {
    case 'openai':
      return generateOpenAIEmbedding(text, cfg);
    case 'mistral':
      return generateMistralEmbedding(text, cfg);
    case 'local':
    default:
      return generateLocalEmbedding(text);
  }
}

/**
 * Generate embeddings for multiple texts (batch)
 */
export async function generateEmbeddings(texts: string[], config?: EmbeddingConfig): Promise<number[][]> {
  const cfg = config || getEmbeddingConfig();
  
  // Process in batches to avoid rate limits
  const batchSize = cfg.provider === 'local' ? 32 : 16;
  const results: number[][] = [];
  
  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    const batchEmbeddings = await Promise.all(
      batch.map(text => generateEmbedding(text, cfg))
    );
    results.push(...batchEmbeddings);
  }
  
  return results;
}

/**
 * Generate embeddings using local all-MiniLM-L6-v2 model
 */
async function generateLocalEmbedding(text: string): Promise<number[]> {
  try {
    // Dynamic import to avoid loading if not needed
    const { pipeline } = await import('@xenova/transformers');
    
    // Load model on first use
    if (!localModel) {
      console.log('[Embeddings] Loading local model: all-MiniLM-L6-v2...');
      localModel = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
        quantized: true, // Use quantized model for faster inference
      });
      console.log('[Embeddings] Local model loaded');
    }
    
    // Truncate text if too long (model limit is 512 tokens)
    const truncatedText = text.slice(0, 2000);
    
    // Generate embedding
    const output = await localModel(truncatedText, {
      pooling: 'mean',
      normalize: true,
    });
    
    return Array.from(output.data);
  } catch (error) {
    console.error('[Embeddings] Failed to generate local embedding:', error);
    // Fallback: return zero vector
    return new Array(384).fill(0);
  }
}

/**
 * Generate embeddings using OpenAI API
 */
async function generateOpenAIEmbedding(text: string, cfg: EmbeddingConfig): Promise<number[]> {
  if (!cfg.apiKey) {
    throw new Error('OpenAI API key not configured');
  }
  
  const response = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${cfg.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      input: text.slice(0, 8000), // OpenAI limit
      model: cfg.model || 'text-embedding-3-small',
    }),
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(`OpenAI API error: ${error.error?.message || response.statusText}`);
  }
  
  const data = await response.json();
  return data.data[0].embedding;
}

/**
 * Generate embeddings using Mistral API
 */
async function generateMistralEmbedding(text: string, cfg: EmbeddingConfig): Promise<number[]> {
  if (!cfg.apiKey) {
    throw new Error('Mistral API key not configured');
  }
  
  const response = await fetch('https://api.mistral.ai/v1/embeddings', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${cfg.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      input: text.slice(0, 8000),
      model: cfg.model || 'mistral-embed',
    }),
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(`Mistral API error: ${error.message || response.statusText}`);
  }
  
  const data = await response.json();
  return data.data[0].embedding;
}

/**
 * Calculate cosine similarity between two embeddings
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    throw new Error(`Embedding dimensions mismatch: ${a.length} vs ${b.length}`);
  }
  
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  
  if (normA === 0 || normB === 0) return 0;
  
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Find most similar chunks using embeddings
 */
export async function findSimilarChunks(
  query: string,
  embeddedChunks: EmbeddedChunk[],
  topK: number = 5,
  minSimilarity: number = 0.3
): Promise<Array<{ chunk: EmbeddedChunk; similarity: number }>> {
  const queryEmbedding = await generateEmbedding(query);
  
  const similarities = embeddedChunks.map(chunk => ({
    chunk,
    similarity: cosineSimilarity(queryEmbedding, chunk.embedding),
  }));
  
  return similarities
    .filter(s => s.similarity >= minSimilarity)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, topK);
}

// Embedding cache to avoid regenerating for same texts
const embeddingCache = new Map<string, number[]>();
const MAX_CACHE_SIZE = 1000;

/**
 * Generate embedding with caching
 */
export async function generateEmbeddingCached(text: string, config?: EmbeddingConfig): Promise<number[]> {
  const cacheKey = `${text.slice(0, 100)}_${config?.provider || 'local'}`;
  
  if (embeddingCache.has(cacheKey)) {
    return embeddingCache.get(cacheKey)!;
  }
  
  const embedding = await generateEmbedding(text, config);
  
  // Manage cache size
  if (embeddingCache.size >= MAX_CACHE_SIZE) {
    const firstKey = embeddingCache.keys().next().value;
    embeddingCache.delete(firstKey);
  }
  
  embeddingCache.set(cacheKey, embedding);
  return embedding;
}
