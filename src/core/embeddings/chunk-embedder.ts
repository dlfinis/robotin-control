/**
 * Chunk Embedder Service
 * 
 * Manages embedding generation and storage for document chunks.
 * Uses in-memory storage with optional persistence.
 */

import {
  generateEmbeddings,
  generateEmbeddingCached,
  findSimilarChunks,
  cosineSimilarity,
  EmbeddedChunk,
  EmbeddingConfig,
  getEmbeddingConfig,
} from './embedding-service';
import { logger } from '../utils/logger';

const COMPONENT = 'ChunkEmbedder';

// In-memory store for embedded chunks per project
const projectEmbeddings = new Map<string, EmbeddedChunk[]>();

/**
 * Generate embeddings for all chunks in a project
 */
export async function embedProjectChunks(
  projectId: string,
  chunks: Array<{ id: string; content: string; docId: string; docName: string; metadata?: any }>,
  config?: EmbeddingConfig
): Promise<EmbeddedChunk[]> {
  const startTime = Date.now();
  
  logger.info(COMPONENT, 'Starting embedding generation for project', {
    projectId,
    chunkCount: chunks.length
  });
  
  const cfg = config || getEmbeddingConfig();
  const texts = chunks.map(c => c.content);
  
  // Generate embeddings in batches
  const embeddings = await generateEmbeddings(texts, cfg);
  
  // Combine chunks with embeddings
  const embeddedChunks: EmbeddedChunk[] = chunks.map((chunk, i) => ({
    id: chunk.id,
    content: chunk.content,
    docId: chunk.docId,
    docName: chunk.docName,
    embedding: embeddings[i],
    metadata: chunk.metadata,
  }));
  
  // Store in memory
  projectEmbeddings.set(projectId, embeddedChunks);
  
  const duration = Date.now() - startTime;
  logger.info(COMPONENT, 'Embeddings generated and stored', {
    projectId,
    chunkCount: embeddedChunks.length,
    provider: cfg.provider,
    dimensions: cfg.dimensions,
    duration
  });
  
  return embeddedChunks;
}

/**
 * Add a single chunk embedding to a project
 */
export async function addChunkEmbedding(
  projectId: string,
  chunk: { id: string; content: string; docId: string; docName: string; metadata?: any },
  config?: EmbeddingConfig
): Promise<EmbeddedChunk> {
  const cfg = config || getEmbeddingConfig();
  const embedding = await generateEmbeddingCached(chunk.content, cfg);
  
  const embeddedChunk: EmbeddedChunk = {
    id: chunk.id,
    content: chunk.content,
    docId: chunk.docId,
    docName: chunk.docName,
    embedding,
    metadata: chunk.metadata,
  };
  
  // Add to existing embeddings
  const existing = projectEmbeddings.get(projectId) || [];
  existing.push(embeddedChunk);
  projectEmbeddings.set(projectId, existing);
  
  return embeddedChunk;
}

/**
 * Search for similar chunks using embeddings
 */
export async function searchSimilarChunks(
  query: string,
  projectId: string,
  topK: number = 5,
  minSimilarity: number = 0.3
): Promise<Array<{ id: string; content: string; docId: string; docName: string; relevance: number; metadata?: any }>> {
  const embeddedChunks = projectEmbeddings.get(projectId);
  
  if (!embeddedChunks || embeddedChunks.length === 0) {
    console.warn(`[ChunkEmbedder] No embeddings found for project ${projectId}`);
    return [];
  }
  
  const results = await findSimilarChunks(query, embeddedChunks, topK, minSimilarity);
  
  return results.map(r => ({
    id: r.chunk.id,
    content: r.chunk.content,
    docId: r.chunk.docId,
    docName: r.chunk.docName,
    relevance: r.similarity,
    metadata: r.chunk.metadata,
  }));
}

/**
 * Hybrid search: combine embedding similarity with keyword matching
 */
export async function hybridChunkSearch(
  query: string,
  projectId: string,
  options: {
    topK?: number;
    minEmbeddingSimilarity?: number;
    keywordWeight?: number;
    embeddingWeight?: number;
  } = {}
): Promise<Array<{ id: string; content: string; docId: string; docName: string; relevance: number; metadata?: any }>> {
  const {
    topK = 5,
    minEmbeddingSimilarity = 0.25,
    keywordWeight = 0.3,
    embeddingWeight = 0.7,
  } = options;
  
  // Get embedding-based results
  const embeddingResults = await searchSimilarChunks(query, projectId, topK * 2, minEmbeddingSimilarity);
  
  // Get keyword-based results (fallback)
  const keywordResults = findKeywordMatches(query, projectId, topK * 2);
  
  // Combine and score
  const combinedScores = new Map<string, {
    chunk: any;
    embeddingScore: number;
    keywordScore: number;
  }>();
  
  // Add embedding results
  for (const result of embeddingResults) {
    combinedScores.set(result.id, {
      chunk: result,
      embeddingScore: result.relevance,
      keywordScore: 0,
    });
  }
  
  // Add keyword results
  for (const result of keywordResults) {
    const existing = combinedScores.get(result.id);
    if (existing) {
      existing.keywordScore = result.relevance;
    } else {
      combinedScores.set(result.id, {
        chunk: result,
        embeddingScore: 0,
        keywordScore: result.relevance,
      });
    }
  }
  
  // Calculate hybrid score
  const hybridResults = Array.from(combinedScores.values()).map(item => ({
    ...item.chunk,
    relevance: (item.embeddingScore * embeddingWeight) + (item.keywordScore * keywordWeight),
    embeddingScore: item.embeddingScore,
    keywordScore: item.keywordScore,
  }));
  
  // Sort by hybrid score and return topK
  return hybridResults
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, topK);
}

/**
 * Simple keyword matching for fallback
 */
function findKeywordMatches(
  query: string,
  projectId: string,
  limit: number
): Array<{ id: string; content: string; docId: string; docName: string; relevance: number; metadata?: any }> {
  const embeddedChunks = projectEmbeddings.get(projectId);
  if (!embeddedChunks) return [];
  
  const queryLower = query.toLowerCase();
  const queryWords = queryLower.split(/\s+/).filter(w => w.length > 2);
  
  const scored = embeddedChunks.map(chunk => {
    const contentLower = chunk.content.toLowerCase();
    let score = 0;
    
    // Exact phrase match
    if (contentLower.includes(queryLower)) {
      score += 10;
    }
    
    // Word matches
    for (const word of queryWords) {
      if (contentLower.includes(word)) {
        score += 1;
      }
    }
    
    return {
      id: chunk.id,
      content: chunk.content,
      docId: chunk.docId,
      docName: chunk.docName,
      relevance: Math.min(score / 5, 1),
      metadata: chunk.metadata,
    };
  });
  
  return scored
    .filter(s => s.relevance > 0)
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, limit);
}

/**
 * Clear embeddings for a project
 */
export function clearProjectEmbeddings(projectId: string): void {
  projectEmbeddings.delete(projectId);
  console.log(`[ChunkEmbedder] Cleared embeddings for project ${projectId}`);
}

/**
 * Get embedding stats for a project
 */
export function getProjectEmbeddingStats(projectId: string): {
  chunkCount: number;
  provider: string;
  dimensions: number;
} | null {
  const embeddings = projectEmbeddings.get(projectId);
  if (!embeddings || embeddings.length === 0) return null;
  
  const config = getEmbeddingConfig();
  return {
    chunkCount: embeddings.length,
    provider: config.provider,
    dimensions: config.dimensions || 384,
  };
}

/**
 * Check if project has embeddings
 */
export function hasProjectEmbeddings(projectId: string): boolean {
  const embeddings = projectEmbeddings.get(projectId);
  return !!embeddings && embeddings.length > 0;
}

/**
 * Get all embeddings for a project (for debugging)
 */
export function getProjectEmbeddings(projectId: string): EmbeddedChunk[] {
  return projectEmbeddings.get(projectId) || [];
}
