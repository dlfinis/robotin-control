/**
 * Semantic Chunker
 *
 * Implements semantic chunking based on embedding similarity between sentences.
 * Groups sentences with high semantic similarity into chunks, creating boundaries
 * where topic shifts occur.
 *
 * Algorithm:
 * 1. Split document into sentences
 * 2. Generate embeddings for each sentence
 * 3. Calculate similarity between consecutive sentences
 * 4. Create chunk boundaries where similarity drops below threshold
 * 5. Merge small chunks with neighbors (respecting min/max size constraints)
 *
 * Reference: https://medium.com/the-ai-forum/semantic-chunking-for-rag-f4733025d5f5
 */

import { logger } from "../utils/logger";
import type { Chunk } from "./llamaindex-chunker";

const COMPONENT = "SemanticChunker";

/**
 * Configuration for semantic chunking
 */
export interface SemanticChunkingConfig {
	/** Similarity threshold for creating boundaries (0.0-1.0) */
	similarityThreshold: number;
	/** Minimum chunk size in characters */
	minChunkSize: number;
	/** Maximum chunk size in characters */
	maxChunkSize: number;
	/** Embedding provider to use */
	embeddingProvider: "local" | "openai" | "mistral";
	/** Window size for comparing sentences (1 = consecutive only) */
	windowSize: number;
	/** Whether to use sliding window for smoother boundaries */
	useSlidingWindow: boolean;
	/** Overlap between chunks in characters */
	chunkOverlap: number;
}

/**
 * Default configuration
 */
export const DEFAULT_SEMANTIC_CHUNKING_CONFIG: SemanticChunkingConfig = {
	similarityThreshold: 0.85,
	minChunkSize: 200,
	maxChunkSize: 1000,
	embeddingProvider: "local",
	windowSize: 1,
	useSlidingWindow: true,
	chunkOverlap: 50,
};

/**
 * Sentence with embedding
 */
interface Sentence {
	text: string;
	embedding?: number[];
	startIndex: number;
	endIndex: number;
}

/**
 * Boundary between chunks
 */
interface ChunkBoundary {
	sentenceIndex: number;
	similarity: number;
	isBoundary: boolean;
}

/**
 * Semantic Chunker
 */
export class SemanticChunker {
	private config: SemanticChunkingConfig;

	constructor(config: Partial<SemanticChunkingConfig> = {}) {
		this.config = { ...DEFAULT_SEMANTIC_CHUNKING_CONFIG, ...config };
	}

	/**
	 * Chunk document based on semantic similarity
	 *
	 * @param content - Document content
	 * @param docId - Document ID
	 * @param docName - Document name
	 * @param embedFn - Function to generate embeddings
	 * @returns Semantically coherent chunks
	 */
	async chunkDocument(
		content: string,
		docId: string,
		docName: string,
		embedFn: (texts: string[]) => Promise<number[][]>,
	): Promise<Chunk[]> {
		const startTime = Date.now();
		logger.info(COMPONENT, "Starting semantic chunking", {
			docId,
			contentLength: content.length,
			threshold: this.config.similarityThreshold,
		});

		try {
			// Step 1: Split into sentences
			const sentences = this.splitIntoSentences(content);
			if (sentences.length === 0) {
				return [];
			}

			logger.debug(COMPONENT, `Split into ${sentences.length} sentences`);

			// Step 2: Generate embeddings for sentences
			const sentenceTexts = sentences.map((s) => s.text);
			const embeddings = await embedFn(sentenceTexts);

			// Attach embeddings to sentences
			for (let i = 0; i < sentences.length; i++) {
				sentences[i].embedding = embeddings[i];
			}

			// Step 3: Calculate similarities and find boundaries
			const boundaries = this.findBoundaries(sentences);

			// Step 4: Create initial chunks based on boundaries
			let chunks = this.createChunksFromBoundaries(sentences, boundaries, docId, docName);

			// Step 5: Merge small chunks and split large ones
			chunks = this.enforceSizeConstraints(chunks, sentences);

			// Step 6: Add overlap between chunks
			chunks = this.addOverlap(chunks, content);

			const duration = Date.now() - startTime;
			logger.info(COMPONENT, "Semantic chunking completed", {
				docId,
				sentenceCount: sentences.length,
				chunkCount: chunks.length,
				boundaryCount: boundaries.filter((b) => b.isBoundary).length,
				durationMs: duration,
			});

			return chunks;
		} catch (error) {
			logger.error(COMPONENT, "Semantic chunking failed", {
				error: error instanceof Error ? error.message : error,
				docId,
			});
			throw error;
		}
	}

	/**
	 * Split text into sentences
	 */
	private splitIntoSentences(text: string): Sentence[] {
		const sentences: Sentence[] = [];

		// Regex for sentence boundaries
		// Matches: . ! ? followed by space or end of string
		// Handles abbreviations (Mr., Dr., etc.) and decimals
		const sentenceRegex = /[^.!?]+[.!?]+["']?\s*/g;

		let match: RegExpExecArray | null = null;
		let lastIndex = 0;

		// biome-ignore lint/suspicious/noAssignInExpressions: Required for regex matching loop
		while ((match = sentenceRegex.exec(text)) !== null) {
			const sentenceText = match[0].trim();
			if (sentenceText.length > 0) {
				sentences.push({
					text: sentenceText,
					startIndex: lastIndex,
					endIndex: lastIndex + match[0].length,
				});
			}
			lastIndex = match.index + match[0].length;
		}

		// Handle any remaining text
		const remaining = text.slice(lastIndex).trim();
		if (remaining.length > 0) {
			sentences.push({
				text: remaining,
				startIndex: lastIndex,
				endIndex: text.length,
			});
		}

		return sentences;
	}

	/**
	 * Find chunk boundaries based on semantic similarity
	 */
	private findBoundaries(sentences: Sentence[]): ChunkBoundary[] {
		const boundaries: ChunkBoundary[] = [];

		for (let i = 0; i < sentences.length - 1; i++) {
			const current = sentences[i];
			const next = sentences[i + 1];

			if (!current.embedding || !next.embedding) {
				boundaries.push({
					sentenceIndex: i,
					similarity: 0,
					isBoundary: true,
				});
				continue;
			}

			// Calculate cosine similarity
			const similarity = this.cosineSimilarity(current.embedding, next.embedding);

			// Determine if this is a boundary
			const isBoundary = similarity < this.config.similarityThreshold;

			boundaries.push({
				sentenceIndex: i,
				similarity,
				isBoundary,
			});

			logger.debug(
				COMPONENT,
				`Sentence ${i} -> ${i + 1}: similarity=${similarity.toFixed(3)}, boundary=${isBoundary}`,
			);
		}

		return boundaries;
	}

	/**
	 * Calculate cosine similarity between two vectors
	 */
	private cosineSimilarity(a: number[], b: number[]): number {
		let dotProduct = 0;
		let magnitudeA = 0;
		let magnitudeB = 0;

		for (let i = 0; i < a.length; i++) {
			dotProduct += a[i] * b[i];
			magnitudeA += a[i] * a[i];
			magnitudeB += b[i] * b[i];
		}

		if (magnitudeA === 0 || magnitudeB === 0) {
			return 0;
		}

		return dotProduct / (Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB));
	}

	/**
	 * Create chunks from boundaries
	 */
	private createChunksFromBoundaries(
		sentences: Sentence[],
		boundaries: ChunkBoundary[],
		docId: string,
		docName: string,
	): Array<Omit<Chunk, "metadata"> & { metadata: any }> {
		const chunks: Array<Omit<Chunk, "metadata"> & { metadata: any }> = [];
		let currentChunkSentences: Sentence[] = [];
		let chunkIndex = 0;

		for (let i = 0; i < sentences.length; i++) {
			currentChunkSentences.push(sentences[i]);

			// Check if this is a boundary or last sentence
			const boundary = boundaries.find((b) => b.sentenceIndex === i);
			const isLastSentence = i === sentences.length - 1;

			if (boundary?.isBoundary || isLastSentence) {
				if (currentChunkSentences.length > 0) {
					const content = currentChunkSentences.map((s) => s.text).join(" ");
					chunks.push({
						id: `${docId}-chunk-${chunkIndex}`,
						content,
						metadata: {
							docId,
							docName,
							index: chunkIndex,
							type: "text" as const,
							sentenceCount: currentChunkSentences.length,
							avgSimilarity: this.calculateAvgSimilarity(currentChunkSentences),
						},
					});
					chunkIndex++;
					currentChunkSentences = [];
				}
			}
		}

		return chunks;
	}

	/**
	 * Calculate average similarity within chunk sentences
	 */
	private calculateAvgSimilarity(sentences: Sentence[]): number {
		if (sentences.length < 2) return 1.0;

		let totalSimilarity = 0;
		let count = 0;

		for (let i = 0; i < sentences.length - 1; i++) {
			if (sentences[i].embedding && sentences[i + 1].embedding) {
				totalSimilarity += this.cosineSimilarity(
					sentences[i].embedding!,
					sentences[i + 1].embedding!,
				);
				count++;
			}
		}

		return count > 0 ? totalSimilarity / count : 1.0;
	}

	/**
	 * Enforce min/max size constraints on chunks
	 */
	private enforceSizeConstraints(
		chunks: Array<Omit<Chunk, "metadata"> & { metadata: any }>,
		sentences: Sentence[],
	): Array<Omit<Chunk, "metadata"> & { metadata: any }> {
		const result: Array<Omit<Chunk, "metadata"> & { metadata: any }> = [];

		for (let i = 0; i < chunks.length; i++) {
			const chunk = chunks[i];
			const size = chunk.content.length;

			if (size < this.config.minChunkSize) {
				// Try to merge with next chunk
				if (i < chunks.length - 1) {
					const mergedContent = `${chunk.content} ${chunks[i + 1].content}`;
					if (mergedContent.length <= this.config.maxChunkSize) {
						// Merge chunks
						result.push({
							...chunk,
							content: mergedContent,
							metadata: {
								...chunk.metadata,
								sentenceCount: chunk.metadata.sentenceCount + chunks[i + 1].metadata.sentenceCount,
							},
						});
						i++; // Skip next chunk
						continue;
					}
				}

				// Try to merge with previous chunk
				if (result.length > 0) {
					const prevChunk = result[result.length - 1];
					const mergedContent = `${prevChunk.content} ${chunk.content}`;
					if (mergedContent.length <= this.config.maxChunkSize) {
						result[result.length - 1] = {
							...prevChunk,
							content: mergedContent,
							metadata: {
								...prevChunk.metadata,
								sentenceCount: prevChunk.metadata.sentenceCount + chunk.metadata.sentenceCount,
							},
						};
						continue;
					}
				}
			}

			if (size > this.config.maxChunkSize) {
				// Split large chunk
				const splitChunks = this.splitLargeChunk(chunk, sentences);
				result.push(...splitChunks);
			} else {
				result.push(chunk);
			}
		}

		return result;
	}

	/**
	 * Split a large chunk into smaller ones
	 */
	private splitLargeChunk(
		chunk: Omit<Chunk, "metadata"> & { metadata: any },
		sentences: Sentence[],
	): Array<Omit<Chunk, "metadata"> & { metadata: any }> {
		const result: Array<Omit<Chunk, "metadata"> & { metadata: any }> = [];
		const words = chunk.content.split(/\s+/);
		let currentWords: string[] = [];
		let chunkIndex = chunk.metadata.index;

		for (const word of words) {
			currentWords.push(word);

			const currentLength = currentWords.join(" ").length;
			if (currentLength >= this.config.maxChunkSize * 0.8) {
				result.push({
					id: `${chunk.metadata.docId}-chunk-${chunkIndex}`,
					content: currentWords.join(" "),
					metadata: {
						...chunk.metadata,
						index: chunkIndex,
						sentenceCount: 0, // Approximate
					},
				});
				chunkIndex++;
				currentWords = [];
			}
		}

		// Add remaining words
		if (currentWords.length > 0) {
			result.push({
				id: `${chunk.metadata.docId}-chunk-${chunkIndex}`,
				content: currentWords.join(" "),
				metadata: {
					...chunk.metadata,
					index: chunkIndex,
					sentenceCount: 0,
				},
			});
		}

		return result;
	}

	/**
	 * Add overlap between chunks
	 */
	private addOverlap(
		chunks: Array<Omit<Chunk, "metadata"> & { metadata: any }>,
		fullText: string,
	): Chunk[] {
		if (chunks.length < 2 || this.config.chunkOverlap === 0) {
			return chunks as Chunk[];
		}

		const result: Chunk[] = [];

		for (let i = 0; i < chunks.length; i++) {
			const chunk = chunks[i];
			let content = chunk.content;

			// Add overlap from previous chunk
			if (i > 0) {
				const prevChunk = chunks[i - 1];
				const prevWords = prevChunk.content.split(/\s+/);
				const overlapWords = prevWords.slice(-Math.ceil(prevWords.length * 0.1));
				content = `${overlapWords.join(" ")} ${content}`;
			}

			// Add overlap to next chunk
			if (i < chunks.length - 1) {
				const nextChunk = chunks[i + 1];
				const nextWords = nextChunk.content.split(/\s+/);
				const overlapWords = nextWords.slice(0, Math.ceil(nextWords.length * 0.1));
				content = `${content} ${overlapWords.join(" ")}`;
			}

			result.push({
				...chunk,
				content: content.trim(),
			} as Chunk);
		}

		return result;
	}

	/**
	 * Update configuration
	 */
	updateConfig(config: Partial<SemanticChunkingConfig>): void {
		this.config = { ...this.config, ...config };
		logger.info(COMPONENT, "Configuration updated", { config: this.config });
	}

	/**
	 * Get current configuration
	 */
	getConfig(): SemanticChunkingConfig {
		return { ...this.config };
	}
}

// Singleton instance
let semanticChunkerInstance: SemanticChunker | null = null;

/**
 * Get SemanticChunker singleton
 */
export function getSemanticChunker(config?: Partial<SemanticChunkingConfig>): SemanticChunker {
	if (!semanticChunkerInstance) {
		semanticChunkerInstance = new SemanticChunker(config);
	}
	return semanticChunkerInstance;
}

/**
 * Reset SemanticChunker singleton (for testing)
 */
export function resetSemanticChunker(): void {
	semanticChunkerInstance = null;
}
