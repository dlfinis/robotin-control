/**
 * Feedback System Types
 *
 * @module Alfrederix/Feedback
 */

/**
 * User feedback on a response
 */
export interface FeedbackEntry {
	/** Unique feedback ID */
	id: string;
	/** Query that was asked */
	queryId: string;
	/** The query text */
	query: string;
	/** The response that was given */
	response: string;
	/** User rating */
	rating: FeedbackRating;
	/** Optional text feedback */
	comment?: string;
	/** What was wrong (if negative) */
	issues?: FeedbackIssue[];
	/** Suggested correct answer (if applicable) */
	suggestedAnswer?: string;
	/** Context at the time of query */
	context: FeedbackContext;
	/** User identifier (if authenticated) */
	userId?: string;
	/** Session identifier */
	sessionId?: string;
	/** Project ID */
	projectId?: string;
	/** Timestamp */
	timestamp: Date;
}

/**
 * Feedback rating
 */
export type FeedbackRating = "positive" | "negative" | "neutral" | "helpful" | "not_helpful";

/**
 * Types of issues with responses
 */
export type FeedbackIssue =
	| "incorrect"
	| "incomplete"
	| "outdated"
	| "irrelevant"
	| "hallucination"
	| "missing_sources"
	| "wrong_sources"
	| "unclear"
	| "too_long"
	| "too_short"
	| "formatting";

/**
 * Context information for feedback
 */
export interface FeedbackContext {
	/** Model used */
	model: string;
	/** Provider used */
	provider: string;
	/** Retrieved chunks/sources */
	sources: FeedbackSource[];
	/** Query latency in ms */
	latencyMs: number;
	/** Tokens used */
	tokensUsed?: number;
	/** Retrieval method used */
	retrievalMethod: "vector" | "bm25" | "hybrid" | "keyword";
	/** Number of chunks retrieved */
	chunksRetrieved: number;
}

/**
 * Source used in query
 */
export interface FeedbackSource {
	/** Document ID */
	documentId: string;
	/** Chunk ID */
	chunkId?: string;
	/** Content excerpt */
	content: string;
	/** Relevance score */
	relevance: number;
	/** Whether this source was cited in response */
	cited: boolean;
}

/**
 * Aggregated feedback statistics
 */
export interface FeedbackStats {
	/** Total feedback entries */
	totalEntries: number;
	/** Time period */
	period: {
		start: Date;
		end: Date;
	};
	/** Rating distribution */
	ratings: {
		positive: number;
		negative: number;
		neutral: number;
	};
	/** Average satisfaction (0-1) */
	satisfactionScore: number;
	/** Issue frequency */
	issueFrequency: Record<FeedbackIssue, number>;
	/** Performance by model */
	byModel: Record<string, { count: number; satisfaction: number }>;
	/** Performance by retrieval method */
	byRetrievalMethod: Record<string, { count: number; satisfaction: number }>;
	/** Trend over time */
	trend: Array<{
		date: string;
		satisfaction: number;
		count: number;
	}>;
}

/**
 * Optimization suggestion based on feedback
 */
export interface OptimizationSuggestion {
	/** Suggestion ID */
	id: string;
	/** Type of optimization */
	type: OptimizationType;
	/** Description */
	description: string;
	/** Impact score (0-1) */
	impact: number;
	/** Difficulty to implement (0-1) */
	difficulty: number;
	/** Confidence in this suggestion (0-1) */
	confidence: number;
	/** Specific actions to take */
	actions: OptimizationAction[];
	/** Related feedback entries */
	relatedFeedbackIds: string[];
}

/**
 * Types of optimizations
 */
export type OptimizationType =
	| "retrieval"
	| "prompt"
	| "model"
	| "chunking"
	| "reranking"
	| "threshold";

/**
 * Optimization action
 */
export interface OptimizationAction {
	/** Action description */
	description: string;
	/** Type of action */
	type: "parameter_change" | "document_update" | "config_change" | "review";
	/** Current value (if applicable) */
	currentValue?: unknown;
	/** Suggested value */
	suggestedValue?: unknown;
	/** How to apply */
	applyInstructions?: string;
}

/**
 * Feedback filter options
 */
export interface FeedbackFilter {
	/** Project filter */
	projectId?: string;
	/** Date range */
	dateRange?: {
		start: Date;
		end: Date;
	};
	/** Rating filter */
	rating?: FeedbackRating;
	/** Issue filter */
	hasIssues?: boolean;
	/** Model filter */
	model?: string;
	/** Limit results */
	limit?: number;
}

/**
 * Training data entry for fine-tuning
 */
export interface TrainingEntry {
	/** Training entry ID */
	id: string;
	/** Original query */
	query: string;
	/** Context (retrieved chunks) */
	context: string;
	/** Original response (if positive feedback) */
	response?: string;
	/** Corrected response (if negative feedback with suggestion) */
	correctedResponse?: string;
	/** Quality score (0-1) */
	quality: number;
	/** Source feedback IDs */
	sourceFeedbackIds: string[];
}
