/**
 * Few-Shot Prompting Service
 *
 * Dynamically retrieves similar successful past queries to include as examples.
 * Much cheaper than fine-tuning, uses existing feedback data.
 *
 * @module Alfrederix/Prompts
 */

import { getFeedbackService } from "@/core/feedback";
import type { FeedbackEntry } from "@/core/feedback/types";
import { getLogger } from "@/utils/logger";

const logger = getLogger().child({ module: "FewShotService" });

/**
 * Few-shot example
 */
export interface FewShotExample {
	query: string;
	response: string;
	similarity: number;
	context?: string;
}

/**
 * Dynamic few-shot configuration
 */
export interface FewShotConfig {
	maxExamples: number;
	minSimilarity: number;
	maxTotalTokens: number;
	projectId?: string;
	timeDecay?: "none" | "linear" | "exponential";
}

/**
 * Few-Shot Prompting Service
 *
 * Retrieves similar successful past queries and includes them as examples
 * in the system prompt. Much cheaper than fine-tuning.
 */
export class FewShotService {
	private feedbackService = getFeedbackService();

	private readonly defaultConfig: FewShotConfig = {
		maxExamples: 3,
		minSimilarity: 0.75,
		maxTotalTokens: 2000,
		timeDecay: "linear",
	};

	/**
	 * Build enhanced system prompt with few-shot examples
	 */
	async buildPromptWithExamples(
		basePrompt: string,
		currentQuery: string,
		config: Partial<FewShotConfig> = {},
	): Promise<{ prompt: string; examples: FewShotExample[] }> {
		const mergedConfig = { ...this.defaultConfig, ...config };

		logger.debug({ query: currentQuery }, "Building few-shot prompt");

		try {
			// 1. Find similar successful past queries
			const examples = await this.findSimilarExamples(currentQuery, mergedConfig);

			if (examples.length === 0) {
				logger.debug("No similar examples found, using base prompt");
				return { prompt: basePrompt, examples: [] };
			}

			// 2. Build enhanced prompt
			const enhancedPrompt = this.injectExamples(basePrompt, examples);

			logger.info(
				{
					exampleCount: examples.length,
					avgSimilarity: examples.reduce((s, e) => s + e.similarity, 0) / examples.length,
				},
				"Few-shot prompt built",
			);

			return { prompt: enhancedPrompt, examples };
		} catch (error) {
			logger.error({ error }, "Failed to build few-shot prompt");
			return { prompt: basePrompt, examples: [] };
		}
	}

	/**
	 * Find similar successful examples from feedback
	 */
	private async findSimilarExamples(
		query: string,
		config: FewShotConfig,
	): Promise<FewShotExample[]> {
		// Get positive feedback entries
		const feedbackEntries = await this.feedbackService.getFeedbackEntries({
			projectId: config.projectId,
			rating: "positive",
			limit: 50,
		});

		if (feedbackEntries.length === 0) {
			return [];
		}

		// Calculate similarity scores
		const scored = await Promise.all(
			feedbackEntries.map(async (entry) => ({
				entry,
				similarity: this.calculateSimilarity(query, entry.query),
			})),
		);

		// Filter and sort by similarity
		const filtered = scored
			.filter((s) => s.similarity >= config.minSimilarity)
			.sort((a, b) => b.similarity - a.similarity)
			.slice(0, config.maxExamples);

		// Apply time decay if configured
		const withDecay = this.applyTimeDecay(filtered, config.timeDecay);

		return withDecay.map(({ entry, similarity }) => ({
			query: entry.query,
			response: entry.response,
			similarity,
			context: undefined,
		}));
	}

	/**
	 * Calculate similarity between queries
	 */
	private calculateSimilarity(query1: string, query2: string): number {
		// Simple approach: use vector similarity if available
		try {
			// Normalize and tokenize
			const tokens1 = this.tokenize(query1);
			const tokens2 = this.tokenize(query2);

			// Jaccard similarity (intersection / union)
			const intersection = new Set([...tokens1].filter((t) => tokens2.has(t)));
			const union = new Set([...tokens1, ...tokens2]);

			return intersection.size / union.size;
		} catch {
			// Fallback: simple string similarity
			return this.stringSimilarity(query1, query2);
		}
	}

	/**
	 * Tokenize text for comparison
	 */
	private tokenize(text: string): Set<string> {
		return new Set(
			text
				.toLowerCase()
				.replace(/[^\w\s]/g, " ")
				.split(/\s+/)
				.filter((t) => t.length > 2),
		);
	}

	/**
	 * Simple string similarity (Levenshtein-based)
	 */
	private stringSimilarity(s1: string, s2: string): number {
		const longer = s1.length > s2.length ? s1 : s2;
		const shorter = s1.length > s2.length ? s2 : s1;

		if (longer.length === 0) return 1.0;

		const distance = this.levenshteinDistance(longer, shorter);
		return (longer.length - distance) / longer.length;
	}

	/**
	 * Levenshtein distance
	 */
	private levenshteinDistance(s1: string, s2: string): number {
		const matrix: number[][] = [];

		for (let i = 0; i <= s2.length; i++) {
			matrix[i] = [i];
		}

		for (let j = 0; j <= s1.length; j++) {
			matrix[0][j] = j;
		}

		for (let i = 1; i <= s2.length; i++) {
			for (let j = 1; j <= s1.length; j++) {
				if (s2.charAt(i - 1) === s1.charAt(j - 1)) {
					matrix[i][j] = matrix[i - 1][j - 1];
				} else {
					matrix[i][j] = Math.min(
						matrix[i - 1][j - 1] + 1,
						matrix[i][j - 1] + 1,
						matrix[i - 1][j] + 1,
					);
				}
			}
		}

		return matrix[s2.length][s1.length];
	}

	/**
	 * Apply time decay to similarity scores
	 */
	private applyTimeDecay(
		scored: { entry: FeedbackEntry; similarity: number }[],
		decay: "none" | "linear" | "exponential" | undefined,
	): { entry: FeedbackEntry; similarity: number }[] {
		if (decay === "none" || !decay) return scored;

		const now = Date.now();
		const maxAge = 90 * 24 * 60 * 60 * 1000; // 90 days

		return scored.map(({ entry, similarity }) => {
			const age = now - new Date(entry.timestamp).getTime();
			const ageFactor = Math.min(age / maxAge, 1);

			let decayMultiplier: number;
			if (decay === "linear") {
				decayMultiplier = 1 - ageFactor * 0.3; // Max 30% penalty
			} else {
				// exponential
				decayMultiplier = Math.exp(-ageFactor * 0.5);
			}

			return {
				entry,
				similarity: similarity * decayMultiplier,
			};
		});
	}

	/**
	 * Inject examples into base prompt
	 */
	private injectExamples(basePrompt: string, examples: FewShotExample[]): string {
		const parts: string[] = [basePrompt];

		parts.push(
			"\n\nHere are some examples of how to answer questions based on the knowledge base:",
		);
		parts.push("(These are real examples from previous successful interactions)\n");

		examples.forEach((example, index) => {
			parts.push(
				`\n--- Example ${index + 1} (similarity: ${Math.round(example.similarity * 100)}%) ---`,
			);
			parts.push(`Question: ${example.query}`);
			if (example.context) {
				parts.push(`Context: ${example.context}`);
			}
			parts.push(`Answer: ${this.truncate(example.response, 500)}`);
		});

		parts.push("\n---");
		parts.push("Now answer the user's question following the style and format of these examples.");

		return parts.join("\n");
	}

	/**
	 * Truncate text to max length
	 */
	private truncate(text: string, maxLength: number): string {
		if (text.length <= maxLength) return text;
		return `${text.substring(0, maxLength)}...`;
	}

	/**
	 * Get statistics about available examples
	 */
	async getStats(projectId?: string): Promise<{
		totalPositiveFeedback: number;
		averageQueryLength: number;
		averageResponseLength: number;
		topQueryPatterns: string[];
	}> {
		const entries = await this.feedbackService.getFeedbackEntries({
			projectId,
			rating: "positive",
			limit: 1000,
		});

		if (entries.length === 0) {
			return {
				totalPositiveFeedback: 0,
				averageQueryLength: 0,
				averageResponseLength: 0,
				topQueryPatterns: [],
			};
		}

		const avgQueryLength = entries.reduce((sum, e) => sum + e.query.length, 0) / entries.length;
		const avgResponseLength =
			entries.reduce((sum, e) => sum + e.response.length, 0) / entries.length;

		// Extract common patterns (simple approach)
		const words = entries.flatMap((e) =>
			e.query
				.toLowerCase()
				.split(/\s+/)
				.filter((w) => w.length > 4),
		);
		const wordFreq = new Map<string, number>();
		words.forEach((w) => wordFreq.set(w, (wordFreq.get(w) || 0) + 1));
		const topPatterns = Array.from(wordFreq.entries())
			.sort((a, b) => b[1] - a[1])
			.slice(0, 10)
			.map(([word]) => word);

		return {
			totalPositiveFeedback: entries.length,
			averageQueryLength: Math.round(avgQueryLength),
			averageResponseLength: Math.round(avgResponseLength),
			topQueryPatterns: topPatterns,
		};
	}
}

// Singleton instance
let serviceInstance: FewShotService | null = null;

export function getFewShotService(): FewShotService {
	if (!serviceInstance) {
		serviceInstance = new FewShotService();
	}
	return serviceInstance;
}

export function resetFewShotService(): void {
	serviceInstance = null;
}
