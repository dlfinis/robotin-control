/**
 * Context Window Retrieval
 *
 * Enhances retrieval by including adjacent chunks (±N) of the top-k matches.
 * This provides better contextual coherence for the LLM.
 *
 * Key features:
 * - Includes chunks before and after matches
 * - Deduplicates overlapping windows
 * - Marks context chunks differently from primary matches
 * - Configurable window size and weight
 */

import type { Chunk } from "../chunking/llamaindex-chunker";
import { logger } from "../utils/logger";

const COMPONENT = "ContextWindowRetrieval";

/**
 * Options for context window retrieval
 */
export interface ContextWindowOptions {
	/** Enable/disable context window */
	enabled: boolean;
	/** Number of chunks to include before and after (±N) */
	windowSize: number;
	/** Weight multiplier for context chunks (0.0-1.0) */
	contextWeight: number;
	/** Maximum total chunks to return */
	maxTotalChunks?: number;
}

/**
 * Default configuration
 */
export const DEFAULT_CONTEXT_WINDOW_OPTIONS: ContextWindowOptions = {
	enabled: true,
	windowSize: 1,
	contextWeight: 0.7,
	maxTotalChunks: 10,
};

/**
 * Retrieved chunk with context information
 */
export interface ContextualChunk extends Chunk {
	/** Whether this is a primary match or context */
	isContextChunk: boolean;
	/** ID of the primary chunk this provides context for */
	primaryChunkId?: string;
	/** Distance from primary chunk (negative = before, positive = after) */
	contextDistance?: number;
	/** Adjusted relevance score */
	adjustedRelevance: number;
	/** Original relevance before adjustment */
	originalRelevance: number;
}

/**
 * Index structure for efficient chunk lookup
 */
interface ChunkIndex {
	byId: Map<string, Chunk>;
	byDocId: Map<string, Chunk[]>;
}

/**
 * Context Window Retrieval Service
 */
export class ContextWindowRetrieval {
	private options: ContextWindowOptions;

	constructor(options: Partial<ContextWindowOptions> = {}) {
		this.options = { ...DEFAULT_CONTEXT_WINDOW_OPTIONS, ...options };
	}

	/**
	 * Apply context window to retrieval results
	 *
	 * @param primaryMatches - Top-k chunks from initial retrieval
	 * @param allChunks - All available chunks for the project
	 * @returns Primary matches plus context chunks
	 */
	applyContextWindow(
		primaryMatches: Array<Chunk & { relevance: number }>,
		allChunks: Chunk[],
	): ContextualChunk[] {
		if (!this.options.enabled || this.options.windowSize === 0) {
			logger.debug(COMPONENT, "Context window disabled");
			return primaryMatches.map((m) => ({
				...m,
				isContextChunk: false,
				adjustedRelevance: m.relevance,
				originalRelevance: m.relevance,
			}));
		}

		const startTime = Date.now();
		logger.info(COMPONENT, "Applying context window", {
			primaryMatches: primaryMatches.length,
			windowSize: this.options.windowSize,
			totalAvailable: allChunks.length,
		});

		// Build index for efficient lookup
		const index = this.buildChunkIndex(allChunks);

		// Collect all chunks (primary + context)
		const resultMap = new Map<string, ContextualChunk>();

		// Add primary matches first
		for (const match of primaryMatches) {
			resultMap.set(match.id, {
				...match,
				isContextChunk: false,
				adjustedRelevance: match.relevance,
				originalRelevance: match.relevance,
			});
		}

		// Add context chunks for each primary match
		for (const match of primaryMatches) {
			const contextChunks = this.getContextChunks(match, index);

			for (const ctx of contextChunks) {
				// Skip if already in results as primary
				if (resultMap.has(ctx.id) && !resultMap.get(ctx.id)!.isContextChunk) {
					continue;
				}

				// If already added as context, keep the higher relevance
				const existing = resultMap.get(ctx.id);
				if (existing) {
					if (ctx.adjustedRelevance > existing.adjustedRelevance) {
						resultMap.set(ctx.id, ctx);
					}
				} else {
					resultMap.set(ctx.id, ctx);
				}
			}
		}

		// Convert to array and sort by adjusted relevance
		let results = Array.from(resultMap.values()).sort(
			(a, b) => b.adjustedRelevance - a.adjustedRelevance,
		);

		// Apply limit if configured
		if (this.options.maxTotalChunks) {
			results = results.slice(0, this.options.maxTotalChunks);
		}

		const duration = Date.now() - startTime;
		const contextCount = results.filter((r) => r.isContextChunk).length;

		logger.info(COMPONENT, "Context window applied", {
			totalResults: results.length,
			primaryMatches: primaryMatches.length,
			contextChunks: contextCount,
			durationMs: duration,
		});

		return results;
	}

	/**
	 * Build index for efficient chunk lookup
	 */
	private buildChunkIndex(allChunks: Chunk[]): ChunkIndex {
		const byId = new Map<string, Chunk>();
		const byDocId = new Map<string, Chunk[]>();

		for (const chunk of allChunks) {
			byId.set(chunk.id, chunk);

			if (!byDocId.has(chunk.metadata.docId)) {
				byDocId.set(chunk.metadata.docId, []);
			}
			byDocId.get(chunk.metadata.docId)!.push(chunk);
		}

		// Sort chunks within each document by index
		for (const [docId, chunks] of byDocId) {
			chunks.sort((a, b) => a.metadata.index - b.metadata.index);
			byDocId.set(docId, chunks);
		}

		return { byId, byDocId };
	}

	/**
	 * Get context chunks for a primary match
	 */
	private getContextChunks(
		primaryMatch: Chunk & { relevance: number },
		index: ChunkIndex,
	): ContextualChunk[] {
		const contextChunks: ContextualChunk[] = [];
		const docChunks = index.byDocId.get(primaryMatch.metadata.docId);

		if (!docChunks) {
			logger.warn(COMPONENT, "Document not found in index", {
				docId: primaryMatch.metadata.docId,
			});
			return contextChunks;
		}

		// Find position of primary chunk in document
		const primaryIndex = docChunks.findIndex((c) => c.id === primaryMatch.id);
		if (primaryIndex === -1) {
			logger.warn(COMPONENT, "Primary chunk not found in document", {
				chunkId: primaryMatch.id,
			});
			return contextChunks;
		}

		// Get chunks before and after
		const windowSize = this.options.windowSize;
		const contextWeight = this.options.contextWeight;

		for (let offset = -windowSize; offset <= windowSize; offset++) {
			if (offset === 0) continue; // Skip primary chunk

			const contextIndex = primaryIndex + offset;
			if (contextIndex < 0 || contextIndex >= docChunks.length) {
				continue;
			}

			const contextChunk = docChunks[contextIndex];

			// Calculate adjusted relevance based on distance
			const distance = Math.abs(offset);
			const distanceDecay = contextWeight ** distance;
			const adjustedRelevance = primaryMatch.relevance * distanceDecay;

			contextChunks.push({
				...contextChunk,
				isContextChunk: true,
				primaryChunkId: primaryMatch.id,
				contextDistance: offset,
				adjustedRelevance,
				originalRelevance: primaryMatch.relevance,
			});
		}

		return contextChunks;
	}

	/**
	 * Check if context window would cause token budget overflow
	 *
	 * @param primaryMatches - Number of primary matches
	 * @param avgChunkTokens - Average tokens per chunk
	 * @param maxTokens - Maximum token budget
	 * @returns Whether context window fits in budget
	 */
	estimateTokenBudget(
		primaryMatches: number,
		avgChunkTokens: number,
		maxTokens: number,
	): {
		fits: boolean;
		estimatedTokens: number;
		primaryTokens: number;
		contextTokens: number;
		recommendedWindowSize: number;
	} {
		const windowSize = this.options.windowSize;
		const contextWeight = this.options.contextWeight;

		// Each primary match brings up to 2*windowSize context chunks
		// But with deduplication, estimate ~1.5x multiplier
		const estimatedContextChunks = Math.ceil(primaryMatches * windowSize * 1.5);
		const totalChunks = primaryMatches + estimatedContextChunks;

		const primaryTokens = primaryMatches * avgChunkTokens;
		const contextTokens = estimatedContextChunks * avgChunkTokens;
		const estimatedTokens = primaryTokens + contextTokens;

		// Calculate recommended window size to fit budget
		let recommendedWindowSize = windowSize;
		if (estimatedTokens > maxTokens) {
			// Reduce window size proportionally
			const ratio = maxTokens / estimatedTokens;
			recommendedWindowSize = Math.max(0, Math.floor(windowSize * ratio));
		}

		return {
			fits: estimatedTokens <= maxTokens,
			estimatedTokens,
			primaryTokens,
			contextTokens,
			recommendedWindowSize,
		};
	}

	/**
	 * Update options
	 */
	updateOptions(options: Partial<ContextWindowOptions>): void {
		this.options = { ...this.options, ...options };
		logger.info(COMPONENT, "Options updated", { options: this.options });
	}

	/**
	 * Get current options
	 */
	getOptions(): ContextWindowOptions {
		return { ...this.options };
	}
}

// Singleton instance
let contextWindowInstance: ContextWindowRetrieval | null = null;

/**
 * Get ContextWindowRetrieval singleton
 */
export function getContextWindowRetrieval(
	options?: Partial<ContextWindowOptions>,
): ContextWindowRetrieval {
	if (!contextWindowInstance) {
		contextWindowInstance = new ContextWindowRetrieval(options);
	}
	return contextWindowInstance;
}

/**
 * Reset singleton (for testing)
 */
export function resetContextWindowRetrieval(): void {
	contextWindowInstance = null;
}
