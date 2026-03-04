import type { DocumentType, ProjectId } from "../../models/types";
import { getLogger } from "../../utils/logger";
import { getEmbedderService } from "../embedder/embedder.service";
import {
	getKnowledgeIntegrationService,
	type KnowledgeResponse,
} from "../knowledge/knowledge-integration";
import { type ContextualChunk, getContextWindowRetrieval } from "../retrieval/context-window";
import { type SearchOptions, type SearchResult, getVectorStore } from "../storage/vector.store";
import type { AnalyzedQuery } from "./query-analyzer";

const logger = getLogger().child({ module: "RetrievalService" });

/**
 * Retrieved chunk with relevance and ranking info
 */
export interface RetrievedChunk extends SearchResult {
	rank: number;
	score: number; // Combined score (relevance + weight adjustments)
	duplicateOf?: string; // If this is a duplicate of another chunk
	// Context window fields
	isContextChunk?: boolean;
	primaryChunkId?: string;
	contextDistance?: number;
	// Knowledge inference fields
	inferredConnections?: Array<{
		entity: string;
		relation: string;
		target: string;
		confidence: number;
	}>;
}

/**
 * Enriched retrieval result with knowledge inference
 */
export interface EnrichedRetrievalResult {
	chunks: RetrievedChunk[];
	knowledgeResponse?: KnowledgeResponse;
	inferenceTimeMs?: number;
}

/**
 * Options for retrieval
 */
export interface RetrievalOptions {
	projectId?: ProjectId;
	documentTypes?: DocumentType[];
	limit?: number;
	threshold?: number;
	rerank?: boolean;
	deduplicate?: boolean;
	// Context window options
	includeContextWindow?: boolean;
	contextWindowSize?: number;
	contextWeight?: number;
	// Knowledge inference options
	enableKnowledgeInference?: boolean;
	knowledgeMaxHops?: number;
	knowledgeMinConfidence?: number;
}

const DEFAULT_RETRIEVAL_OPTIONS: RetrievalOptions = {
	limit: 10,
	threshold: 0.3, // Lower threshold to catch more results with L2 distance
	rerank: true,
	deduplicate: true,
	includeContextWindow: true,
	contextWindowSize: 1,
	contextWeight: 0.7,
	enableKnowledgeInference: true, // Enabled by default
	knowledgeMaxHops: 2,
	knowledgeMinConfidence: 0.6,
};

/**
 * Service for retrieving relevant chunks from the vector store
 * Combines vector search with ranking, deduplication, and knowledge inference
 */
export class RetrievalService {
	private vectorStorePromise = getVectorStore();
	private embedderPromise = getEmbedderService();
	private knowledgeService = getKnowledgeIntegrationService();

	/**
	 * Retrieve relevant chunks for an analyzed query
	 */
	async retrieve(
		analyzedQuery: AnalyzedQuery,
		options: RetrievalOptions = {},
	): Promise<RetrievedChunk[]> {
		const opts = { ...DEFAULT_RETRIEVAL_OPTIONS, ...options };
		const startTime = Date.now();

		try {
			// Get initialized services
			const [vectorStore, embedder] = await Promise.all([
				this.vectorStorePromise,
				this.embedderPromise,
			]);

			// Generate embedding for the query
			const queryEmbedding = await embedder.embed(analyzedQuery.normalized);

			// Build search options
			const searchOptions: SearchOptions = {
				projectId: opts.projectId,
				documentTypes: opts.documentTypes || analyzedQuery.documentTypes,
				limit: opts.limit! * 2, // Get more for reranking/deduplication
				threshold: opts.threshold,
			};

			// Perform vector search
			const results = await vectorStore.search(queryEmbedding, searchOptions);

			logger.debug(
				{
					query: analyzedQuery.normalized,
					resultsFound: results.length,
				},
				"Vector search completed",
			);

			// Convert to retrieved chunks
			let chunks: RetrievedChunk[] = results.map((r, i) => ({
				...r,
				rank: i + 1,
				score: this.calculateScore(r, analyzedQuery),
			}));

			// Apply reranking if enabled
			if (opts.rerank) {
				chunks = this.rerank(chunks, analyzedQuery);
			}

			// Apply deduplication if enabled
			if (opts.deduplicate) {
				chunks = this.deduplicate(chunks);
			}

			// Apply context window if enabled
			if (opts.includeContextWindow && opts.contextWindowSize && opts.contextWindowSize > 0) {
				chunks = await this.applyContextWindow(chunks, opts);
			}

			// Limit to requested number
			chunks = chunks.slice(0, opts.limit);

			// Apply knowledge inference if enabled
			let knowledgeResponse: KnowledgeResponse | undefined;
			let inferenceTimeMs = 0;
			
			if (opts.enableKnowledgeInference) {
				const inferenceStart = Date.now();
				try {
					knowledgeResponse = await this.enrichWithKnowledge(
						chunks,
						analyzedQuery.normalized,
						opts,
					);
					inferenceTimeMs = Date.now() - inferenceStart;
					
					// Attach inferred connections to chunks
					if (knowledgeResponse.inferences) {
						chunks = this.attachInferencesToChunks(chunks, knowledgeResponse.inferences);
					}
				} catch (error) {
					logger.warn({ error }, "Knowledge inference failed, continuing without it");
					// Continue without knowledge inference - graceful degradation
				}
			}

			const duration = Date.now() - startTime;
			const contextCount = chunks.filter((c) => c.isContextChunk).length;
			logger.info(
				{
					query: analyzedQuery.normalized,
					chunksRetrieved: chunks.length,
					contextChunks: contextCount,
					knowledgeInferences: knowledgeResponse?.inferences?.length || 0,
					knowledgeConfidence: knowledgeResponse?.confidence,
					inferenceTimeMs,
					durationMs: duration,
				},
				"Retrieval completed",
			);

			return chunks;
		} catch (error) {
			logger.error({ error, query: analyzedQuery.normalized }, "Retrieval failed");
			throw error;
		}
	}

	/**
	 * Simple retrieval without analysis (for direct queries)
	 */
	async retrieveSimple(
		query: string,
		projectId?: ProjectId,
		options: Partial<RetrievalOptions> = {},
	): Promise<RetrievedChunk[]> {
		const { getQueryAnalyzer } = await import("./query-analyzer");
		const analyzer = getQueryAnalyzer();
		const analyzed = analyzer.analyze(query);

		return this.retrieve(analyzed, { ...options, projectId });
	}

	/**
	 * Calculate combined score for a result
	 */
	private calculateScore(result: SearchResult, query: AnalyzedQuery): number {
		// Base score from vector similarity
		let score = result.relevance;

		// Boost by document weight
		score *= 1 + result.metadata.weight * 0.2;

		// Boost by intent match
		if (query.intent === "api_reference" && result.metadata.documentType === "openapi") {
			score *= 1.1;
		}
		if (query.intent === "architecture" && result.metadata.documentType === "plantuml") {
			score *= 1.1;
		}

		return Math.min(1, score);
	}

	/**
	 * Rerank results based on query intent and quality signals
	 */
	private rerank(chunks: RetrievedChunk[], query: AnalyzedQuery): RetrievedChunk[] {
		// Sort by combined score
		const sorted = [...chunks].sort((a, b) => b.score - a.score);

		// Reassign ranks
		return sorted.map((chunk, i) => ({
			...chunk,
			rank: i + 1,
		}));
	}

	/**
	 * Remove duplicate or near-duplicate chunks
	 */
	private deduplicate(chunks: RetrievedChunk[]): RetrievedChunk[] {
		const seen = new Map<string, RetrievedChunk>();
		const duplicates: string[] = [];

		for (const chunk of chunks) {
			// Create a fingerprint from normalized content
			const fingerprint = this.createFingerprint(chunk.content);

			const existing = seen.get(fingerprint);
			if (existing) {
				// Mark as duplicate of the first occurrence
				duplicates.push(chunk.chunkId);

				// Keep the one with higher score
				if (chunk.score > existing.score) {
					seen.set(fingerprint, { ...chunk, duplicateOf: existing.chunkId });
				}
			} else {
				seen.set(fingerprint, chunk);
			}
		}

		logger.debug({ duplicatesFound: duplicates.length }, "Deduplication completed");

		return Array.from(seen.values());
	}

	/**
	 * Create a content fingerprint for deduplication
	 */
	private createFingerprint(content: string): string {
		// Normalize: lowercase, remove extra whitespace, take first 100 chars
		const normalized = content.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 100);

		// Simple hash
		let hash = 0;
		for (let i = 0; i < normalized.length; i++) {
			const char = normalized.charCodeAt(i);
			hash = (hash << 5) - hash + char;
			hash = hash & hash;
		}

		return hash.toString(16);
	}

	/**
	 * Apply context window to include adjacent chunks
	 */
	private async applyContextWindow(
		chunks: RetrievedChunk[],
		opts: RetrievalOptions,
	): Promise<RetrievedChunk[]> {
		try {
			// Get all chunks for the project to build context
			const vectorStore = await this.vectorStorePromise;
			const allChunks = await this.getAllProjectChunks(opts.projectId, vectorStore);

			// Configure context window retrieval
			const contextWindow = getContextWindowRetrieval({
				enabled: true,
				windowSize: opts.contextWindowSize || 1,
				contextWeight: opts.contextWeight || 0.7,
				maxTotalChunks: opts.limit,
			});

			// Convert to format expected by context window
			const primaryMatches = chunks.map((c) => ({
				id: c.chunkId,
				content: c.content,
				metadata: {
					docId: c.documentId,
					docName: c.metadata.documentType, // Using as placeholder
					index: 0,
					type: "text" as const,
				},
				relevance: c.score,
			}));

			// Apply context window
			const contextualChunks = contextWindow.applyContextWindow(primaryMatches, allChunks);

			// Convert back to RetrievedChunk format
			return contextualChunks.map((c) => ({
				chunkId: c.id,
				documentId: c.metadata.docId,
				projectId: opts.projectId || "",
				content: c.content,
				relevance: c.adjustedRelevance,
				metadata: {
					documentType: c.metadata.docName as DocumentType,
					section: c.metadata.header,
					weight: c.isContextChunk ? 0.5 : 1.0,
				},
				rank: 0, // Will be reassigned
				score: c.adjustedRelevance,
				isContextChunk: c.isContextChunk,
				primaryChunkId: c.primaryChunkId,
				contextDistance: c.contextDistance,
			}));
		} catch (error) {
			logger.warn({ error }, "Context window failed, returning original chunks");
			return chunks;
		}
	}

	/**
	 * Get all chunks for a project (needed for context window)
	 */
	private async getAllProjectChunks(
		projectId: ProjectId | undefined,
		vectorStore: any,
	): Promise<Array<{ id: string; content: string; metadata: any }>> {
		// This is a simplified implementation
		// In production, you'd want a dedicated method in vector store
		try {
			// Search with empty query to get all chunks (hacky but works for now)
			const dummyEmbedding = new Float32Array(384).fill(0);
			const results = await vectorStore.search(dummyEmbedding, {
				projectId,
				limit: 10000,
				threshold: 0,
			});

			return results.map((r: any) => ({
				id: r.chunkId,
				content: r.content,
				metadata: {
					docId: r.documentId,
					docName: r.metadata?.documentType || "unknown",
					index: 0,
					type: "text",
				},
			}));
		} catch (error) {
			logger.warn({ error, projectId }, "Failed to get all project chunks");
			return [];
		}
	}

	/**
	 * Get related chunks from the same document
	 */
	async getRelatedChunks(
		chunkId: string,
		documentId: string,
		limit = 3,
	): Promise<RetrievedChunk[]> {
		// This would require additional metadata storage
		// For now, return empty array as placeholder
		logger.debug({ chunkId, documentId }, "Related chunks requested (not implemented)");
		return [];
	}

	/**
	 * Enrich retrieved chunks with knowledge inference
	 */
	private async enrichWithKnowledge(
		chunks: RetrievedChunk[],
		query: string,
		opts: RetrievalOptions,
	): Promise<KnowledgeResponse> {
		const knowledgeResult = await this.knowledgeService.query({
			query,
			options: {
				enableInference: true,
				enableSynthesis: true,
				enableReasoning: false, // Disabled for speed, can be enabled if needed
				maxHops: opts.knowledgeMaxHops,
				minConfidence: opts.knowledgeMinConfidence,
				includeExplanations: false,
			},
		});

		return knowledgeResult;
	}

	/**
	 * Attach inferred connections to relevant chunks
	 */
	private attachInferencesToChunks(
		chunks: RetrievedChunk[],
		inferences: Array<{ statement: string; confidence: number; evidence: string[] }>,
	): RetrievedChunk[] {
		// For each inference, find the most relevant chunk to attach it to
		return chunks.map((chunk) => {
			const relevantInferences = inferences.filter((inf) =>
				// Check if inference evidence mentions this chunk or related content
				inf.evidence.some((ev) =>
					chunk.content.toLowerCase().includes(ev.toLowerCase()) ||
					ev.toLowerCase().includes(chunk.content.toLowerCase().slice(0, 50)),
				),
			);

			if (relevantInferences.length > 0) {
				return {
					...chunk,
					inferredConnections: relevantInferences.map((inf) => {
						// Parse inference statement to extract entity/relation/target
						const parsed = this.parseInferenceStatement(inf.statement);
						return {
							...parsed,
							confidence: inf.confidence,
						};
					}),
				};
			}

			return chunk;
		});
	}

	/**
	 * Parse an inference statement to extract entity, relation, and target
	 * This is a simplified parser - in production, use more robust NLP
	 */
	private parseInferenceStatement(statement: string): {
		entity: string;
		relation: string;
		target: string;
	} {
		// Try to parse common patterns like "X relates to Y" or "X causes Y"
		const patterns = [
			/(.+?)\s+(?:is|are)\s+(?:related to|connected to|associated with)\s+(.+)/i,
			/(.+?)\s+(?:causes?|leads? to|results? in)\s+(.+)/i,
			/(.+?)\s+(?:is a|is an)\s+(.+)/i,
			/(.+?)\s+(?:has|contains|includes)\s+(.+)/i,
		];

		for (const pattern of patterns) {
			const match = statement.match(pattern);
			if (match) {
				return {
					entity: match[1].trim(),
					relation: statement.slice(match[1].length, statement.indexOf(match[2])).trim(),
					target: match[2].trim(),
				};
			}
		}

		// Fallback: return statement as entity with generic relation
		return {
			entity: statement.slice(0, 50),
			relation: "related to",
			target: "inferred knowledge",
		};
	}
}

// Singleton instance
let retrievalServiceInstance: RetrievalService | null = null;

/**
 * Get the RetrievalService singleton
 */
export function getRetrievalService(): RetrievalService {
	if (!retrievalServiceInstance) {
		retrievalServiceInstance = new RetrievalService();
	}
	return retrievalServiceInstance;
}
