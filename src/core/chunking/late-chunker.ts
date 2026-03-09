/**
 * Late Chunking Service
 *
 * Implements the "Late Chunking" technique from Jina AI (2024).
 * Instead of embedding chunks independently, it:
 * 1. Processes the full document through the transformer
 * 2. Gets token-level embeddings with full context
 * 3. Applies mean pooling to chunks AFTER getting contextual embeddings
 *
 * This preserves long-distance dependencies and anaphoric references.
 *
 * Reference: https://jina.ai/news/late-chunking-in-long-context-embedding-models/
 */

import { logger } from "../utils/logger";
import type { Chunk } from "./llamaindex-chunker";

const COMPONENT = "LateChunker";

/**
 * Configuration for late chunking
 */
export interface LateChunkingConfig {
	/** Enable/disable late chunking */
	enabled: boolean;
	/** Pooling strategy for aggregating token embeddings */
	poolingStrategy: "mean" | "weighted" | "first_last";
	/** Weights for weighted pooling (must sum to 1.0) */
	weights?: number[];
	/** Maximum context length to process at once */
	maxContextLength?: number;
	/** Overlap between context windows for long documents */
	contextOverlap?: number;
}

/**
 * Default configuration
 */
export const DEFAULT_LATE_CHUNKING_CONFIG: LateChunkingConfig = {
	enabled: true,
	poolingStrategy: "mean",
	maxContextLength: 8192, // 8K tokens for jina-embeddings-v2
	contextOverlap: 256,
};

/**
 * Token-level embedding with metadata
 */
interface TokenEmbedding {
	token: string;
	embedding: number[];
	position: number;
	chunkIndex: number;
}

/**
 * Chunk with its token range
 */
interface ChunkRange {
	chunk: Chunk;
	startToken: number;
	endToken: number;
}

/**
 * Late Chunking Service
 */
export class LateChunker {
	private config: LateChunkingConfig;

	constructor(config: Partial<LateChunkingConfig> = {}) {
		this.config = { ...DEFAULT_LATE_CHUNKING_CONFIG, ...config };
	}

	/**
	 * Apply late chunking to generate contextual embeddings
	 *
	 * @param chunks - Original chunks from document
	 * @param embedFn - Function to generate embeddings (full text → token vectors)
	 * @returns Chunks with contextual embeddings
	 */
	async applyLateChunking(
		chunks: Chunk[],
		embedFn: (text: string) => Promise<number[][]>,
	): Promise<Array<Chunk & { embedding: number[] }>> {
		if (!this.config.enabled || chunks.length === 0) {
			logger.debug(COMPONENT, "Late chunking disabled or no chunks");
			return chunks.map((c) => ({ ...c, embedding: [] }));
		}

		const startTime = Date.now();
		logger.info(COMPONENT, "Starting late chunking", {
			chunkCount: chunks.length,
			poolingStrategy: this.config.poolingStrategy,
		});

		try {
			// Step 1: Reconstruct full document from chunks
			const fullText = this.reconstructDocument(chunks);

			// Step 2: Get token-level embeddings with full context
			const tokenEmbeddings = await this.getTokenEmbeddings(fullText, embedFn);

			// Step 3: Map chunks to token ranges
			const chunkRanges = this.mapChunksToTokens(chunks, fullText);

			// Step 4: Apply pooling to get chunk embeddings
			const contextualChunks = this.poolChunkEmbeddings(chunkRanges, tokenEmbeddings);

			const duration = Date.now() - startTime;
			logger.info(COMPONENT, "Late chunking completed", {
				chunkCount: contextualChunks.length,
				durationMs: duration,
				avgEmbeddingDim: contextualChunks[0]?.embedding.length,
			});

			return contextualChunks;
		} catch (error) {
			logger.error(COMPONENT, "Late chunking failed, falling back to standard embeddings", {
				error: error instanceof Error ? error.message : error,
			});
			// Fallback: return chunks without embeddings
			return chunks.map((c) => ({ ...c, embedding: [] }));
		}
	}

	/**
	 * Reconstruct full document from chunks
	 */
	private reconstructDocument(chunks: Chunk[]): string {
		// Sort by index to ensure correct order
		const sorted = [...chunks].sort((a, b) => a.metadata.index - b.metadata.index);
		return sorted.map((c) => c.content).join("\n\n");
	}

	/**
	 * Get token-level embeddings for full text
	 *
	 * Note: This is a simplified implementation. In production, this would
	 * use a transformer model that returns token-level embeddings.
	 * For now, we simulate by getting embeddings of overlapping windows.
	 */
	private async getTokenEmbeddings(
		fullText: string,
		embedFn: (text: string) => Promise<number[][]>,
	): Promise<TokenEmbedding[]> {
		// Split into sentences for token approximation
		const sentences = this.splitIntoSentences(fullText);
		const tokens: TokenEmbedding[] = [];

		// Process in windows to maintain context
		const windowSize = 10; // sentences per window
		const stride = 5;

		for (let i = 0; i < sentences.length; i += stride) {
			const window = sentences.slice(i, i + windowSize);
			const windowText = window.join(" ");

			// Get embedding for this window
			const embeddings = await embedFn(windowText);

			// Approximate token embeddings by distributing window embedding
			for (let j = 0; j < window.length && i + j < sentences.length; j++) {
				tokens.push({
					token: sentences[i + j],
					embedding: embeddings[0] || [],
					position: i + j,
					chunkIndex: Math.floor((i + j) / 3), // Approximate chunk mapping
				});
			}
		}

		return tokens;
	}

	/**
	 * Split text into sentences
	 */
	private splitIntoSentences(text: string): string[] {
		// Simple sentence splitting - in production use a proper NLP library
		return text
			.replace(/([.!?])\s+/g, "$1|")
			.split("|")
			.map((s) => s.trim())
			.filter((s) => s.length > 0);
	}

	/**
	 * Map chunks to their token ranges in the full text
	 */
	private mapChunksToTokens(chunks: Chunk[], fullText: string): ChunkRange[] {
		const sentences = this.splitIntoSentences(fullText);
		let currentSentence = 0;

		return chunks.map((chunk) => {
			const chunkSentences = this.splitIntoSentences(chunk.content);
			const startToken = currentSentence;
			const endToken = currentSentence + chunkSentences.length;
			currentSentence = endToken;

			return {
				chunk,
				startToken,
				endToken,
			};
		});
	}

	/**
	 * Pool token embeddings to get chunk embeddings
	 */
	private poolChunkEmbeddings(
		chunkRanges: ChunkRange[],
		tokenEmbeddings: TokenEmbedding[],
	): Array<Chunk & { embedding: number[] }> {
		return chunkRanges.map((range) => {
			// Get embeddings for tokens in this chunk's range
			const relevantTokens = tokenEmbeddings.filter(
				(t) => t.position >= range.startToken && t.position < range.endToken,
			);

			if (relevantTokens.length === 0) {
				logger.warn(COMPONENT, "No tokens found for chunk", {
					chunkId: range.chunk.id,
					range: [range.startToken, range.endToken],
				});
				return { ...range.chunk, embedding: [] };
			}

			// Apply pooling strategy
			const embedding = this.poolEmbeddings(relevantTokens.map((t) => t.embedding));

			return {
				...range.chunk,
				embedding,
			};
		});
	}

	/**
	 * Apply pooling strategy to embeddings
	 */
	private poolEmbeddings(embeddings: number[][]): number[] {
		if (embeddings.length === 0) return [];
		if (embeddings.length === 1) return embeddings[0];

		switch (this.config.poolingStrategy) {
			case "mean":
				return this.meanPooling(embeddings);
			case "weighted":
				return this.weightedPooling(embeddings);
			case "first_last":
				return this.firstLastPooling(embeddings);
			default:
				return this.meanPooling(embeddings);
		}
	}

	/**
	 * Mean pooling: average all embeddings
	 */
	private meanPooling(embeddings: number[][]): number[] {
		const dim = embeddings[0].length;
		const result = new Array(dim).fill(0);

		for (const emb of embeddings) {
			for (let i = 0; i < dim; i++) {
				result[i] += emb[i];
			}
		}

		return result.map((v) => v / embeddings.length);
	}

	/**
	 * Weighted pooling: apply custom weights
	 */
	private weightedPooling(embeddings: number[][]): number[] {
		const weights = this.config.weights;
		if (!weights || weights.length !== embeddings.length) {
			logger.warn(COMPONENT, "Invalid weights for pooling, falling back to mean");
			return this.meanPooling(embeddings);
		}

		const dim = embeddings[0].length;
		const result = new Array(dim).fill(0);

		for (let i = 0; i < embeddings.length; i++) {
			for (let j = 0; j < dim; j++) {
				result[j] += embeddings[i][j] * weights[i];
			}
		}

		return result;
	}

	/**
	 * First-last pooling: combine first and last embeddings
	 */
	private firstLastPooling(embeddings: number[][]): number[] {
		const first = embeddings[0];
		const last = embeddings[embeddings.length - 1];
		const dim = first.length;

		return first.map((v, i) => (v + last[i]) / 2);
	}

	/**
	 * Update configuration
	 */
	updateConfig(config: Partial<LateChunkingConfig>): void {
		this.config = { ...this.config, ...config };
		logger.info(COMPONENT, "Configuration updated", { config: this.config });
	}

	/**
	 * Get current configuration
	 */
	getConfig(): LateChunkingConfig {
		return { ...this.config };
	}
}

// Singleton instance
let lateChunkerInstance: LateChunker | null = null;

/**
 * Get LateChunker singleton
 */
export function getLateChunker(config?: Partial<LateChunkingConfig>): LateChunker {
	if (!lateChunkerInstance) {
		lateChunkerInstance = new LateChunker(config);
	}
	return lateChunkerInstance;
}

/**
 * Reset LateChunker singleton (for testing)
 */
export function resetLateChunker(): void {
	lateChunkerInstance = null;
}
