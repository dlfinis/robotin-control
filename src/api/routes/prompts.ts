/**
 * Prompts API Routes
 *
 * @module Alfrederix/API
 */

import { getFewShotService } from "@/core/prompts";
import { getLogger } from "@/utils/logger";
import { Hono } from "hono";
import { z } from "zod";

const logger = getLogger().child({ module: "PromptsAPI" });

const promptsRouter = new Hono();

/**
 * POST /api/prompts/few-shot
 * Build a prompt with few-shot examples
 */
promptsRouter.post("/few-shot", async (c) => {
	try {
		const body = await c.req.json();
		const { basePrompt, query, config } = body;

		if (!basePrompt || !query) {
			return c.json(
				{
					success: false,
					error: "basePrompt and query are required",
				},
				400,
			);
		}

		const service = getFewShotService();
		const result = await service.buildPromptWithExamples(basePrompt, query, config);

		return c.json({
			success: true,
			data: {
				prompt: result.prompt,
				examples: result.examples,
				exampleCount: result.examples.length,
				avgSimilarity:
					result.examples.length > 0
						? result.examples.reduce((s, e) => s + e.similarity, 0) / result.examples.length
						: 0,
			},
		});
	} catch (error) {
		logger.error({ error }, "Failed to build few-shot prompt");
		return c.json(
			{
				success: false,
				error: error instanceof Error ? error.message : "Failed to build prompt",
			},
			500,
		);
	}
});

/**
 * GET /api/prompts/few-shot/stats
 * Get statistics about available examples
 */
promptsRouter.get("/few-shot/stats", async (c) => {
	try {
		const projectId = c.req.query("projectId");
		const service = getFewShotService();
		const stats = await service.getStats(projectId);

		return c.json({
			success: true,
			data: stats,
		});
	} catch (error) {
		logger.error({ error }, "Failed to get few-shot stats");
		return c.json(
			{
				success: false,
				error: "Failed to get stats",
			},
			500,
		);
	}
});

/**
 * GET /api/prompts/few-shot/examples
 * Get available few-shot examples
 */
promptsRouter.get("/few-shot/examples", async (c) => {
	try {
		const projectId = c.req.query("projectId");
		const limit = Number.parseInt(c.req.query("limit") || "20");
		const service = getFewShotService();

		// Build a dummy prompt to get examples
		const result = await service.buildPromptWithExamples("dummy", c.req.query("query") || "test", {
			projectId,
			maxExamples: limit,
		});

		return c.json({
			success: true,
			data: result.examples,
		});
	} catch (error) {
		logger.error({ error }, "Failed to get examples");
		return c.json(
			{
				success: false,
				error: "Failed to get examples",
			},
			500,
		);
	}
});

export default promptsRouter;
