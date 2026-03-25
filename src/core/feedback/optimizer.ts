/**
 * Feedback Optimizer
 *
 * Analyzes feedback patterns and generates optimization suggestions.
 *
 * @module Alfrederix/Feedback
 */

import { getLogger } from "@/utils/logger";
import { getFeedbackService } from "./feedback-service";
import type {
	FeedbackEntry,
	FeedbackIssue,
	FeedbackStats,
	OptimizationAction,
	OptimizationSuggestion,
} from "./types";

const logger = getLogger().child({ module: "FeedbackOptimizer" });

/**
 * Optimization thresholds
 */
const THRESHOLDS = {
	/** Minimum feedback entries for reliable analysis */
	minEntries: 10,
	/** Satisfaction score below which to trigger optimization */
	lowSatisfaction: 0.6,
	/** High issue frequency threshold */
	highIssueRate: 0.3,
	/** Minimum confidence for suggestions */
	minConfidence: 0.5,
};

/**
 * Feedback Optimizer
 */
export class FeedbackOptimizer {
	private feedbackService = getFeedbackService();

	/**
	 * Analyze feedback and generate optimization suggestions
	 */
	async analyze(projectId?: string): Promise<OptimizationSuggestion[]> {
		logger.info({ projectId }, "Analyzing feedback for optimizations");

		const stats = await this.feedbackService.getStats(projectId);
		const entries = await this.feedbackService.getFeedbackEntries({
			projectId,
			limit: 100,
		});

		if (stats.totalEntries < THRESHOLDS.minEntries) {
			logger.info(
				{ totalEntries: stats.totalEntries },
				"Not enough feedback for reliable analysis",
			);
			return [];
		}

		const suggestions: OptimizationSuggestion[] = [];

		// Check overall satisfaction
		if (stats.satisfactionScore < THRESHOLDS.lowSatisfaction) {
			suggestions.push(...this.generateLowSatisfactionSuggestions(stats, entries));
		}

		// Check issue patterns
		const issueSuggestions = this.analyzeIssuePatterns(stats, entries);
		suggestions.push(...issueSuggestions);

		// Check model performance
		const modelSuggestions = this.analyzeModelPerformance(stats);
		suggestions.push(...modelSuggestions);

		// Check retrieval method performance
		const retrievalSuggestions = this.analyzeRetrievalPerformance(stats);
		suggestions.push(...retrievalSuggestions);

		// Sort by impact
		suggestions.sort((a, b) => b.impact - a.impact);

		logger.info({ suggestionCount: suggestions.length }, "Optimization analysis complete");

		return suggestions;
	}

	/**
	 * Generate suggestions for low satisfaction
	 */
	private generateLowSatisfactionSuggestions(
		stats: FeedbackStats,
		entries: FeedbackEntry[],
	): OptimizationSuggestion[] {
		const suggestions: OptimizationSuggestion[] = [];

		// Analyze common issues
		const topIssues = Object.entries(stats.issueFrequency)
			.sort(([, a], [, b]) => b - a)
			.slice(0, 3);

		for (const [issue, count] of topIssues) {
			const rate = count / stats.totalEntries;
			if (rate > THRESHOLDS.highIssueRate) {
				const suggestion = this.createIssueSuggestion(issue as FeedbackIssue, count, rate, entries);
				if (suggestion) {
					suggestions.push(suggestion);
				}
			}
		}

		return suggestions;
	}

	/**
	 * Create suggestion for specific issue
	 */
	private createIssueSuggestion(
		issue: FeedbackIssue,
		count: number,
		rate: number,
		entries: FeedbackEntry[],
	): OptimizationSuggestion | null {
		const relatedEntries = entries.filter((e) => e.issues?.includes(issue));
		const relatedIds = relatedEntries.map((e) => e.id);

		switch (issue) {
			case "incorrect":
			case "hallucination":
				return {
					id: `opt-${issue}-${Date.now()}`,
					type: "prompt",
					description: `High rate of incorrect answers (${(rate * 100).toFixed(1)}%). Consider improving system prompts or adding fact-checking.`,
					impact: rate,
					difficulty: 0.6,
					confidence: Math.min(rate * 1.5, 0.9),
					actions: [
						{
							description:
								"Review and improve system prompt with stronger fact-checking instructions",
							type: "config_change",
							applyInstructions:
								"Update system prompt to emphasize accuracy and source verification",
						},
						{
							description: "Add verification step before final answer",
							type: "config_change",
						},
					],
					relatedFeedbackIds: relatedIds,
				};

			case "incomplete":
				return {
					id: `opt-${issue}-${Date.now()}`,
					type: "retrieval",
					description: `Responses often incomplete (${(rate * 100).toFixed(1)}%). May need to retrieve more chunks or improve chunking.`,
					impact: rate,
					difficulty: 0.5,
					confidence: Math.min(rate * 1.5, 0.9),
					actions: [
						{
							description: "Increase number of retrieved chunks",
							type: "parameter_change",
							currentValue: "10",
							suggestedValue: "15-20",
						},
						{
							description: "Review chunking strategy for better context preservation",
							type: "review",
						},
					],
					relatedFeedbackIds: relatedIds,
				};

			case "missing_sources":
			case "wrong_sources":
				return {
					id: `opt-${issue}-${Date.now()}`,
					type: "retrieval",
					description: `Retrieval issues (${(rate * 100).toFixed(1)}%). Sources missing or incorrect.`,
					impact: rate * 1.2, // Higher impact for source issues
					difficulty: 0.7,
					confidence: Math.min(rate * 1.5, 0.9),
					actions: [
						{
							description: "Lower similarity threshold for retrieval",
							type: "parameter_change",
							currentValue: "0.7",
							suggestedValue: "0.6",
						},
						{
							description: "Enable hybrid search (BM25 + Vector) if not already enabled",
							type: "config_change",
						},
						{
							description: "Review document embeddings quality",
							type: "review",
						},
					],
					relatedFeedbackIds: relatedIds,
				};

			case "unclear":
				return {
					id: `opt-${issue}-${Date.now()}`,
					type: "prompt",
					description: `Responses unclear (${(rate * 100).toFixed(1)}%). Need clearer communication instructions.`,
					impact: rate * 0.8,
					difficulty: 0.3,
					confidence: Math.min(rate * 1.5, 0.9),
					actions: [
						{
							description: "Add clarity instructions to system prompt",
							type: "config_change",
							applyInstructions:
								"Add: 'Explain concepts clearly and avoid jargon unless necessary'",
						},
					],
					relatedFeedbackIds: relatedIds,
				};

			default:
				return null;
		}
	}

	/**
	 * Analyze issue patterns
	 */
	private analyzeIssuePatterns(
		stats: FeedbackStats,
		entries: FeedbackEntry[],
	): OptimizationSuggestion[] {
		const suggestions: OptimizationSuggestion[] = [];

		// Check for outdated information pattern
		const outdatedCount = stats.issueFrequency.outdated || 0;
		if (outdatedCount > 3) {
			const relatedEntries = entries.filter((e) => e.issues?.includes("outdated"));
			suggestions.push({
				id: `opt-outdated-${Date.now()}`,
				type: "document_update",
				description: `Users reporting outdated information (${outdatedCount} cases). Consider updating knowledge base.`,
				impact: 0.8,
				difficulty: 0.8,
				confidence: 0.7,
				actions: [
					{
						description: "Review and update outdated documents",
						type: "document_update",
					},
					{
						description: "Add document freshness indicators",
						type: "config_change",
					},
				],
				relatedFeedbackIds: relatedEntries.map((e) => e.id),
			});
		}

		return suggestions;
	}

	/**
	 * Analyze model performance
	 */
	private analyzeModelPerformance(stats: FeedbackStats): OptimizationSuggestion[] {
		const suggestions: OptimizationSuggestion[] = [];

		// Find underperforming models
		for (const [model, data] of Object.entries(stats.byModel)) {
			if (data.count >= 5 && data.satisfaction < THRESHOLDS.lowSatisfaction) {
				suggestions.push({
					id: `opt-model-${model}-${Date.now()}`,
					type: "model",
					description: `Model '${model}' showing low satisfaction (${(data.satisfaction * 100).toFixed(1)}% across ${data.count} queries). Consider switching models.`,
					impact: 0.7,
					difficulty: 0.4,
					confidence: Math.min(data.count / 10, 0.9),
					actions: [
						{
							description: `Switch default model from ${model} to a higher-performing alternative`,
							type: "config_change",
							currentValue: model,
							suggestedValue: "GPT-4o or Claude 3.5 Sonnet",
						},
					],
					relatedFeedbackIds: [],
				});
			}
		}

		return suggestions;
	}

	/**
	 * Analyze retrieval method performance
	 */
	private analyzeRetrievalPerformance(stats: FeedbackStats): OptimizationSuggestion[] {
		const suggestions: OptimizationSuggestion[] = [];

		// Compare retrieval methods
		const methods = Object.entries(stats.byRetrievalMethod);
		if (methods.length >= 2) {
			const sorted = methods.sort(([, a], [, b]) => b.satisfaction - a.satisfaction);
			const best = sorted[0];
			const worst = sorted[sorted.length - 1];

			if (best[1].satisfaction - worst[1].satisfaction > 0.2) {
				suggestions.push({
					id: `opt-retrieval-${Date.now()}`,
					type: "retrieval",
					description: `'${best[0]}' retrieval showing significantly better results than '${worst[0]}'. Consider switching default method.`,
					impact: 0.6,
					difficulty: 0.3,
					confidence: 0.75,
					actions: [
						{
							description: `Switch default retrieval method to ${best[0]}`,
							type: "config_change",
							currentValue: worst[0],
							suggestedValue: best[0],
						},
					],
					relatedFeedbackIds: [],
				});
			}
		}

		return suggestions;
	}

	/**
	 * Apply optimization suggestion
	 */
	async applySuggestion(suggestion: OptimizationSuggestion): Promise<boolean> {
		logger.info({ suggestionId: suggestion.id }, "Applying optimization suggestion");

		try {
			// Track that this suggestion was applied
			// In a real implementation, this would modify configuration

			for (const action of suggestion.actions) {
				logger.info(
					{ action: action.description, type: action.type },
					"Applying optimization action",
				);

				// Implementation would go here
				// - parameter_change: Update config
				// - config_change: Update system settings
				// - document_update: Flag documents for review
				// - review: Create review task
			}

			return true;
		} catch (error) {
			logger.error({ error, suggestionId: suggestion.id }, "Failed to apply suggestion");
			return false;
		}
	}

	/**
	 * Generate optimization report
	 */
	async generateReport(projectId?: string): Promise<{
		stats: string;
		suggestions: string;
		priorityActions: string[];
	}> {
		const stats = await this.feedbackService.getStats(projectId);
		const suggestions = await this.analyze(projectId);

		// Generate text report
		const lines: string[] = [
			"# Feedback Analysis Report",
			"",
			"## Overview (Last 30 days)",
			`- Total Feedback: ${stats.totalEntries}`,
			`- Satisfaction Score: ${(stats.satisfactionScore * 100).toFixed(1)}%`,
			`- Positive: ${stats.ratings.positive}`,
			`- Negative: ${stats.ratings.negative}`,
			`- Neutral: ${stats.ratings.neutral}`,
			"",
			"## Top Issues",
		];

		const topIssues = Object.entries(stats.issueFrequency)
			.sort(([, a], [, b]) => b - a)
			.slice(0, 5);

		for (const [issue, count] of topIssues) {
			lines.push(`- ${issue}: ${count} cases`);
		}

		lines.push("", "## Optimization Suggestions");

		for (const suggestion of suggestions.slice(0, 5)) {
			lines.push(
				`### ${suggestion.type}: ${suggestion.description}`,
				`- Impact: ${(suggestion.impact * 100).toFixed(0)}%`,
				`- Difficulty: ${(suggestion.difficulty * 100).toFixed(0)}%`,
				`- Confidence: ${(suggestion.confidence * 100).toFixed(0)}%`,
				"",
				"Actions:",
				...suggestion.actions.map((a) => `- ${a.description}`),
				"",
			);
		}

		const priorityActions = suggestions
			.filter((s) => s.impact > 0.7 && s.difficulty < 0.6)
			.flatMap((s) => s.actions.map((a) => a.description));

		return {
			stats: `Satisfaction: ${(stats.satisfactionScore * 100).toFixed(1)}%`,
			suggestions: suggestions.length.toString(),
			priorityActions: priorityActions.slice(0, 5),
		};
	}
}

// Singleton instance
let optimizerInstance: FeedbackOptimizer | null = null;

/**
 * Get feedback optimizer singleton
 */
export function getFeedbackOptimizer(): FeedbackOptimizer {
	if (!optimizerInstance) {
		optimizerInstance = new FeedbackOptimizer();
	}
	return optimizerInstance;
}

/**
 * Reset feedback optimizer singleton
 */
export function resetFeedbackOptimizer(): void {
	optimizerInstance = null;
}
