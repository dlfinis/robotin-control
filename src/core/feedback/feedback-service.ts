/**
 * Feedback Service
 *
 * Collects, stores, and analyzes user feedback for continuous improvement.
 *
 * @module Alfrederix/Feedback
 */

import { getMetadataStore } from "@/core/storage/metadata.store";
import { getLogger } from "@/utils/logger";
import type {
	FeedbackEntry,
	FeedbackFilter,
	FeedbackRating,
	FeedbackStats,
	OptimizationSuggestion,
	TrainingEntry,
} from "./types";

const logger = getLogger().child({ module: "FeedbackService" });

/**
 * Feedback Service
 */
export class FeedbackService {
	private store = getMetadataStore();

	/**
	 * Submit feedback
	 */
	async submitFeedback(entry: Omit<FeedbackEntry, "id" | "timestamp">): Promise<FeedbackEntry> {
		// Validation
		if (!entry.queryId || entry.queryId.trim() === "") {
			throw new Error("queryId is required");
		}
		if (!entry.rating || (entry.rating !== "positive" && entry.rating !== "negative")) {
			throw new Error("rating must be 'positive' or 'negative'");
		}
		if (!entry.query || entry.query.trim() === "") {
			throw new Error("query is required");
		}

		const feedback: FeedbackEntry = {
			...entry,
			id: this.generateId(),
			timestamp: new Date(),
		};

		try {
			// Store feedback in database
			await this.storeFeedback(feedback);

			logger.info(
				{
					feedbackId: feedback.id,
					rating: feedback.rating,
					projectId: feedback.projectId,
				},
				"Feedback submitted",
			);

			return feedback;
		} catch (error) {
			logger.error({ error, feedback }, "Failed to store feedback");
			throw error;
		}
	}

	/**
	 * Get feedback by ID
	 */
	async getFeedback(id: string): Promise<FeedbackEntry | null> {
		try {
			const result = await this.store.query("SELECT * FROM feedback WHERE id = ?", [id]);

			if (result.length === 0) {
				return null;
			}

			return this.parseFeedbackRow(result[0]);
		} catch (error) {
			logger.error({ error, id }, "Failed to get feedback");
			return null;
		}
	}

	/**
	 * Get feedback entries with filter
	 */
	async getFeedbackEntries(filter: FeedbackFilter = {}): Promise<FeedbackEntry[]> {
		try {
			let query = "SELECT * FROM feedback WHERE 1=1";
			const params: unknown[] = [];

			if (filter.projectId) {
				query += " AND project_id = ?";
				params.push(filter.projectId);
			}

			if (filter.dateRange) {
				query += " AND timestamp >= ? AND timestamp <= ?";
				params.push(filter.dateRange.start.toISOString(), filter.dateRange.end.toISOString());
			}

			if (filter.rating) {
				query += " AND rating = ?";
				params.push(filter.rating);
			}

			if (filter.model) {
				query += " AND model = ?";
				params.push(filter.model);
			}

			query += " ORDER BY timestamp DESC";

			if (filter.limit) {
				query += " LIMIT ?";
				params.push(filter.limit);
			}

			const results = await this.store.query(query, params);
			return results.map((row) => this.parseFeedbackRow(row));
		} catch (error) {
			logger.error({ error, filter }, "Failed to get feedback entries");
			return [];
		}
	}

	/**
	 * Get feedback statistics
	 */
	async getStats(projectId?: string, period?: { start: Date; end: Date }): Promise<FeedbackStats> {
		const startDate = period?.start || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // 30 days
		const endDate = period?.end || new Date();

		try {
			const entries = await this.getFeedbackEntries({
				projectId,
				dateRange: { start: startDate, end: endDate },
			});

			// Calculate ratings
			const ratings = {
				positive: entries.filter((e) => e.rating === "positive" || e.rating === "helpful").length,
				negative: entries.filter((e) => e.rating === "negative" || e.rating === "not_helpful")
					.length,
				neutral: entries.filter((e) => e.rating === "neutral").length,
			};

			const totalRated = ratings.positive + ratings.negative + ratings.neutral;
			const satisfactionScore = totalRated > 0 ? ratings.positive / totalRated : 0;

			// Issue frequency
			const issueFrequency: Record<string, number> = {};
			for (const entry of entries) {
				for (const issue of entry.issues || []) {
					issueFrequency[issue] = (issueFrequency[issue] || 0) + 1;
				}
			}

			// By model
			const byModel: Record<string, { count: number; satisfaction: number }> = {};
			for (const entry of entries) {
				const model = entry.context.model;
				if (!byModel[model]) {
					byModel[model] = { count: 0, satisfaction: 0 };
				}
				byModel[model].count++;
				if (entry.rating === "positive" || entry.rating === "helpful") {
					byModel[model].satisfaction++;
				}
			}
			for (const model in byModel) {
				byModel[model].satisfaction =
					byModel[model].count > 0 ? byModel[model].satisfaction / byModel[model].count : 0;
			}

			// By retrieval method
			const byRetrievalMethod: Record<string, { count: number; satisfaction: number }> = {};
			for (const entry of entries) {
				const method = entry.context.retrievalMethod;
				if (!byRetrievalMethod[method]) {
					byRetrievalMethod[method] = { count: 0, satisfaction: 0 };
				}
				byRetrievalMethod[method].count++;
				if (entry.rating === "positive" || entry.rating === "helpful") {
					byRetrievalMethod[method].satisfaction++;
				}
			}
			for (const method in byRetrievalMethod) {
				byRetrievalMethod[method].satisfaction =
					byRetrievalMethod[method].count > 0
						? byRetrievalMethod[method].satisfaction / byRetrievalMethod[method].count
						: 0;
			}

			// Trend by day
			const trendMap = new Map<string, { positive: number; total: number }>();
			for (const entry of entries) {
				const date = entry.timestamp.toISOString().split("T")[0];
				const current = trendMap.get(date) || { positive: 0, total: 0 };
				current.total++;
				if (entry.rating === "positive" || entry.rating === "helpful") {
					current.positive++;
				}
				trendMap.set(date, current);
			}

			const trend = Array.from(trendMap.entries())
				.sort(([a], [b]) => a.localeCompare(b))
				.map(([date, data]) => ({
					date,
					satisfaction: data.total > 0 ? data.positive / data.total : 0,
					count: data.total,
				}));

			return {
				totalEntries: entries.length,
				period: { start: startDate, end: endDate },
				ratings,
				satisfactionScore,
				issueFrequency: issueFrequency as FeedbackStats["issueFrequency"],
				byModel,
				byRetrievalMethod,
				trend,
			};
		} catch (error) {
			logger.error({ error }, "Failed to calculate stats");

			// Return empty stats
			return {
				totalEntries: 0,
				period: { start: startDate, end: endDate },
				ratings: { positive: 0, negative: 0, neutral: 0 },
				satisfactionScore: 0,
				issueFrequency: {} as FeedbackStats["issueFrequency"],
				byModel: {},
				byRetrievalMethod: {},
				trend: [],
			};
		}
	}

	/**
	 * Generate training data from feedback
	 */
	async generateTrainingData(filter: FeedbackFilter = {}): Promise<TrainingEntry[]> {
		const entries = await this.getFeedbackEntries(filter);
		const trainingData: TrainingEntry[] = [];

		for (const entry of entries) {
			// Only use high-quality feedback for training
			if (entry.rating === "positive" || entry.rating === "helpful") {
				// Positive example
				trainingData.push({
					id: `train-${entry.id}-pos`,
					query: entry.query,
					context: this.formatContext(entry.context.sources),
					response: entry.response,
					quality: 0.9,
					sourceFeedbackIds: [entry.id],
				});
			} else if (
				(entry.rating === "negative" || entry.rating === "not_helpful") &&
				entry.suggestedAnswer
			) {
				// Negative with correction
				trainingData.push({
					id: `train-${entry.id}-corr`,
					query: entry.query,
					context: this.formatContext(entry.context.sources),
					correctedResponse: entry.suggestedAnswer,
					quality: 0.8,
					sourceFeedbackIds: [entry.id],
				});
			}
		}

		logger.info({ count: trainingData.length }, "Training data generated");

		return trainingData;
	}

	/**
	 * Export training data to JSONL format
	 */
	async exportTrainingData(filter: FeedbackFilter = {}): Promise<string> {
		const entries = await this.generateTrainingData(filter);

		// Convert to JSONL
		const lines = entries.map((entry) =>
			JSON.stringify({
				messages: [
					{ role: "system", content: "You are a helpful assistant." },
					{
						role: "user",
						content: `Context: ${entry.context}\n\nQuestion: ${entry.query}`,
					},
					{
						role: "assistant",
						content: entry.correctedResponse || entry.response || "",
					},
				],
			}),
		);

		return lines.join("\n");
	}

	/**
	 * Store feedback in database
	 */
	private async storeFeedback(feedback: FeedbackEntry): Promise<void> {
		// This would store in the actual database
		// For now, log it
		logger.debug({ feedback }, "Storing feedback");

		// TODO: Implement actual database storage
		// await this.store.run(
		//   `INSERT INTO feedback (...) VALUES (...)`,
		//   [...]
		// );
	}

	/**
	 * Parse database row to FeedbackEntry
	 */
	private parseFeedbackRow(row: Record<string, unknown>): FeedbackEntry {
		return {
			id: String(row.id),
			queryId: String(row.query_id),
			query: String(row.query),
			response: String(row.response),
			rating: String(row.rating) as FeedbackRating,
			comment: row.comment ? String(row.comment) : undefined,
			issues: row.issues ? JSON.parse(String(row.issues)) : undefined,
			suggestedAnswer: row.suggested_answer ? String(row.suggested_answer) : undefined,
			context: JSON.parse(String(row.context)),
			userId: row.user_id ? String(row.user_id) : undefined,
			sessionId: row.session_id ? String(row.session_id) : undefined,
			projectId: row.project_id ? String(row.project_id) : undefined,
			timestamp: new Date(String(row.timestamp)),
		};
	}

	/**
	 * Format context for training
	 */
	private formatContext(sources: FeedbackEntry["context"]["sources"]): string {
		return sources.map((s, i) => `[${i + 1}] ${s.content.substring(0, 500)}`).join("\n\n");
	}

	/**
	 * Generate unique ID
	 */
	private generateId(): string {
		return `fb-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
	}
}

// Singleton instance
let serviceInstance: FeedbackService | null = null;

/**
 * Get feedback service singleton
 */
export function getFeedbackService(): FeedbackService {
	if (!serviceInstance) {
		serviceInstance = new FeedbackService();
	}
	return serviceInstance;
}

/**
 * Reset feedback service singleton
 */
export function resetFeedbackService(): void {
	serviceInstance = null;
}
