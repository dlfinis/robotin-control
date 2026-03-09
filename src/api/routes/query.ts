import { QueryEngine, type ReasoningVisibility } from "@/core/query";
import { getLogger } from "@/utils/logger";
import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";

/**
 * Schema para queries con soporte de sequential thinking
 * @since 0.2.0
 */
const querySchema = z.object({
	projectId: z.string(),
	query: z.string().min(1),
	/** @deprecated Use reasoningVisibility instead */
	useThinking: z.boolean().optional(),
	sessionId: z.string().optional(),
	/**
	 * Visibilidad del proceso de razonamiento
	 * - 'hidden': Solo respuesta final (default)
	 * - 'visible': Incluye pasos de razonamiento
	 * - 'on_demand': Disponible bajo demanda
	 * @since 0.2.0
	 */
	reasoningVisibility: z.enum(["hidden", "visible", "on_demand"]).optional(),
	/**
	 * Forzar uso de sequential thinking
	 * @since 0.2.0
	 */
	forceSequentialThinking: z.boolean().optional(),
});

type QueryRequest = z.infer<typeof querySchema>;

const logger = getLogger().child({ module: "QueryAPI" });

/**
 * Router para endpoints de query
 *
 * ## Endpoints
 *
 * ### POST /api/query
 * Ejecuta una query y retorna la respuesta.
 *
 * **Body:**
 * ```json
 * {
 *   "projectId": "string",
 *   "query": "string",
 *   "reasoningVisibility": "hidden" | "visible" | "on_demand",
 *   "forceSequentialThinking": boolean
 * }
 * ```
 *
 * **Response (visibility = 'hidden'):**
 * ```json
 * {
 *   "answer": "string",
 *   "sources": [...],
 *   "confidence": "high" | "medium" | "low" | "insufficient",
 *   "metadata": {
 *     "usedSequentialThinking": boolean,
 *     "reasoningConfidence": number
 *   }
 * }
 * ```
 *
 * **Response (visibility = 'visible'):**
 * ```json
 * {
 *   "answer": "string",
 *   "sources": [...],
 *   "confidence": "...",
 *   "reasoning": {
 *     "steps": [...],
 *     "totalConfidence": number,
 *     "reasoningPath": [...]
 *   },
 *   "metadata": { ... }
 * }
 * ```
 *
 * ### POST /api/query/stream
 * Streaming de respuestas con Server-Sent Events.
 *
 * @since 0.1.0
 * @version 0.2.0 - Added sequential thinking support
 */
export const queryRouter = new Hono()
	// Regular query
	.post("/", zValidator("json", querySchema), async (c) => {
		const data = c.req.valid("json");

		try {
			logger.info(
				{
					projectId: data.projectId,
					hasReasoningVisibility: !!data.reasoningVisibility,
					hasUseThinking: !!data.useThinking,
				},
				"Query request received",
			);

			const queryEngine = new QueryEngine();

			// Mapear opciones de la API a opciones del engine
			const visibility = data.reasoningVisibility ?? (data.useThinking ? "visible" : "hidden");

			const response = await queryEngine.query(data.query, {
				projectId: data.projectId,
				reasoningVisibility: visibility as ReasoningVisibility,
				forceSequentialThinking: data.forceSequentialThinking ?? data.useThinking,
			});

			// Construir respuesta según visibilidad
			const baseResponse = {
				answer: response.answer,
				sources: response.sources,
				confidence: response.confidence,
				metadata: {
					queryTimeMs: response.metadata.queryTimeMs,
					chunksRetrieved: response.metadata.chunksRetrieved,
					tokensUsed: response.metadata.tokensUsed,
					modelUsed: response.metadata.modelUsed,
					usedSequentialThinking: response.metadata.usedSequentialThinking,
					reasoningConfidence: response.metadata.reasoningConfidence,
				},
			};

			// Incluir reasoning solo si se solicitó visible
			if (visibility === "visible" && response.reasoning) {
				return c.json({
					...baseResponse,
					reasoning: {
						steps: response.reasoning.steps.map((s) => ({
							stepNumber: s.stepNumber,
							totalSteps: s.totalSteps,
							action: s.action,
							thought: s.thought,
							query: s.query,
							confidence: s.confidence,
							partialConclusion: s.partialConclusion,
							sourcesCount: s.sources.length,
							isRevision: s.isRevision,
							revisesStep: s.revisesStep,
						})),
						totalConfidence: response.reasoning.totalConfidence,
						reasoningPath: response.reasoning.reasoningPath,
						durationMs: response.reasoning.durationMs,
						metadata: response.reasoning.metadata,
					},
				});
			}

			return c.json(baseResponse);
		} catch (error) {
			logger.error({ error, query: data.query }, "Query failed");
			return c.json(
				{
					error: "Query failed",
					message: error instanceof Error ? error.message : "Unknown error",
				},
				500,
			);
		}
	})

	// Streaming query
	.post("/stream", zValidator("json", querySchema), async (c) => {
		const data = c.req.valid("json");

		const stream = new ReadableStream({
			async start(controller) {
				const encoder = new TextEncoder();

				try {
					const queryEngine = new QueryEngine();

					// Mapear opciones
					const visibility = data.reasoningVisibility ?? (data.useThinking ? "visible" : "hidden");

					// Send initial status
					controller.enqueue(
						encoder.encode(
							`data: ${JSON.stringify({
								type: "status",
								content: "Analyzing query...",
							})}\n\n`,
						),
					);

					// Execute query
					const response = await queryEngine.query(data.query, {
						projectId: data.projectId,
						reasoningVisibility: visibility as ReasoningVisibility,
						forceSequentialThinking: data.forceSequentialThinking ?? data.useThinking,
					});

					// If sequential thinking was used and visible, send reasoning steps first
					if (response.metadata.usedSequentialThinking && visibility === "visible") {
						controller.enqueue(
							encoder.encode(
								`data: ${JSON.stringify({
									type: "reasoning_start",
									steps: response.reasoning?.metadata.totalStepsExecuted,
								})}\n\n`,
							),
						);

						// Send each reasoning step
						for (const step of response.reasoning?.steps || []) {
							controller.enqueue(
								encoder.encode(
									`data: ${JSON.stringify({
										type: "reasoning_step",
										step: {
											stepNumber: step.stepNumber,
											totalSteps: step.totalSteps,
											action: step.action,
											thought: step.thought,
											confidence: step.confidence,
										},
									})}\n\n`,
								),
							);
							await new Promise((resolve) => setTimeout(resolve, 100));
						}

						controller.enqueue(
							encoder.encode(
								`data: ${JSON.stringify({
									type: "reasoning_complete",
									confidence: response.reasoning?.totalConfidence,
								})}\n\n`,
							),
						);
					}

					// Stream content in chunks
					const words = response.answer.split(" ");
					let currentContent = "";

					for (let i = 0; i < words.length; i++) {
						currentContent += (i > 0 ? " " : "") + words[i];

						// Send every 5 words or last word
						if ((i + 1) % 5 === 0 || i === words.length - 1) {
							controller.enqueue(
								encoder.encode(
									`data: ${JSON.stringify({
										type: "content",
										content: currentContent,
									})}\n\n`,
								),
							);
							await new Promise((resolve) => setTimeout(resolve, 50));
						}
					}

					// Send sources
					controller.enqueue(
						encoder.encode(
							`data: ${JSON.stringify({
								type: "sources",
								sources: response.sources,
							})}\n\n`,
						),
					);

					// Send completion with metadata
					controller.enqueue(
						encoder.encode(
							`data: ${JSON.stringify({
								type: "complete",
								confidence: response.confidence,
								metadata: {
									usedSequentialThinking: response.metadata.usedSequentialThinking,
									reasoningConfidence: response.metadata.reasoningConfidence,
									queryTimeMs: response.metadata.queryTimeMs,
								},
							})}\n\n`,
						),
					);

					controller.close();
				} catch (error) {
					logger.error({ error }, "Streaming query failed");
					controller.enqueue(
						encoder.encode(
							`data: ${JSON.stringify({
								type: "error",
								message: error instanceof Error ? error.message : "Query failed",
							})}\n\n`,
						),
					);
					controller.close();
				}
			},
		});

		return new Response(stream, {
			headers: {
				"Content-Type": "text/event-stream",
				"Cache-Control": "no-cache",
				Connection: "keep-alive",
			},
		});
	});
