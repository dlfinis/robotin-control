/**
 * Agent Mode API Routes
 *
 * @module Alfrederix API
 */

import { getAgentMode } from "@/core/agent";
import { getStreamingHandler } from "@/core/ai/streaming-handler";
import { getLogger } from "@/utils/logger";
import { Hono } from "hono";
import { z } from "zod";

const logger = getLogger().child({ module: "AgentAPI" });

/**
 * Validation schemas
 */
const ExecuteTaskSchema = z.object({
	type: z.enum(["analyze", "synthesize", "compare", "research", "summarize", "extract", "answer"]),
	query: z.string().min(1),
	projectId: z.string().optional(),
	context: z
		.object({
			documentIds: z.array(z.string()).optional(),
			sections: z.array(z.string()).optional(),
		})
		.optional(),
	maxSteps: z.number().min(1).max(20).optional(),
	stream: z.boolean().optional().default(false),
});

/**
 * Agent router
 */
export const agentRouter = new Hono()
	/**
	 * POST /api/agent/execute
	 * Execute an agent task
	 */
	.post("/execute", async (c) => {
		const body = await c.req.json();
		const validation = ExecuteTaskSchema.safeParse(body);

		if (!validation.success) {
			return c.json({ error: "Validation failed", details: validation.error.errors }, 400);
		}

		const { type, query, projectId, context, maxSteps, stream } = validation.data;

		try {
			const agent = getAgentMode();

			const task = {
				id: `task-${Date.now()}`,
				type,
				query,
				projectId,
				context: {
					documentIds: context?.documentIds,
					sections: context?.sections,
				},
				maxSteps,
			};

			if (stream) {
				// Streaming response
				const streamIterable = agent.executeStream(task);
				const streamHandler = getStreamingHandler();
				const readableStream = streamHandler.createSSEStream(streamIterable);

				return new Response(readableStream, {
					headers: {
						"Content-Type": "text/event-stream",
						"Cache-Control": "no-cache",
						Connection: "keep-alive",
					},
				});
			}

			// Regular response
			const result = await agent.execute(task);

			return c.json({
				taskId: result.taskId,
				answer: result.answer,
				steps: result.steps.map((s) => ({
					stepNumber: s.stepNumber,
					type: s.type,
					durationMs: s.durationMs,
					reasoning: s.reasoning,
				})),
				sources: result.sources,
				confidence: result.confidence,
				totalDurationMs: result.totalDurationMs,
				maxStepsReached: result.maxStepsReached,
			});
		} catch (error) {
			logger.error({ error, query }, "Agent execution failed");
			return c.json(
				{
					error: "Execution failed",
					message: error instanceof Error ? error.message : "Unknown error",
				},
				500,
			);
		}
	})

	/**
	 * GET /api/agent/status/:taskId
	 * Get task status
	 */
	.get("/status/:taskId", async (c) => {
		const taskId = c.req.param("taskId");

		try {
			const agent = getAgentMode();
			const status = agent.getStatus(taskId);

			if (!status) {
				return c.json({ error: "Task not found" }, 404);
			}

			return c.json(status);
		} catch (error) {
			logger.error({ error, taskId }, "Failed to get task status");
			return c.json({ error: "Failed to get status" }, 500);
		}
	})

	/**
	 * POST /api/agent/cancel/:taskId
	 * Cancel a running task
	 */
	.post("/cancel/:taskId", async (c) => {
		const taskId = c.req.param("taskId");

		try {
			const agent = getAgentMode();
			const cancelled = agent.cancelTask(taskId);

			if (!cancelled) {
				return c.json({ error: "Task not found or already completed" }, 400);
			}

			return c.json({ success: true, message: "Task cancelled", taskId });
		} catch (error) {
			logger.error({ error, taskId }, "Failed to cancel task");
			return c.json({ error: "Failed to cancel task" }, 500);
		}
	})

	/**
	 * GET /api/agent/memory
	 * Get agent memory (recent tasks)
	 */
	.get("/memory", async (c) => {
		try {
			const agent = getAgentMode();
			const memory = agent.getMemory();

			// Return last 20 entries
			const recent = memory.slice(-20).reverse();

			return c.json({
				count: recent.length,
				entries: recent.map((m) => ({
					taskId: m.taskId,
					query: m.query,
					findings: m.findings,
					timestamp: m.timestamp,
				})),
			});
		} catch (error) {
			logger.error({ error }, "Failed to get agent memory");
			return c.json({ error: "Failed to get memory" }, 500);
		}
	})

	/**
	 * POST /api/agent/memory/clear
	 * Clear agent memory
	 */
	.post("/memory/clear", async (c) => {
		try {
			const agent = getAgentMode();
			agent.clearMemory();

			return c.json({ success: true, message: "Agent memory cleared" });
		} catch (error) {
			logger.error({ error }, "Failed to clear agent memory");
			return c.json({ error: "Failed to clear memory" }, 500);
		}
	});

export default agentRouter;
