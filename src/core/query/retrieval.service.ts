import type { DocumentType, ProjectId } from "../../models/types";
import { getLogger } from "../../utils/logger";
import { getEmbedderService } from "../embedder/embedder.service";
import {
	type KnowledgeResponse,
	getKnowledgeIntegrationService,
} from "../knowledge/knowledge-integration";
import { type ContextualChunk, getContextWindowRetrieval } from "../retrieval/context-window";
import { getFeatureFlags, isEnabled } from "../settings/feature-flags";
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

/**
 * Service for retrieving relevant chunks from the vector store.
 *
 * Este servicio es modular - cada feature puede habilitarse/deshabilitarse
 * via FeatureFlags. Funciona con configuración mínima (solo vector search)
 * o completa (con todos los enhancements).
 *
 * ## Features opcionales:
 * - **Reranking**: Re-ordena resultados por relevancia
 * - **Deduplication**: Elimina chunks duplicados
 * - **Context Window**: Incluye chunks adyacentes
 * - **Knowledge Inference**: Enriquece con conexiones conceptuales
 *
 * ## Graceful Degradation:
 * Si cualquier feature opcional falla, el servicio continúa sin él.
 * Si el vector store falla, lanza error (feature requerido).
 */
export class RetrievalService {
	private vectorStorePromise = getVectorStore();
	private embedderPromise = getEmbedderService();
	private knowledgeService?: ReturnType<typeof getKnowledgeIntegrationService>;

	constructor() {
		// Inicializar knowledge service solo si está habilitado
		if (isEnabled("inference", "knowledgeGraph")) {
			try {
				this.knowledgeService = getKnowledgeIntegrationService();
			} catch (error) {
				logger.warn("Knowledge service not available, continuing without knowledge inference");
			}
		}
	}

	/**
	 * Retrieve relevant chunks for an analyzed query
	 *
	 * Este método orquesta el pipeline de retrieval completo:
	 * 1. Vector search (siempre)
	 * 2. Reranking (si está habilitado en flags o options)
	 * 3. Deduplication (si está habilitado)
	 * 4. Context window (si está habilitado)
	 * 5. Knowledge inference (si está habilitado)
	 *
	 * Cada paso es opcional y puede fallar gracefully.
	 */
	async retrieve(
		analyzedQuery: AnalyzedQuery,
		options: RetrievalOptions = {},
	): Promise<RetrievedChunk[]> {
		const flags = getFeatureFlags();
		const opts = this.mergeWithDefaults(options, flags);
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

			// Perform vector search (siempre requerido)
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
			if (opts.rerank && flags.retrieval.reranking) {
				try {
					chunks = this.rerank(chunks, analyzedQuery);
				} catch (error) {
					logger.warn({ error }, "Reranking failed, using original order");
				}
			}

			// Apply deduplication if enabled
			if (opts.deduplicate && flags.retrieval.deduplication) {
				try {
					chunks = this.deduplicate(chunks);
				} catch (error) {
					logger.warn({ error }, "Deduplication failed, keeping all chunks");
				}
			}

			// Apply context window if enabled
			if (
				opts.includeContextWindow &&
				flags.retrieval.contextWindow &&
				opts.contextWindowSize &&
				opts.contextWindowSize > 0
			) {
				try {
					chunks = await this.applyContextWindow(chunks, opts);
				} catch (error) {
					logger.warn({ error }, "Context window failed, using original chunks");
				}
			}

			// Limit to requested number
			chunks = chunks.slice(0, opts.limit);

			// Apply knowledge inference if enabled
			let knowledgeResponse: KnowledgeResponse | undefined;
			let inferenceTimeMs = 0;

			if (
				opts.enableKnowledgeInference &&
				flags.inference.knowledgeGraph &&
				this.knowledgeService
			) {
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
					features: {
						reranking: opts.rerank && flags.retrieval.reranking,
						deduplication: opts.deduplicate && flags.retrieval.deduplication,
						contextWindow: opts.includeContextWindow && flags.retrieval.contextWindow,
						knowledgeGraph: opts.enableKnowledgeInference && flags.inference.knowledgeGraph,
					},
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
	 * Merge options with defaults based on feature flags
	 */
	private mergeWithDefaults(
		options: RetrievalOptions,
		flags: ReturnType<typeof getFeatureFlags>,
	): Required<RetrievalOptions> {
		return {
			projectId: options.projectId,
			documentTypes: options.documentTypes,
			limit: options.limit ?? 10,
			threshold: options.threshold ?? 0.3,
			rerank: options.rerank ?? flags.retrieval.reranking,
			deduplicate: options.deduplicate ?? flags.retrieval.deduplication,
			includeContextWindow: options.includeContextWindow ?? flags.retrieval.contextWindow,
			contextWindowSize: options.contextWindowSize ?? 1,
			contextWeight: options.contextWeight ?? 0.7,
			enableKnowledgeInference: options.enableKnowledgeInference ?? flags.inference.knowledgeGraph,
			knowledgeMaxHops: options.knowledgeMaxHops ?? 2,
			knowledgeMinConfidence: options.knowledgeMinConfidence ?? 0.6,
		};
	}

	/**
	 * Simple retrieval without analysis (for direct queries)
	 */
	async retrieveSimple(
		query: string,
		projectId?: ProjectId,
		options: Partial<RetrievalOptions> = {},
	): Promise<RetrievedChunk[]> {
		const flags = getFeatureFlags();

		let analyzed: AnalyzedQuery;
		if (flags.inference.queryAnalysis) {
			const { getQueryAnalyzer } = await import("./query-analyzer");
			const analyzer = getQueryAnalyzer();
			analyzed = analyzer.analyze(query);
		} else {
			// Análisis mínimo
			analyzed = {
				original: query,
				normalized: query.toLowerCase().trim(),
				intent: "general",
				entities: [],
				keywords: query.split(/\s+/),
				isQuestion: query.endsWith("?"),
				expectedAnswerType: "general",
			};
		}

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

		// Boost by intent match (si query analysis está disponible)
		if (
			query.intent &&
			query.intent === "api_reference" &&
			result.metadata.documentType === "openapi"
		) {
			score *= 1.1;
		}
		if (
			query.intent &&
			query.intent === "architecture" &&
			result.metadata.documentType === "plantuml"
		) {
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

			if (allChunks.length === 0) {
				logger.warn("No project chunks available for context window");
				return chunks;
			}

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
					docName: c.metadata.documentType,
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
		if (!this.knowledgeService) {
			throw new Error("Knowledge service not initialized");
		}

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
				inf.evidence.some(
					(ev) =>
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

/**
 * Reset the RetrievalService singleton (useful for testing)
 */
export function resetRetrievalService(): void {
	retrievalServiceInstance = null;
}

/**
 * Create a retrieval service with specific configuration
 */
export function createRetrievalService(): RetrievalService {
	return new RetrievalService();
}
