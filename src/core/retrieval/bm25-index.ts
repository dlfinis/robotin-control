/**
 * BM25 Index Implementation
 *
 * Okapi BM25 is a probabilistic retrieval framework that ranks documents
 * based on query terms appearing in each document, regardless of their
 * proximity to each other.
 *
 * Formula:
 * BM25(q, d) = Σ IDF(q_i) * [f(q_i,d) * (k1 + 1)] / [f(q_i,d) + k1 * (1 - b + b * |d|/avgdl)]
 *
 * Where:
 * - f(q_i, d) = frequency of term q_i in document d
 * - |d| = length of document d
 * - avgdl = average document length
 * - k1 = term saturation parameter (default: 1.5)
 * - b = length normalization parameter (default: 0.75)
 *
 * @module Alfrederix/Retrieval
 */

import { getLogger } from "@/utils/logger";

const COMPONENT = "BM25Index";
const logger = getLogger().child({ module: COMPONENT });

/**
 * BM25 scoring parameters
 */
export interface BM25Parameters {
	/** Term saturation parameter (controls term frequency scaling) */
	k1: number;
	/** Length normalization parameter (0 = no normalization, 1 = full) */
	b: number;
}

/**
 * Default BM25 parameters (tuned for general use)
 */
export const DEFAULT_BM25_PARAMS: BM25Parameters = {
	k1: 1.5, // Standard value for k1
	b: 0.75, // Standard value for b
};

/**
 * Document in BM25 index
 */
export interface BM25Document {
	id: string;
	content: string;
	metadata?: Record<string, unknown>;
}

/**
 * Search result from BM25 index
 */
export interface BM25SearchResult {
	documentId: string;
	score: number;
	content: string;
	metadata?: Record<string, unknown>;
}

/**
 * BM25 Index Statistics
 */
export interface BM25Stats {
	documentCount: number;
	avgDocumentLength: number;
	totalTerms: number;
	indexSizeBytes: number;
}

/**
 * BM25 Inverted Index
 *
 * Stores term frequencies and document frequencies for efficient scoring
 */
export class BM25Index {
	private params: BM25Parameters;

	// term -> documentId -> frequency
	private termFrequency: Map<string, Map<string, number>> = new Map();

	// term -> number of documents containing term
	private documentFrequency: Map<string, number> = new Map();

	// documentId -> document length (in tokens)
	private docLengths: Map<string, number> = new Map();

	// documentId -> content (for retrieval)
	private documents: Map<string, BM25Document> = new Map();

	private totalDocLength = 0;
	private isBuilt = false;

	constructor(params: Partial<BM25Parameters> = {}) {
		this.params = { ...DEFAULT_BM25_PARAMS, ...params };
	}

	/**
	 * Add a document to the index
	 */
	addDocument(doc: BM25Document): void {
		if (this.isBuilt) {
			throw new Error("Cannot add documents after index is built");
		}

		const tokens = this.tokenize(doc.content);
		const docLength = tokens.length;

		// Store document
		this.documents.set(doc.id, doc);
		this.docLengths.set(doc.id, docLength);
		this.totalDocLength += docLength;

		// Count term frequencies
		const termCounts = new Map<string, number>();
		for (const token of tokens) {
			termCounts.set(token, (termCounts.get(token) || 0) + 1);
		}

		// Update inverted index
		for (const [term, count] of termCounts) {
			// Update term frequency
			if (!this.termFrequency.has(term)) {
				this.termFrequency.set(term, new Map());
			}
			this.termFrequency.get(term)!.set(doc.id, count);

			// Update document frequency
			this.documentFrequency.set(term, (this.documentFrequency.get(term) || 0) + 1);
		}

		logger.debug({ docId: doc.id, tokens: docLength }, "Added document to BM25 index");
	}

	/**
	 * Add multiple documents
	 */
	addDocuments(docs: BM25Document[]): void {
		for (const doc of docs) {
			this.addDocument(doc);
		}
	}

	/**
	 * Build the index (finalize statistics)
	 */
	build(): void {
		this.isBuilt = true;
		logger.info("BM25 index built", {
			documents: this.documents.size,
			uniqueTerms: this.termFrequency.size,
			avgLength: this.getAverageDocumentLength(),
		});
	}

	/**
	 * Search the index with a query
	 *
	 * @param query - Search query
	 * @param limit - Maximum number of results
	 * @returns Ranked search results
	 */
	search(query: string, limit = 10): BM25SearchResult[] {
		if (!this.isBuilt) {
			this.build();
		}

		const queryTokens = this.tokenize(query);
		if (queryTokens.length === 0) {
			return [];
		}

		const scores = new Map<string, number>();

		// Calculate BM25 score for each document
		for (const token of queryTokens) {
			const posting = this.termFrequency.get(token);
			if (!posting) continue;

			const idf = this.calculateIDF(token);

			for (const [docId, termFreq] of posting) {
				const score = this.calculateBM25Score(idf, termFreq, docId);
				scores.set(docId, (scores.get(docId) || 0) + score);
			}
		}

		// Sort by score and return top results
		const ranked = Array.from(scores.entries())
			.sort((a, b) => b[1] - a[1])
			.slice(0, limit);

		return ranked.map(([docId, score]) => {
			const doc = this.documents.get(docId)!;
			return {
				documentId: docId,
				score,
				content: doc.content,
				metadata: doc.metadata,
			};
		});
	}

	/**
	 * Calculate IDF (Inverse Document Frequency) for a term
	 */
	private calculateIDF(term: string): number {
		const df = this.documentFrequency.get(term) || 0;
		const N = this.documents.size;

		// IDF formula with smoothing
		return Math.log((N - df + 0.5) / (df + 0.5) + 1);
	}

	/**
	 * Calculate BM25 score for a single term-document pair
	 */
	private calculateBM25Score(idf: number, termFreq: number, docId: string): number {
		const docLength = this.docLengths.get(docId) || 0;
		const avgLength = this.getAverageDocumentLength();

		// BM25 term scoring
		const numerator = termFreq * (this.params.k1 + 1);
		const denominator =
			termFreq + this.params.k1 * (1 - this.params.b + this.params.b * (docLength / avgLength));

		return idf * (numerator / denominator);
	}

	/**
	 * Get average document length
	 */
	private getAverageDocumentLength(): number {
		if (this.documents.size === 0) return 0;
		return this.totalDocLength / this.documents.size;
	}

	/**
	 * Tokenize text into terms
	 *
	 * Simple tokenizer that:
	 * 1. Converts to lowercase
	 * 2. Removes punctuation
	 * 3. Splits on whitespace
	 * 4. Removes stop words
	 */
	private tokenize(text: string): string[] {
		// Convert to lowercase and remove punctuation
		const normalized = text.toLowerCase().replace(/[^\w\s]/g, " ");

		// Split on whitespace
		const tokens = normalized.split(/\s+/).filter((t) => t.length > 0);

		// Remove stop words
		return tokens.filter((token) => !STOP_WORDS.has(token));
	}

	/**
	 * Get index statistics
	 */
	getStats(): BM25Stats {
		// Estimate index size
		let indexSize = 0;
		for (const [term, posting] of this.termFrequency) {
			indexSize += term.length * 2; // UTF-16
			indexSize += posting.size * 16; // Approximate posting list size
		}

		return {
			documentCount: this.documents.size,
			avgDocumentLength: this.getAverageDocumentLength(),
			totalTerms: this.termFrequency.size,
			indexSizeBytes: indexSize,
		};
	}

	/**
	 * Get document by ID
	 */
	getDocument(docId: string): BM25Document | undefined {
		return this.documents.get(docId);
	}

	/**
	 * Check if document exists in index
	 */
	hasDocument(docId: string): boolean {
		return this.documents.has(docId);
	}

	/**
	 * Get all document IDs
	 */
	getDocumentIds(): string[] {
		return Array.from(this.documents.keys());
	}

	/**
	 * Clear the index
	 */
	clear(): void {
		this.termFrequency.clear();
		this.documentFrequency.clear();
		this.docLengths.clear();
		this.documents.clear();
		this.totalDocLength = 0;
		this.isBuilt = false;
	}

	/**
	 * Serialize index to JSON
	 */
	serialize(): string {
		const data = {
			params: this.params,
			termFrequency: Array.from(this.termFrequency.entries()).map(([term, postings]) => ({
				term,
				postings: Array.from(postings.entries()),
			})),
			documentFrequency: Array.from(this.documentFrequency.entries()),
			docLengths: Array.from(this.docLengths.entries()),
			documents: Array.from(this.documents.entries()),
			totalDocLength: this.totalDocLength,
		};
		return JSON.stringify(data);
	}

	/**
	 * Deserialize index from JSON
	 */
	deserialize(json: string): void {
		const data = JSON.parse(json);

		this.params = data.params;
		this.totalDocLength = data.totalDocLength;

		// Restore term frequency
		this.termFrequency = new Map();
		for (const { term, postings } of data.termFrequency) {
			this.termFrequency.set(term, new Map(postings));
		}

		// Restore document frequency
		this.documentFrequency = new Map(data.documentFrequency);

		// Restore document lengths
		this.docLengths = new Map(data.docLengths);

		// Restore documents
		this.documents = new Map(data.documents);

		this.isBuilt = true;
	}
}

/**
 * Common English stop words
 */
const STOP_WORDS = new Set([
	"a",
	"an",
	"and",
	"are",
	"as",
	"at",
	"be",
	"by",
	"for",
	"from",
	"has",
	"he",
	"in",
	"is",
	"it",
	"its",
	"of",
	"on",
	"that",
	"the",
	"to",
	"was",
	"will",
	"with",
	// Spanish stop words
	"el",
	"la",
	"de",
	"que",
	"y",
	"a",
	"en",
	"un",
	"ser",
	"se",
	"no",
	"haber",
	"por",
	"con",
	"su",
	"para",
	"como",
	"estar",
	"tener",
	"le",
	"lo",
	"pero",
	"más",
	"hacer",
	"poder",
	"decir",
	"este",
	"ir",
	"otro",
	"ese",
	"la",
	"si",
	"me",
	"ya",
	"ver",
	"porque",
	"dar",
	"cuando",
	"él",
	"muy",
	"sin",
	"vez",
	"mucho",
	"saber",
	"qué",
	"sobre",
	"mi",
	"alguno",
	"mismo",
	"yo",
	"también",
	"hasta",
]);

// Singleton instance
let bm25IndexInstance: BM25Index | null = null;

/**
 * Get BM25Index singleton
 */
export function getBM25Index(params?: Partial<BM25Parameters>): BM25Index {
	if (!bm25IndexInstance) {
		bm25IndexInstance = new BM25Index(params);
	}
	return bm25IndexInstance;
}

/**
 * Reset BM25Index singleton (for testing)
 */
export function resetBM25Index(): void {
	bm25IndexInstance = null;
}
