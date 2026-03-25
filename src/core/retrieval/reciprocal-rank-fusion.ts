/**
 * Reciprocal Rank Fusion (RRF)
 *
 * A method for combining multiple ranked lists into a single fused ranking.
 * RRF is particularly effective for combining results from different retrieval
 * methods (e.g., vector search + BM25) because it doesn't require score normalization.
 *
 * Formula: RRF_score(d) = Σ 1/(k + rank_i(d))
 *
 * Where:
 * - k = 60 (constant that prevents dominance of top ranks)
 * - rank_i(d) = rank of document d in method i
 *
 * Benefits:
 * 1. No score normalization needed
 * 2. Handles different score scales naturally
 * 3. Top ranks matter more (diminishing returns)
 * 4. Simple and efficient to compute
 *
 * Reference: https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf
 *
 * @module Alfrederix/Retrieval
 */

import { getLogger } from "@/utils/logger";

const COMPONENT = "ReciprocalRankFusion";
const logger = getLogger().child({ module: COMPONENT });

/**
 * Default RRF constant (k)
 * A value of 60 is commonly used and works well in practice
 */
export const DEFAULT_RRF_K = 60;

/**
 * Ranked result from a single retrieval method
 */
export interface RankedResult<T = unknown> {
	/** Unique document identifier */
	id: string;
	/** Original score from retrieval method */
	score: number;
	/** Rank position (1-based) */
	rank: number;
	/** Original data */
	data: T;
}

/**
 * Fused result combining multiple rankings
 */
export interface FusedResult<T = unknown> {
	/** Unique document identifier */
	id: string;
	/** RRF fusion score */
	fusedScore: number;
	/** Individual rankings from each method */
	rankings: Array<{
		/** Method name (e.g., "vector", "bm25") */
		method: string;
		/** Rank in this method (undefined if not present) */
		rank?: number;
		/** Score in this method (undefined if not present) */
		score?: number;
	}>;
	/** Original data from the primary source */
	data: T;
}

/**
 * Configuration for RRF fusion
 */
export interface RRFFusionConfig {
	/** RRF constant (k) - prevents dominance of top ranks */
	k: number;
	/** Weights for each method (method name -> weight) */
	methodWeights: Map<string, number>;
	/** Whether to include documents that appear in only one method */
	includeSingleMethodDocs: boolean;
}

/**
 * Default RRF configuration
 */
export const DEFAULT_RRF_CONFIG: RRFFusionConfig = {
	k: DEFAULT_RRF_K,
	methodWeights: new Map(), // Empty means equal weights
	includeSingleMethodDocs: true,
};

/**
 * Fuse multiple ranked lists using Reciprocal Rank Fusion
 *
 * @param rankedLists - Object mapping method names to ranked results
 * @param config - RRF configuration
 * @returns Fused and ranked results
 *
 * @example
 * ```typescript
 * const vectorResults = [
 *   { id: "doc1", score: 0.95, rank: 1, data: {...} },
 *   { id: "doc2", score: 0.85, rank: 2, data: {...} },
 * ];
 *
 * const bm25Results = [
 *   { id: "doc2", score: 12.5, rank: 1, data: {...} },
 *   { id: "doc3", score: 10.2, rank: 2, data: {...} },
 * ];
 *
 * const fused = fuseRankings({
 *   vector: vectorResults,
 *   bm25: bm25Results,
 * });
 *
 * // Results sorted by fused score
 * // doc2: 1/(60+2) + 1/(60+1) = 0.0328
 * // doc1: 1/(60+1) + 0 = 0.0164
 * // doc3: 0 + 1/(60+2) = 0.0161
 * ```
 */
export function fuseRankings<T>(
	rankedLists: Record<string, RankedResult<T>[]>,
	config: Partial<RRFFusionConfig> = {},
): FusedResult<T>[] {
	const fullConfig = { ...DEFAULT_RRF_CONFIG, ...config };
	const k = fullConfig.k;

	logger.debug("Starting RRF fusion", {
		methods: Object.keys(rankedLists),
		k,
	});

	// Collect all document scores
	const docScores = new Map<
		string,
		{ score: number; rankings: Map<string, { rank: number; score: number }> }
	>();

	for (const [methodName, results] of Object.entries(rankedLists)) {
		// Get weight for this method (default to 1.0)
		const weight = fullConfig.methodWeights.get(methodName) ?? 1.0;

		for (const result of results) {
			const existing = docScores.get(result.id);

			if (!existing) {
				const rankings = new Map<string, { rank: number; score: number }>();
				rankings.set(methodName, { rank: result.rank, score: result.score });

				docScores.set(result.id, {
					score: (weight * 1.0) / (k + result.rank),
					rankings,
				});
			} else {
				// Add weighted RRF score
				existing.score += (weight * 1.0) / (k + result.rank);
				existing.rankings.set(methodName, { rank: result.rank, score: result.score });
			}
		}
	}

	// Filter out documents that only appear in one method (if configured)
	let filteredScores = Array.from(docScores.entries());
	if (!fullConfig.includeSingleMethodDocs) {
		filteredScores = filteredScores.filter(([_, data]) => data.rankings.size > 1);
	}

	// Sort by fused score (descending)
	filteredScores.sort((a, b) => b[1].score - a[1].score);

	// Build results
	const fusedResults: FusedResult<T>[] = filteredScores.map(([id, data], index) => {
		// Find the primary data (from the first method that has it)
		let primaryData: T | undefined;
		for (const methodName of Object.keys(rankedLists)) {
			const methodResults = rankedLists[methodName];
			const found = methodResults.find((r) => r.id === id);
			if (found) {
				primaryData = found.data;
				break;
			}
		}

		return {
			id,
			fusedScore: data.score,
			rankings: Array.from(data.rankings.entries()).map(([method, rankData]) => ({
				method,
				rank: rankData.rank,
				score: rankData.score,
			})),
			data: primaryData!,
		};
	});

	logger.debug("RRF fusion completed", {
		inputResults: Object.values(rankedLists).reduce((sum, list) => sum + list.length, 0),
		outputResults: fusedResults.length,
		topScore: fusedResults[0]?.fusedScore,
	});

	return fusedResults;
}

/**
 * Fuse rankings with custom data merge function
 *
 * When documents appear in multiple methods, you may want to merge
 * the data from each method rather than just taking the first one.
 */
export function fuseRankingsWithMerge<T, M>(
	rankedLists: Record<string, RankedResult<T>[]>,
	mergeFn: (
		id: string,
		dataList: Array<{ method: string; data: T; rank: number; score: number }>,
	) => M,
	config: Partial<RRFFusionConfig> = {},
): Array<Omit<FusedResult<M>, "data"> & { data: M }> {
	const baseResults = fuseRankings(rankedLists, config);

	return baseResults.map((result) => {
		// Collect all data for this document
		const dataList: Array<{ method: string; data: T; rank: number; score: number }> = [];

		for (const ranking of result.rankings) {
			if (ranking.rank !== undefined && ranking.score !== undefined) {
				const methodResults = rankedLists[ranking.method];
				const found = methodResults.find((r) => r.id === result.id);
				if (found) {
					dataList.push({
						method: ranking.method,
						data: found.data,
						rank: ranking.rank,
						score: ranking.score,
					});
				}
			}
		}

		const mergedData = mergeFn(result.id, dataList);

		return {
			...result,
			data: mergedData,
		};
	});
}

/**
 * Normalize scores from different methods to a common scale [0, 1]
 *
 * This is an alternative to RRF when you need actual normalized scores.
 * Note: RRF is generally preferred for fusion.
 */
export function normalizeScores<T>(results: RankedResult<T>[]): RankedResult<T>[] {
	if (results.length === 0) return [];

	const maxScore = Math.max(...results.map((r) => r.score));
	const minScore = Math.min(...results.map((r) => r.score));

	if (maxScore === minScore) {
		return results.map((r) => ({ ...r, score: 1.0 }));
	}

	return results.map((r) => ({
		...r,
		score: (r.score - minScore) / (maxScore - minScore),
	}));
}

/**
 * Calculate RRF score for a document given its ranks in multiple methods
 *
 * @param ranks - Array of ranks (1-based) in each method
 * @param k - RRF constant
 * @param weights - Optional weights for each rank
 * @returns RRF score
 */
export function calculateRRFScore(ranks: number[], k = DEFAULT_RRF_K, weights?: number[]): number {
	let score = 0;
	for (let i = 0; i < ranks.length; i++) {
		const weight = weights?.[i] ?? 1.0;
		score += weight / (k + ranks[i]);
	}
	return score;
}

/**
 * Create equal weights for methods
 */
export function createEqualWeights(methodNames: string[]): Map<string, number> {
	const weights = new Map<string, number>();
	for (const name of methodNames) {
		weights.set(name, 1.0);
	}
	return weights;
}

/**
 * Create weighted configuration for methods
 */
export function createWeightedConfig(
	weights: Record<string, number>,
	k = DEFAULT_RRF_K,
): RRFFusionConfig {
	return {
		k,
		methodWeights: new Map(Object.entries(weights)),
		includeSingleMethodDocs: true,
	};
}
