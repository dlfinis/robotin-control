/**
 * HyDE (Hypothetical Document Embeddings)
 *
 * Query expansion technique that generates a hypothetical answer/document
 * and uses its embedding for retrieval instead of the original query.
 *
 * Key insight: The embedding of a hypothetical answer is often closer to
 * relevant documents in vector space than the embedding of the question.
 *
 * Process:
 * 1. User asks: "What is the population of Berlin?"
 * 2. Generate hypothetical answer: "Berlin has a population of 3.8 million..."
 * 3. Embed the hypothetical answer
 * 4. Retrieve using this embedding
 * 5. (Optional) Re-rank with original query
 *
 * Impact: +10-25% improvement in recall
 *
 * Reference: https://arxiv.org/abs/2212.10496
 */

import { logger } from "../utils/logger";

const COMPONENT = "HyDEExpansion";

/**
 * HyDE configuration
 */
export interface HyDEConfig {
	/** Enable/disable HyDE */
	enabled: boolean;
	/** Number of hypothetical documents to generate */
	numHypotheticalDocs: number;
	/** Temperature for generation */
	temperature: number;
	/** Maximum tokens for hypothetical document */
	maxTokens: number;
	/** Prompt template for generating hypothetical document */
	promptTemplate: string;
	/** Whether to use original query as fallback */
	useFallback: boolean;
	/** Confidence threshold for using HyDE vs fallback */
	confidenceThreshold: number;
}

/**
 * Default configuration
 */
export const DEFAULT_HYDE_CONFIG: HyDEConfig = {
	enabled: true,
	numHypotheticalDocs: 1,
	temperature: 0.7,
	maxTokens: 200,
	promptTemplate: `Please write a passage to answer the question.
Question: {query}
Passage:`,
	useFallback: true,
	confidenceThreshold: 0.5,
};

/**
 * HyDE result
 */
export interface HyDEResult {
	/** Original query */
	originalQuery: string;
	/** Hypothetical document text */
	hypotheticalDoc: string;
	/** Confidence score */
	confidence: number;
	/** Whether HyDE was used (vs fallback) */
	usedHyDE: boolean;
	/** Alternative queries generated (if multiple) */
	alternatives?: string[];
}

/**
 * HyDE Query Expansion Service
 */
export class HyDEExpansion {
	private config: HyDEConfig;

	constructor(config: Partial<HyDEConfig> = {}) {
		this.config = { ...DEFAULT_HYDE_CONFIG, ...config };
	}

	/**
	 * Expand query using HyDE
	 *
	 * @param query - Original user query
	 * @param generateFn - Function to generate hypothetical document
	 * @returns HyDE result with hypothetical document
	 */
	async expandQuery(
		query: string,
		generateFn: (
			prompt: string,
			options: { temperature: number; maxTokens: number },
		) => Promise<string>,
	): Promise<HyDEResult> {
		if (!this.config.enabled) {
			logger.debug(COMPONENT, "HyDE disabled, returning original query");
			return {
				originalQuery: query,
				hypotheticalDoc: query,
				confidence: 1.0,
				usedHyDE: false,
			};
		}

		const startTime = Date.now();
		logger.info(COMPONENT, "Starting HyDE expansion", {
			query: query.substring(0, 50),
			numDocs: this.config.numHypotheticalDocs,
		});

		try {
			// Generate hypothetical document(s)
			const hypotheticalDocs: string[] = [];

			for (let i = 0; i < this.config.numHypotheticalDocs; i++) {
				const prompt = this.config.promptTemplate.replace("{query}", query);

				const doc = await generateFn(prompt, {
					temperature: this.config.temperature + i * 0.1, // Vary temperature for diversity
					maxTokens: this.config.maxTokens,
				});

				if (doc && doc.trim().length > 0) {
					hypotheticalDocs.push(doc.trim());
				}
			}

			if (hypotheticalDocs.length === 0) {
				throw new Error("No hypothetical documents generated");
			}

			// Select best or combine
			const bestDoc = this.selectBestHypotheticalDoc(hypotheticalDocs, query);
			const confidence = this.calculateConfidence(bestDoc, query);

			// Decide whether to use HyDE or fallback
			const usedHyDE = confidence >= this.config.confidenceThreshold;

			const result: HyDEResult = {
				originalQuery: query,
				hypotheticalDoc: usedHyDE ? bestDoc : query,
				confidence,
				usedHyDE,
				alternatives: hypotheticalDocs.length > 1 ? hypotheticalDocs : undefined,
			};

			const duration = Date.now() - startTime;
			logger.info(COMPONENT, "HyDE expansion completed", {
				usedHyDE,
				confidence,
				docLength: bestDoc.length,
				durationMs: duration,
			});

			return result;
		} catch (error) {
			logger.error(COMPONENT, "HyDE expansion failed", {
				error: error instanceof Error ? error.message : error,
				query: query.substring(0, 50),
			});

			if (this.config.useFallback) {
				logger.info(COMPONENT, "Falling back to original query");
				return {
					originalQuery: query,
					hypotheticalDoc: query,
					confidence: 0,
					usedHyDE: false,
				};
			}

			throw error;
		}
	}

	/**
	 * Generate multiple query variations
	 */
	async generateQueryVariations(
		query: string,
		generateFn: (
			prompt: string,
			options: { temperature: number; maxTokens: number },
		) => Promise<string>,
		numVariations = 3,
	): Promise<string[]> {
		const variations: string[] = [query]; // Always include original

		const prompt = `Generate ${numVariations} different ways to ask the following question. 
Each variation should be semantically equivalent but phrased differently.

Original: "${query}"

Variations:
1.`;

		try {
			const response = await generateFn(prompt, {
				temperature: 0.8,
				maxTokens: 200,
			});

			// Parse variations from response
			const lines = response.split("\n").filter((line) => line.trim());
			for (const line of lines) {
				const clean = line.replace(/^\d+\.\s*/, "").trim();
				if (clean && clean !== query && !variations.includes(clean)) {
					variations.push(clean);
				}
			}
		} catch (error) {
			logger.warn(COMPONENT, "Failed to generate variations", { error });
		}

		return variations.slice(0, numVariations + 1);
	}

	/**
	 * Step-back prompting: Abstract query to higher-level concept
	 */
	async stepBackQuery(
		query: string,
		generateFn: (
			prompt: string,
			options: { temperature: number; maxTokens: number },
		) => Promise<string>,
	): Promise<{ original: string; stepBack: string }> {
		const prompt = `You are an expert at analyzing questions. Given a specific question, identify the broader, more general principle or concept that would help answer it.

Specific Question: "${query}"

General Principle/Concept:`;

		try {
			const stepBack = await generateFn(prompt, {
				temperature: 0.3,
				maxTokens: 100,
			});

			return {
				original: query,
				stepBack: stepBack.trim(),
			};
		} catch (error) {
			logger.warn(COMPONENT, "Step-back failed, using original", { error });
			return {
				original: query,
				stepBack: query,
			};
		}
	}

	/**
	 * Decompose complex query into sub-queries
	 */
	async decomposeQuery(
		query: string,
		generateFn: (
			prompt: string,
			options: { temperature: number; maxTokens: number },
		) => Promise<string>,
	): Promise<{ original: string; subQueries: string[] }> {
		const prompt = `Decompose the following complex question into 2-3 simpler sub-questions that would help answer it.

Complex Question: "${query}"

Sub-questions:
1.`;

		try {
			const response = await generateFn(prompt, {
				temperature: 0.3,
				maxTokens: 200,
			});

			const subQueries: string[] = [];
			const lines = response.split("\n").filter((line) => line.trim());

			for (const line of lines) {
				const clean = line.replace(/^\d+\.\s*/, "").trim();
				if (clean) {
					subQueries.push(clean);
				}
			}

			return {
				original: query,
				subQueries: subQueries.length > 0 ? subQueries : [query],
			};
		} catch (error) {
			logger.warn(COMPONENT, "Decomposition failed, using original", { error });
			return {
				original: query,
				subQueries: [query],
			};
		}
	}

	/**
	 * Select best hypothetical document
	 */
	private selectBestHypotheticalDoc(docs: string[], query: string): string {
		if (docs.length === 1) {
			return docs[0];
		}

		// Simple heuristic: prefer longer docs that contain query terms
		const queryTerms = query
			.toLowerCase()
			.split(/\s+/)
			.filter((t) => t.length > 3);

		let bestDoc = docs[0];
		let bestScore = 0;

		for (const doc of docs) {
			const docLower = doc.toLowerCase();
			let score = doc.length; // Prefer longer docs

			// Bonus for containing query terms
			for (const term of queryTerms) {
				if (docLower.includes(term)) {
					score += 10;
				}
			}

			if (score > bestScore) {
				bestScore = score;
				bestDoc = doc;
			}
		}

		return bestDoc;
	}

	/**
	 * Calculate confidence in hypothetical document
	 */
	private calculateConfidence(doc: string, query: string): number {
		const queryTerms = query
			.toLowerCase()
			.split(/\s+/)
			.filter((t) => t.length > 3);
		const docLower = doc.toLowerCase();

		let matchedTerms = 0;
		for (const term of queryTerms) {
			if (docLower.includes(term)) {
				matchedTerms++;
			}
		}

		// Confidence based on term overlap and doc length
		const termOverlap = queryTerms.length > 0 ? matchedTerms / queryTerms.length : 0;
		const lengthScore = Math.min(1, doc.length / 100); // Prefer docs of reasonable length

		return termOverlap * 0.7 + lengthScore * 0.3;
	}

	/**
	 * Update configuration
	 */
	updateConfig(config: Partial<HyDEConfig>): void {
		this.config = { ...this.config, ...config };
		logger.info(COMPONENT, "Configuration updated", { config: this.config });
	}

	/**
	 * Get current configuration
	 */
	getConfig(): HyDEConfig {
		return { ...this.config };
	}
}

// Singleton instance
let hydeInstance: HyDEExpansion | null = null;

/**
 * Get HyDEExpansion singleton
 */
export function getHyDEExpansion(config?: Partial<HyDEConfig>): HyDEExpansion {
	if (!hydeInstance) {
		hydeInstance = new HyDEExpansion(config);
	}
	return hydeInstance;
}

/**
 * Reset singleton (for testing)
 */
export function resetHyDEExpansion(): void {
	hydeInstance = null;
}
