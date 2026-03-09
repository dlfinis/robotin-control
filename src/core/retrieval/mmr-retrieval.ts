/**
 * Maximal Marginal Relevance (MMR) Retrieval
 *
 * Balances relevance with diversity to reduce redundancy in retrieval results.
 *
 * Formula: MMR = argmax[λ * Sim(query, doc) - (1-λ) * max(Sim(doc, selected_docs))]
 *
 * Where:
 * - λ (lambda) = trade-off parameter between relevance and diversity
 * - Sim(query, doc) = relevance score
 * - Sim(doc, selected_docs) = similarity to already selected documents
 *
 * Benefits:
 * - Reduces redundant information
 * - Provides diverse perspectives
 * - Improves coverage of different aspects of the query
 */

import type { RetrievedChunk } from "../query/retrieval.service";
import { logger } from "../utils/logger";

const COMPONENT = "MMRRetrieval";

/**
 * Configuration for MMR
 */
export interface MMRConfig {
	/** Trade-off between relevance and diversity (0.0-1.0) */
	lambda: number;
	/** Number of results to return */
	topK: number;
	/** Enable/disable MMR */
	enabled: boolean;
}

/**
 * Default configuration
 */
export const DEFAULT_MMR_CONFIG: MMRConfig = {
	lambda: 0.7, // 70% relevance, 30% diversity
	topK: 10,
	enabled: true,
};

/**
 * MMR result with diversity info
 */
export interface MMRResult extends RetrievedChunk {
	/** Whether this result was selected for diversity */
	selectedForDiversity: boolean;
	/** Maximum similarity to already selected chunks */
	maxSimilarityToSelected: number;
	/** MMR score (combined relevance and diversity) */
	mmrScore: number;
}

/**
 * MMR Retrieval
 */
export class MMRRetrieval {
	private config: MMRConfig;

	constructor(config: Partial<MMRConfig> = {}) {
		this.config = { ...DEFAULT_MMR_CONFIG, ...config };
	}

	/**
	 * Apply MMR to retrieval results
	 *
	 * @param query - Original query
	 * @param candidates - Retrieved chunks sorted by relevance
	 * @returns Diverse results with MMR scores
	 */
	applyMMR(query: string, candidates: RetrievedChunk[]): MMRResult[] {
		if (!this.config.enabled || candidates.length <= 1) {
			logger.debug(COMPONENT, "MMR disabled or not enough candidates");
			return candidates.map((c, i) => ({
				...c,
				selectedForDiversity: i < this.config.topK,
				maxSimilarityToSelected: 0,
				mmrScore: c.relevance,
			}));
		}

		const startTime = Date.now();
		logger.info(COMPONENT, "Applying MMR", {
			candidateCount: candidates.length,
			lambda: this.config.lambda,
			topK: this.config.topK,
		});

		// Selected and remaining candidates
		const selected: MMRResult[] = [];
		const remaining: RetrievedChunk[] = [...candidates];

		// Select first candidate (highest relevance)
		if (remaining.length > 0) {
			const first = remaining.shift()!;
			selected.push({
				...first,
				selectedForDiversity: true,
				maxSimilarityToSelected: 0,
				mmrScore: first.relevance,
			});
		}

		// Iteratively select remaining candidates
		while (selected.length < this.config.topK && remaining.length > 0) {
			let bestMMRScore = Number.NEGATIVE_INFINITY;
			let bestIndex = -1;
			let bestMaxSim = 0;

			// Calculate MMR score for each remaining candidate
			for (let i = 0; i < remaining.length; i++) {
				const candidate = remaining[i];

				// Relevance component
				const relevanceScore = candidate.relevance;

				// Diversity component: max similarity to already selected
				const maxSim = this.calculateMaxSimilarity(candidate, selected);

				// MMR formula
				const mmrScore = this.config.lambda * relevanceScore - (1 - this.config.lambda) * maxSim;

				if (mmrScore > bestMMRScore) {
					bestMMRScore = mmrScore;
					bestIndex = i;
					bestMaxSim = maxSim;
				}
			}

			if (bestIndex >= 0) {
				const selectedCandidate = remaining.splice(bestIndex, 1)[0];
				selected.push({
					...selectedCandidate,
					selectedForDiversity: bestMaxSim > 0.5, // Mark if selected primarily for diversity
					maxSimilarityToSelected: bestMaxSim,
					mmrScore: bestMMRScore,
				});
			}
		}

		const duration = Date.now() - startTime;
		logger.info(COMPONENT, "MMR completed", {
			selectedCount: selected.length,
			diversitySelections: selected.filter((s) => s.selectedForDiversity).length,
			durationMs: duration,
		});

		return selected;
	}

	/**
	 * Calculate maximum similarity to already selected chunks
	 */
	private calculateMaxSimilarity(candidate: RetrievedChunk, selected: MMRResult[]): number {
		let maxSim = 0;

		for (const s of selected) {
			const sim = this.calculateSimilarity(candidate, s);
			if (sim > maxSim) {
				maxSim = sim;
			}
		}

		return maxSim;
	}

	/**
	 * Calculate similarity between two chunks
	 *
	 * Uses multiple signals:
	 * - Content overlap (Jaccard)
	 * - Same document
	 * - Embedding similarity (if available)
	 */
	private calculateSimilarity(a: RetrievedChunk, b: MMRResult): number {
		// Content similarity using Jaccard coefficient
		const contentSim = this.jaccardSimilarity(a.content.toLowerCase(), b.content.toLowerCase());

		// Same document bonus
		const sameDocBonus = a.documentId === b.documentId ? 0.2 : 0;

		// Combine similarities
		return Math.min(1, contentSim + sameDocBonus);
	}

	/**
	 * Calculate Jaccard similarity between two strings
	 */
	private jaccardSimilarity(a: string, b: string): number {
		// Extract words (shingles could be used for better results)
		const wordsA = new Set(a.split(/\s+/).filter((w) => w.length > 3));
		const wordsB = new Set(b.split(/\s+/).filter((w) => w.length > 3));

		if (wordsA.size === 0 && wordsB.size === 0) {
			return 1;
		}

		const intersection = new Set([...wordsA].filter((w) => wordsB.has(w)));
		const union = new Set([...wordsA, ...wordsB]);

		return intersection.size / union.size;
	}

	/**
	 * Calculate diversity metrics for results
	 */
	calculateDiversityMetrics(results: MMRResult[]): {
		avgPairwiseSimilarity: number;
		minPairwiseSimilarity: number;
		maxPairwiseSimilarity: number;
		diversityScore: number;
	} {
		if (results.length < 2) {
			return {
				avgPairwiseSimilarity: 0,
				minPairwiseSimilarity: 0,
				maxPairwiseSimilarity: 0,
				diversityScore: 1,
			};
		}

		let totalSim = 0;
		let minSim = 1;
		let maxSim = 0;
		let pairCount = 0;

		for (let i = 0; i < results.length; i++) {
			for (let j = i + 1; j < results.length; j++) {
				const sim = this.jaccardSimilarity(
					results[i].content.toLowerCase(),
					results[j].content.toLowerCase(),
				);
				totalSim += sim;
				minSim = Math.min(minSim, sim);
				maxSim = Math.max(maxSim, sim);
				pairCount++;
			}
		}

		const avgSim = totalSim / pairCount;

		return {
			avgPairwiseSimilarity: avgSim,
			minPairwiseSimilarity: minSim,
			maxPairwiseSimilarity: maxSim,
			diversityScore: 1 - avgSim, // Higher is more diverse
		};
	}

	/**
	 * Update configuration
	 */
	updateConfig(config: Partial<MMRConfig>): void {
		this.config = { ...this.config, ...config };
		logger.info(COMPONENT, "Configuration updated", { config: this.config });
	}

	/**
	 * Get current configuration
	 */
	getConfig(): MMRConfig {
		return { ...this.config };
	}
}

// Singleton instance
let mmrInstance: MMRRetrieval | null = null;

/**
 * Get MMRRetrieval singleton
 */
export function getMMRRetrieval(config?: Partial<MMRConfig>): MMRRetrieval {
	if (!mmrInstance) {
		mmrInstance = new MMRRetrieval(config);
	}
	return mmrInstance;
}

/**
 * Reset singleton (for testing)
 */
export function resetMMRRetrieval(): void {
	mmrInstance = null;
}
