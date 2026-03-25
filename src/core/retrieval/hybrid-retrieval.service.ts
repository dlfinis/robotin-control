/**
 * Hybrid Retrieval Service
 *
 * Combines vector search (semantic similarity) with BM25 (keyword matching)
 * using Reciprocal Rank Fusion (RRF) for optimal retrieval performance.
 *
 * Benefits:
 * 1. Semantic understanding (vector) + exact keyword matching (BM25)
 * 2. Handles both conceptual queries and specific terms
 * 3. No score normalization needed (RRF handles different scales)
 * 4. Better recall than either method alone
 *
 * Architecture:
 * ```
 * Query → [Embedding + Tokenization]
 *              ↓
 *      ┌───────┴───────┐
 *      ↓               ↓
 *   Vector           BM25
 *   Search           Index
 *      ↓               ↓
 *   Results        Results
 *      └───────┬───────┘
 *              ↓
 *         RRF Fusion
 *              ↓
 *         Re-ranked
 *         Results
 * ```
 *
 * @module Alfrederix/Retrieval
 */

import type { DocumentType, ProjectId } from "@/models/types";
import { getLogger } from "@/utils/logger";
import { getEmbedderService } from "../embedder/embedder.service";
import { type SearchOptions, type SearchResult, getVectorStore } from "../storage/vector.store";
import { type BM25Document, BM25Index, type BM25SearchResult } from "./bm25-index";
import {
	DEFAULT_RRF_K,
	type FusedResult,
	type RRFFusionConfig,
	type RankedResult,
	fuseRankings,
} from "./reciprocal-rank-fusion";

const COMPONENT = "HybridRetrievalService";
const logger = getLogger().child({ module: COMPONENT });

/**
 * Hybrid retrieval result
 */
export interface HybridRetrievalResult {
	chunkId: string;
	documentId: string;
	projectId: string;
	content: string;
	/** RRF fused score */
	fusedScore: number;
	/** Vector search relevance (0-1) */
	vectorScore?: number;
	/** BM25 score */
	bm25Score?: number;
	/** Ranks in each method */
	vectorRank?: number;
	bm25Rank?: number;
	metadata: {
		documentType: DocumentType;
		section?: string;
		weight: number;
	};
}

/**
 * Options for hybrid retrieval
 */
export interface HybridRetrievalOptions {
	/** Project to search within */
	projectId?: ProjectId;
	/** Filter by document types */
	documentTypes?: DocumentType[];
	/** Maximum results to return */
	limit?: number;
	/** Minimum fused score threshold */
	threshold?: number;
	/** Number of candidates to retrieve from each method */
	candidateLimit?: number;
	/** RRF constant (k) */
	rrfK?: number;
	/** Weights for fusion: { vector: 1.0, bm25: 1.0 } */
	methodWeights?: { vector?: number; bm25?: number };
	/** Whether to include context window */
	includeContextWindow?: boolean;
	/** Context window size (chunks on each side) */
	contextWindowSize?: number;
}

/**
 * Default hybrid retrieval options
 */
const DEFAULT_HYBRID_OPTIONS: Required<HybridRetrievalOptions> = {
	projectId: undefined as unknown as ProjectId,
	documentTypes: [],
	limit: 10,
	threshold: 0.01,
	candidateLimit: 50,
	rrfK: DEFAULT_RRF_K,
	methodWeights: { vector: 1.0, bm25: 1.0 },
	includeContextWindow: false,
	contextWindowSize: 1,
};

/**
 * BM25 index cache per project
 */
interface ProjectBM25Index {
	index: BM25Index;
	chunkMap: Map<string, SearchResult>; // chunkId -> original chunk data
	lastUpdated: Date;
}

/**
 * Hybrid Retrieval Service
 *
 * Provides hybrid search combining vector and BM25 retrieval methods.
 * Uses Reciprocal Rank Fusion to combine results without score normalization.
 */
export class HybridRetrievalService {
	private vectorStorePromise = getVectorStore();
	private embedderPromise = getEmbedderService();
	private bm25Cache = new Map<ProjectId, ProjectBM25Index>();

	/**
	 * Perform hybrid retrieval (vector + BM25)
	 *
	 * @param query - Search query
	 * @param options - Retrieval options
	 * @returns Fused and ranked results
	 */
	async retrieve(
		query: string,
		options: HybridRetrievalOptions = {},
	): Promise<HybridRetrievalResult[]> {
		const opts = { ...DEFAULT_HYBRID_OPTIONS, ...options };
		const startTime = Date.now();

		try {
			logger.info("Starting hybrid retrieval", {
				query: query.slice(0, 100),
				projectId: opts.projectId,
				limit: opts.limit,
			});

			// Step 1: Get vector search results
			const vectorStart = Date.now();
			const vectorResults = await this.vectorSearch(query, opts);
			const vectorTime = Date.now() - vectorStart;

			// Step 2: Get BM25 results
			const bm25Start = Date.now();
			const bm25Results = await this.bm25Search(query, opts);
			const bm25Time = Date.now() - bm25Start;

			// Step 3: Fuse results using RRF
			const fusedResults = this.fuseResults(vectorResults, bm25Results, opts);

			// Step 4: Apply threshold and limit
			let results = fusedResults.filter((r) => r.fusedScore >= opts.threshold).slice(0, opts.limit);

			// Step 5: Apply context window if enabled
			if (opts.includeContextWindow && opts.contextWindowSize > 0) {
				results = await this.applyContextWindow(results, opts);
			}

			const totalTime = Date.now() - startTime;

			logger.info("Hybrid retrieval completed", {
				query: query.slice(0, 100),
				vectorResults: vectorResults.length,
				bm25Results: bm25Results.length,
				fusedResults: results.length,
				vectorTimeMs: vectorTime,
				bm25TimeMs: bm25Time,
				totalTimeMs: totalTime,
			});

			return results;
		} catch (error) {
			logger.error({ error, query }, "Hybrid retrieval failed");
			throw error;
		}
	}

	/**
	 * Perform vector search
	 */
	private async vectorSearch(
		query: string,
		opts: Required<HybridRetrievalOptions>,
	): Promise<RankedResult<SearchResult>[]> {
		const vectorStore = await this.vectorStorePromise;
		const embedder = await this.embedderPromise;

		// Generate query embedding
		const queryEmbedding = await embedder.embed(query);

		// Search vector store
		const searchOptions: SearchOptions = {
			projectId: opts.projectId,
			documentTypes: opts.documentTypes.length > 0 ? opts.documentTypes : undefined,
			limit: opts.candidateLimit,
			threshold: 0, // Get all candidates, filter later
		};

		const results = await vectorStore.search(queryEmbedding, searchOptions);

		// Convert to ranked results
		return results.map((result, index) => ({
			id: result.chunkId,
			score: result.relevance,
			rank: index + 1,
			data: result,
		}));
	}

	/**
	 * Perform BM25 search
	 */
	private async bm25Search(
		query: string,
		opts: Required<HybridRetrievalOptions>,
	): Promise<RankedResult<SearchResult>[]> {
		// Get or build BM25 index for project
		const bm25Index = await this.getOrBuildBM25Index(opts.projectId);

		// Search BM25 index
		const bm25Results = bm25Index.index.search(query, opts.candidateLimit);

		// Map BM25 results to SearchResult format
		return bm25Results.map((result, index) => {
			const chunkData = bm25Index.chunkMap.get(result.documentId);
			if (!chunkData) {
				// Fallback if chunk not found
				return {
					id: result.documentId,
					score: result.score,
					rank: index + 1,
					data: {
						chunkId: result.documentId,
						documentId: "unknown",
						projectId: opts.projectId || "unknown",
						content: result.content,
						relevance: 0,
						metadata: { documentType: "txt" as DocumentType, weight: 1.0 },
					},
				};
			}

			return {
				id: result.documentId,
				score: result.score,
				rank: index + 1,
				data: chunkData,
			};
		});
	}

	/**
	 * Get or build BM25 index for a project
	 */
	private async getOrBuildBM25Index(projectId: ProjectId | undefined): Promise<ProjectBM25Index> {
		const cacheKey = projectId || "__all__";

		// Check cache
		const cached = this.bm25Cache.get(cacheKey);
		if (cached) {
			// TODO: Check if index is stale and rebuild if needed
			return cached;
		}

		logger.info("Building BM25 index", { projectId });

		// Get all chunks for project
		const chunks = await this.getAllChunks(projectId);

		// Build BM25 index
		const index = new BM25Index();
		const chunkMap = new Map<string, SearchResult>();

		for (const chunk of chunks) {
			// Use chunk content as document
			const doc: BM25Document = {
				id: chunk.chunkId,
				content: chunk.content,
				metadata: {
					documentId: chunk.documentId,
					projectId: chunk.projectId,
				},
			};

			index.addDocument(doc);
			chunkMap.set(chunk.chunkId, chunk);
		}

		index.build();

		const projectIndex: ProjectBM25Index = {
			index,
			chunkMap,
			lastUpdated: new Date(),
		};

		this.bm25Cache.set(cacheKey, projectIndex);

		const stats = index.getStats();
		logger.info("BM25 index built", {
			projectId,
			documents: stats.documentCount,
			terms: stats.totalTerms,
		});

		return projectIndex;
	}

	/**
	 * Get all chunks for a project (for BM25 indexing)
	 */
	private async getAllChunks(projectId: ProjectId | undefined): Promise<SearchResult[]> {
		try {
			const vectorStore = await this.vectorStorePromise;

			// Search with dummy embedding to get all chunks
			// This is a workaround - in production, use a dedicated method
			const dummyEmbedding = new Float32Array(384).fill(0);
			const results = await vectorStore.search(dummyEmbedding, {
				projectId,
				limit: 10000,
				threshold: 0,
			});

			return results;
		} catch (error) {
			logger.warn({ error, projectId }, "Failed to get all chunks for BM25 indexing");
			return [];
		}
	}

	/**
	 * Fuse vector and BM25 results using RRF
	 */
	private fuseResults(
		vectorResults: RankedResult<SearchResult>[],
		bm25Results: RankedResult<SearchResult>[],
		opts: Required<HybridRetrievalOptions>,
	): HybridRetrievalResult[] {
		// Configure RRF
		const rrfConfig: RRFFusionConfig = {
			k: opts.rrfK,
			methodWeights: new Map([
				["vector", opts.methodWeights.vector || 1.0],
				["bm25", opts.methodWeights.bm25 || 1.0],
			]),
			includeSingleMethodDocs: true,
		};

		// Fuse rankings
		const fused = fuseRankings<SearchResult>(
			{ vector: vectorResults, bm25: bm25Results },
			rrfConfig,
		);

		// Convert to HybridRetrievalResult
		return fused.map((result) => this.convertToHybridResult(result));
	}

	/**
	 * Convert fused result to HybridRetrievalResult
	 */
	private convertToHybridResult(fused: FusedResult<SearchResult>): HybridRetrievalResult {
		const chunkData = fused.data;

		// Extract scores and ranks from individual methods
		const vectorRanking = fused.rankings.find((r) => r.method === "vector");
		const bm25Ranking = fused.rankings.find((r) => r.method === "bm25");

		return {
			chunkId: chunkData.chunkId,
			documentId: chunkData.documentId,
			projectId: chunkData.projectId,
			content: chunkData.content,
			fusedScore: fused.fusedScore,
			vectorScore: vectorRanking?.score,
			bm25Score: bm25Ranking?.score,
			vectorRank: vectorRanking?.rank,
			bm25Rank: bm25Ranking?.rank,
			metadata: chunkData.metadata,
		};
	}

	/**
	 * Apply context window to include adjacent chunks
	 */
	private async applyContextWindow(
		results: HybridRetrievalResult[],
		opts: Required<HybridRetrievalOptions>,
	): Promise<HybridRetrievalResult[]> {
		// TODO: Implement context window retrieval
		// This would fetch adjacent chunks from the same document
		logger.debug("Context window not yet implemented");
		return results;
	}

	/**
	 * Invalidate BM25 cache for a project
	 */
	invalidateCache(projectId?: ProjectId): void {
		if (projectId) {
			this.bm25Cache.delete(projectId);
			this.bm25Cache.delete("__all__");
			logger.info("BM25 cache invalidated", { projectId });
		} else {
			this.bm25Cache.clear();
			logger.info("All BM25 cache invalidated");
		}
	}

	/**
	 * Get BM25 index statistics
	 */
	getCacheStats(): Array<{ projectId: string; documentCount: number; lastUpdated: Date }> {
		return Array.from(this.bm25Cache.entries()).map(([projectId, index]) => ({
			projectId,
			documentCount: index.index.getStats().documentCount,
			lastUpdated: index.lastUpdated,
		}));
	}

	/**
	 * Simple keyword search (BM25 only)
	 */
	async keywordSearch(
		query: string,
		projectId?: ProjectId,
		limit = 10,
	): Promise<HybridRetrievalResult[]> {
		const bm25Index = await this.getOrBuildBM25Index(projectId);
		const results = bm25Index.index.search(query, limit);

		return results.map((result, index) => {
			const chunkData = bm25Index.chunkMap.get(result.documentId);
			return {
				chunkId: result.documentId,
				documentId: chunkData?.documentId || "unknown",
				projectId: chunkData?.projectId || projectId || "unknown",
				content: result.content,
				fusedScore: result.score,
				bm25Score: result.score,
				bm25Rank: index + 1,
				metadata: chunkData?.metadata || { documentType: "txt", weight: 1.0 },
			};
		});
	}

	/**
	 * Semantic search (vector only)
	 */
	async semanticSearch(
		query: string,
		projectId?: ProjectId,
		limit = 10,
	): Promise<HybridRetrievalResult[]> {
		const embedder = await this.embedderPromise;
		const vectorStore = await this.vectorStorePromise;

		const queryEmbedding = await embedder.embed(query);
		const results = await vectorStore.search(queryEmbedding, {
			projectId,
			limit,
		});

		return results.map((result, index) => ({
			chunkId: result.chunkId,
			documentId: result.documentId,
			projectId: result.projectId,
			content: result.content,
			fusedScore: result.relevance,
			vectorScore: result.relevance,
			vectorRank: index + 1,
			metadata: result.metadata,
		}));
	}
}

// Singleton instance
let hybridRetrievalServiceInstance: HybridRetrievalService | null = null;

/**
 * Get HybridRetrievalService singleton
 */
export function getHybridRetrievalService(): HybridRetrievalService {
	if (!hybridRetrievalServiceInstance) {
		hybridRetrievalServiceInstance = new HybridRetrievalService();
	}
	return hybridRetrievalServiceInstance;
}

/**
 * Reset HybridRetrievalService singleton (for testing)
 */
export function resetHybridRetrievalService(): void {
	if (hybridRetrievalServiceInstance) {
		hybridRetrievalServiceInstance.invalidateCache();
		hybridRetrievalServiceInstance = null;
	}
}
