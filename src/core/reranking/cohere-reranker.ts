/**
 * Cohere Re-ranking Client
 *
 * Integrates with Cohere's Re-rank API to improve retrieval quality.
 * Re-ranking takes a list of documents and a query, and returns the
 * documents sorted by relevance to the query.
 *
 * Benefits:
 * 1. Better ranking than simple similarity/BM25
 * 2. Cross-encoder model captures query-document interactions
 * 3. Can improve results from any retrieval method
 * 4. Top-n optimization (only re-rank candidates)
 *
 * Pricing (as of 2024):
 * - rerank-english-v2.0: $0.002 per search unit (1 search unit = 100 documents)
 * - rerank-multilingual-v2.0: $0.002 per search unit
 *
 * API Docs: https://docs.cohere.com/docs/rerank
 *
 * @module Alfrederix/Reranking
 */

import { getLogger } from "@/utils/logger";

const COMPONENT = "CohereReranker";
const logger = getLogger().child({ module: COMPONENT });

/**
 * Cohere API configuration
 */
export interface CohereConfig {
	/** API key for Cohere */
	apiKey: string;
	/** Model to use */
	model: "rerank-english-v2.0" | "rerank-multilingual-v2.0";
	/** Base URL for API (optional) */
	baseUrl?: string;
}

/**
 * Document to be re-ranked
 */
export interface RerankDocument {
	id: string;
	content: string;
	metadata?: Record<string, unknown>;
}

/**
 * Re-ranking result
 */
export interface RerankResult {
	id: string;
	content: string;
	metadata?: Record<string, unknown>;
	/** Relevance score from Cohere (0-1) */
	relevanceScore: number;
	/** Rank position after re-ranking (1-based) */
	rank: number;
	/** Original index in input array */
	originalIndex: number;
}

/**
 * Re-ranking options
 */
export interface RerankOptions {
	/** Number of top results to return */
	topN?: number;
	/** Return documents in response */
	returnDocuments?: boolean;
	/** Maximum characters per document (truncate if longer) */
	maxCharsPerDoc?: number;
}

/**
 * Default re-ranking options
 */
const DEFAULT_RERANK_OPTIONS: Required<RerankOptions> = {
	topN: 10,
	returnDocuments: true,
	maxCharsPerDoc: 4096,
};

/**
 * Cohere API response
 */
interface CohereRerankResponse {
	id: string;
	results: Array<{
		index: number;
		relevance_score: number;
		document?: {
			text: string;
		};
	}>;
	meta: {
		api_version: {
			version: string;
		};
		billed_units: {
			search_units: number;
		};
	};
}

/**
 * Cohere Re-ranking Client
 *
 * Provides integration with Cohere's Re-rank API for improved result quality.
 */
export class CohereReranker {
	private config: CohereConfig;
	private baseUrl: string;

	constructor(config: CohereConfig) {
		this.config = config;
		this.baseUrl = config.baseUrl || "https://api.cohere.com/v1";
	}

	/**
	 * Re-rank documents based on query relevance
	 *
	 * @param query - Search query
	 * @param documents - Documents to re-rank
	 * @param options - Re-ranking options
	 * @returns Re-ranked results
	 *
	 * @example
	 * ```typescript
	 * const reranker = new CohereReranker({
	 *   apiKey: process.env.COHERE_API_KEY!,
	 *   model: "rerank-english-v2.0"
	 * });
	 *
	 * const results = await reranker.rerank(
	 *   "What is machine learning?",
	 *   [
	 *     { id: "1", content: "Machine learning is..." },
	 *     { id: "2", content: "Deep learning is..." },
	 *   ],
	 *   { topN: 5 }
	 * );
	 * ```
	 */
	async rerank(
		query: string,
		documents: RerankDocument[],
		options: RerankOptions = {},
	): Promise<RerankResult[]> {
		const opts = { ...DEFAULT_RERANK_OPTIONS, ...options };

		if (documents.length === 0) {
			return [];
		}

		// Check if API key is configured
		if (!this.config.apiKey) {
			logger.warn("Cohere API key not configured, skipping re-ranking");
			return documents.map((doc, index) => ({
				...doc,
				relevanceScore: 0.5,
				rank: index + 1,
				originalIndex: index,
			}));
		}

		const startTime = Date.now();

		try {
			logger.info("Starting Cohere re-ranking", {
				query: query.slice(0, 100),
				documentCount: documents.length,
				topN: opts.topN,
				model: this.config.model,
			});

			// Prepare documents (truncate if needed)
			const preparedDocs = documents.map((doc) => ({
				...doc,
				content: this.truncateText(doc.content, opts.maxCharsPerDoc),
			}));

			// Call Cohere API
			const response = await this.callRerankAPI(query, preparedDocs, opts);

			// Map results
			const results: RerankResult[] = response.results.map((result, rank) => {
				const originalDoc = documents[result.index];
				return {
					id: originalDoc.id,
					content: result.document?.text || originalDoc.content,
					metadata: originalDoc.metadata,
					relevanceScore: result.relevance_score,
					rank: rank + 1,
					originalIndex: result.index,
				};
			});

			const duration = Date.now() - startTime;
			const searchUnits = response.meta.billed_units.search_units;

			logger.info("Cohere re-ranking completed", {
				query: query.slice(0, 100),
				resultsReturned: results.length,
				searchUnits,
				estimatedCost: `$${(searchUnits * 0.002).toFixed(4)}`,
				durationMs: duration,
			});

			return results;
		} catch (error) {
			logger.error({ error, query }, "Cohere re-ranking failed");

			// Return original order on error
			return documents.map((doc, index) => ({
				...doc,
				relevanceScore: 0.5,
				rank: index + 1,
				originalIndex: index,
			}));
		}
	}

	/**
	 * Call Cohere Re-rank API
	 */
	private async callRerankAPI(
		query: string,
		documents: RerankDocument[],
		options: Required<RerankOptions>,
	): Promise<CohereRerankResponse> {
		const url = `${this.baseUrl}/rerank`;

		const body = {
			model: this.config.model,
			query,
			documents: documents.map((d) => d.content),
			top_n: options.topN,
			return_documents: options.returnDocuments,
		};

		const response = await fetch(url, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Authorization: `Bearer ${this.config.apiKey}`,
			},
			body: JSON.stringify(body),
		});

		if (!response.ok) {
			const errorText = await response.text();
			throw new Error(`Cohere API error: ${response.status} - ${errorText}`);
		}

		return response.json() as Promise<CohereRerankResponse>;
	}

	/**
	 * Truncate text to maximum length
	 */
	private truncateText(text: string, maxLength: number): string {
		if (text.length <= maxLength) {
			return text;
		}
		return `${text.slice(0, maxLength - 3)}...`;
	}

	/**
	 * Estimate cost for re-ranking
	 *
	 * @param documentCount - Number of documents
	 * @returns Estimated cost in USD
	 */
	estimateCost(documentCount: number): number {
		// 1 search unit = 100 documents
		const searchUnits = Math.ceil(documentCount / 100);
		return searchUnits * 0.002;
	}

	/**
	 * Check if API key is configured
	 */
	isConfigured(): boolean {
		return !!this.config.apiKey;
	}

	/**
	 * Update configuration
	 */
	updateConfig(config: Partial<CohereConfig>): void {
		this.config = { ...this.config, ...config };
		if (config.baseUrl) {
			this.baseUrl = config.baseUrl;
		}
	}
}

/**
 * Create Cohere reranker from environment variables
 */
export function createCohereRerankerFromEnv(): CohereReranker {
	const apiKey = process.env.COHERE_API_KEY || "";
	const model = (process.env.COHERE_MODEL as CohereConfig["model"]) || "rerank-multilingual-v2.0";

	return new CohereReranker({
		apiKey,
		model,
	});
}

// Singleton instance
let cohereRerankerInstance: CohereReranker | null = null;

/**
 * Get CohereReranker singleton
 */
export function getCohereReranker(): CohereReranker {
	if (!cohereRerankerInstance) {
		cohereRerankerInstance = createCohereRerankerFromEnv();
	}
	return cohereRerankerInstance;
}

/**
 * Reset CohereReranker singleton (for testing)
 */
export function resetCohereReranker(): void {
	cohereRerankerInstance = null;
}
