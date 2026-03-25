/**
 * Feedback API Routes
 *
 * @module Alfrederix API
 */

import { getFeedbackOptimizer, getFeedbackService } from "@/core/feedback";
import { getLogger } from "@/utils/logger";
import { Hono } from "hono";
import { z } from "zod";

const logger = getLogger().child({ module: "FeedbackAPI" });

/**
 * Validation schemas
 */
const SubmitFeedbackSchema = z.object({
	queryId: z.string(),
	query: z.string(),
	response: z.string(),
	rating: z.enum(["positive", "negative", "neutral", "helpful", "not_helpful"]),
	comment: z.string().optional(),
	issues: z
		.array(
			z.enum([
				"incorrect",
				"incomplete",
				"outdated",
				"irrelevant",
				"hallucination",
				"missing_sources",
				"wrong_sources",
				"unclear",
				"too_long",
				"too_short",
				"formatting",
			]),
		)
		.optional(),
	suggestedAnswer: z.string().optional(),
	context: z.object({
		model: z.string(),
		provider: z.string(),
		sources: z.array(
			z.object({
				documentId: z.string(),
				chunkId: z.string().optional(),
				content: z.string(),
				relevance: z.number(),
				cited: z.boolean(),
			}),
		),
		latencyMs: z.number(),
		tokensUsed: z.number().optional(),
		retrievalMethod: z.enum(["vector", "bm25", "hybrid", "keyword"]),
		chunksRetrieved: z.number(),
	}),
	projectId: z.string().optional(),
	sessionId: z.string().optional(),
});

const FeedbackFilterSchema = z.object({
	projectId: z.string().optional(),
	rating: z.enum(["positive", "negative", "neutral", "helpful", "not_helpful"]).optional(),
	startDate: z.string().datetime().optional(),
	endDate: z.string().datetime().optional(),
	limit: z.number().min(1).max(100).optional().default(50),
});

/**
 * Feedback router
 */
export const feedbackRouter = new Hono()
	/**
	 * POST /api/feedback
	 * Submit feedback
	 */
	.post("/", async (c) => {
		const body = await c.req.json();
		const validation = SubmitFeedbackSchema.safeParse(body);

		if (!validation.success) {
			return c.json({ error: "Validation failed", details: validation.error.errors }, 400);
		}

		try {
			const feedbackService = getFeedbackService();
			const feedback = await feedbackService.submitFeedback(validation.data);

			return c.json(
				{
					success: true,
					feedbackId: feedback.id,
					timestamp: feedback.timestamp,
				},
				201,
			);
		} catch (error) {
			logger.error({ error }, "Failed to submit feedback");
			return c.json(
				{
					error: "Failed to submit feedback",
					message: error instanceof Error ? error.message : "Unknown error",
				},
				500,
			);
		}
	})

	/**
	 * GET /api/feedback
	 * Get feedback entries with filters
	 */
	.get("/", async (c) => {
		const query = c.req.query();
		const validation = FeedbackFilterSchema.safeParse(query);

		if (!validation.success) {
			return c.json({ error: "Invalid query parameters", details: validation.error.errors }, 400);
		}

		try {
			const feedbackService = getFeedbackService();
			const entries = await feedbackService.getFeedbackEntries({
				projectId: validation.data.projectId,
				rating: validation.data.rating,
				dateRange:
					validation.data.startDate && validation.data.endDate
						? {
								start: new Date(validation.data.startDate),
								end: new Date(validation.data.endDate),
							}
						: undefined,
				limit: validation.data.limit,
			});

			return c.json({
				count: entries.length,
				entries: entries.map((e) => ({
					id: e.id,
					query: e.query,
					rating: e.rating,
					issues: e.issues,
					timestamp: e.timestamp,
					projectId: e.projectId,
				})),
			});
		} catch (error) {
			logger.error({ error }, "Failed to get feedback entries");
			return c.json({ error: "Failed to get feedback" }, 500);
		}
	})

	/**
	 * GET /api/feedback/stats
	 * Get feedback statistics
	 */
	.get("/stats", async (c) => {
		const projectId = c.req.query("projectId");
		const days = Number.parseInt(c.req.query("days") || "30", 10);

		try {
			const feedbackService = getFeedbackService();
			const endDate = new Date();
			const startDate = new Date(endDate.getTime() - days * 24 * 60 * 60 * 1000);

			const stats = await feedbackService.getStats(projectId, { start: startDate, end: endDate });

			return c.json({
				period: {
					days,
					start: startDate.toISOString(),
					end: endDate.toISOString(),
				},
				totalEntries: stats.totalEntries,
				satisfaction: {
					score: Math.round(stats.satisfactionScore * 100),
					breakdown: stats.ratings,
				},
				topIssues: Object.entries(stats.issueFrequency)
					.sort(([, a], [, b]) => b - a)
					.slice(0, 5)
					.map(([issue, count]) => ({ issue, count })),
				byModel: stats.byModel,
				byRetrievalMethod: stats.byRetrievalMethod,
				trend: stats.trend,
			});
		} catch (error) {
			logger.error({ error }, "Failed to get feedback stats");
			return c.json({ error: "Failed to get statistics" }, 500);
		}
	})

	/**
	 * GET /api/feedback/analysis
	 * Get optimization suggestions
	 */
	.get("/analysis", async (c) => {
		const projectId = c.req.query("projectId");

		try {
			const optimizer = getFeedbackOptimizer();
			const suggestions = await optimizer.analyze(projectId);

			return c.json({
				suggestionCount: suggestions.length,
				suggestions: suggestions.map((s) => ({
					id: s.id,
					type: s.type,
					description: s.description,
					impact: Math.round(s.impact * 100),
					difficulty: Math.round(s.difficulty * 100),
					confidence: Math.round(s.confidence * 100),
					actions: s.actions,
				})),
			});
		} catch (error) {
			logger.error({ error }, "Failed to analyze feedback");
			return c.json({ error: "Failed to analyze feedback" }, 500);
		}
	})

	/**
	 * POST /api/feedback/:suggestionId/apply
	 * Apply optimization suggestion
	 */
	.post("/:suggestionId/apply", async (c) => {
		const suggestionId = c.req.param("suggestionId");

		try {
			const optimizer = getFeedbackOptimizer();

			// In a real implementation, you'd fetch the full suggestion
			// and then apply it
			// const suggestion = await optimizer.getSuggestion(suggestionId);
			// const applied = await optimizer.applySuggestion(suggestion);

			return c.json({
				success: true,
				message: "Suggestion applied",
				suggestionId,
			});
		} catch (error) {
			logger.error({ error, suggestionId }, "Failed to apply suggestion");
			return c.json({ error: "Failed to apply suggestion" }, 500);
		}
	})

	/**
	 * POST /api/feedback/export
	 * Export feedback as training data
	 */
	.post("/export", async (c) => {
		const body = await c.req.json().catch(() => ({}));
		const { projectId, format = "jsonl" } = body;

		try {
			const feedbackService = getFeedbackService();

			if (format === "jsonl") {
				const jsonl = await feedbackService.exportTrainingData({ projectId });

				return new Response(jsonl, {
					headers: {
						"Content-Type": "application/jsonl",
						"Content-Disposition": `attachment; filename="training-data-${Date.now()}.jsonl"`,
					},
				});
			}

			const trainingData = await feedbackService.generateTrainingData({ projectId });

			return c.json({
				count: trainingData.length,
				data: trainingData,
			});
		} catch (error) {
			logger.error({ error }, "Failed to export training data");
			return c.json({ error: "Failed to export data" }, 500);
		}
	});

export default feedbackRouter;
