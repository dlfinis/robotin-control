/**
 * Feedback System Module
 *
 * Collects user feedback and generates optimization suggestions.
 *
 * @example
 * ```typescript
 * import {
 *   getFeedbackService,
 *   getFeedbackOptimizer,
 * } from "@/core/feedback";
 *
 * // Submit feedback
 * const feedback = await getFeedbackService().submitFeedback({
 *   queryId: "query-1",
 *   query: "What is X?",
 *   response: "X is...",
 *   rating: "positive",
 *   context: { ... },
 * });
 *
 * // Analyze and get suggestions
 * const suggestions = await getFeedbackOptimizer().analyze();
 * ```
 *
 * @module Alfrederix/Feedback
 */

// Types
export type {
	FeedbackEntry,
	FeedbackRating,
	FeedbackIssue,
	FeedbackContext,
	FeedbackSource,
	FeedbackStats,
	FeedbackFilter,
	TrainingEntry,
	OptimizationSuggestion,
	OptimizationType,
	OptimizationAction,
} from "./types";

// Feedback Service
export {
	FeedbackService,
	getFeedbackService,
	resetFeedbackService,
} from "./feedback-service";

// Optimizer
export {
	FeedbackOptimizer,
	getFeedbackOptimizer,
	resetFeedbackOptimizer,
} from "./optimizer";
