import { SemanticCodeParser } from "@/core/parser";
import { QueryEngine, type ReasoningVisibility } from "@/core/query";
import { getLogger } from "@/utils/logger";
import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";

/**
 * Schema for reasoning analysis requests
 * @since 0.2.0
 */
const reasoningRequestSchema = z.object({
	projectId: z.string(),
	query: z.string().min(1),
	/**
	 * Visibility of the reasoning process
	 * - 'hidden': Only final response
	 * - 'visible': Include reasoning steps
	 * - 'on_demand': Available on demand
	 */
	visibility: z.enum(["hidden", "visible", "on_demand"]).optional(),
	/**
	 * Whether to include semantic analysis in the response
	 */
	includeAnalysis: z.boolean().optional(),
});

type ReasoningRequest = z.infer<typeof reasoningRequestSchema>;

/**
 * Schema for semantic code analysis requests
 * @since 0.2.0
 */
const semanticAnalysisSchema = z.object({
	code: z.string().min(1),
	language: z.string().optional(),
});

type SemanticAnalysisRequest = z.infer<typeof semanticAnalysisSchema>;

const logger = getLogger().child({ module: "ReasoningAPI" });

/**
 * In-memory store for reasoning steps (for on_demand retrieval)
 * In production, this should use Redis or a database
 */
const reasoningStepsStore = new Map<
	string,
	{
		projectId: string;
		query: string;
		steps: Array<{
			stepNumber: number;
			totalSteps: number;
			action: string;
			thought: string;
			query?: string;
			confidence: number;
			partialConclusion?: string;
			sourcesCount: number;
			isRevision: boolean;
			revisesStep?: number;
		}>;
		totalConfidence: number;
		timestamp: Date;
	}
>();

/**
 * Clean up old entries periodically (older than 1 hour)
 */
setInterval(
	() => {
		const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
		for (const [key, value] of reasoningStepsStore.entries()) {
			if (value.timestamp < oneHourAgo) {
				reasoningStepsStore.delete(key);
			}
		}
	},
	15 * 60 * 1000,
); // Run every 15 minutes

/**
 * Router for reasoning and semantic analysis endpoints
 *
 * ## Endpoints
 *
 * ### POST /api/reasoning/analyze
 * Execute query with full reasoning steps returned.
 *
 * **Body:**
 * ```json
 * {
 *   "projectId": "string",
 *   "query": "string",
 *   "visibility": "hidden" | "visible" | "on_demand",
 *   "includeAnalysis": boolean
 * }
 * ```
 *
 * **Response:**
 * ```json
 * {
 *   "queryId": "string",
 *   "answer": "string",
 *   "sources": [...],
 *   "confidence": "high" | "medium" | "low" | "insufficient",
 *   "reasoning": {
 *     "steps": [...],
 *     "totalConfidence": number,
 *     "reasoningPath": [...]
 *   }
 * }
 * ```
 *
 * ### POST /api/reasoning/stream
 * Streaming version with Server-Sent Events.
 *
 * ### POST /api/reasoning/semantic
 * Analyze code semantically using AST analysis.
 *
 * **Body:**
 * ```json
 * {
 *   "code": "string",
 *   "language": "string" (optional)
 * }
 * ```
 *
 * **Response:**
 * ```json
 * {
 *   "entities": [...],
 *   "patterns": [...],
 *   "complexity": {...},
 *   "dependencies": [...]
 * }
 * ```
 *
 * ### GET /api/reasoning/steps/:queryId
 * Get reasoning steps for a previous query.
 *
 * @since 0.2.0
 */
export const reasoningRouter = new Hono()
	// Analyze query with full reasoning
	.post("/analyze", zValidator("json", reasoningRequestSchema), async (c) => {
		const data = c.req.valid("json");
		const queryId = crypto.randomUUID();

		try {
			logger.info(
				{
					queryId,
					projectId: data.projectId,
					visibility: data.visibility,
					includeAnalysis: data.includeAnalysis,
				},
				"Reasoning analysis request received",
			);

			const queryEngine = new QueryEngine();
			const visibility = data.visibility ?? "visible";

			const response = await queryEngine.query(data.query, {
				projectId: data.projectId,
				reasoningVisibility: visibility as ReasoningVisibility,
				forceSequentialThinking: true,
			});

			// Store steps for on_demand retrieval
			if (response.reasoning?.steps) {
				reasoningStepsStore.set(queryId, {
					projectId: data.projectId,
					query: data.query,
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
					timestamp: new Date(),
				});
			}

			// Build response
			const baseResponse = {
				queryId,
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

			// Include reasoning steps
			if (response.reasoning) {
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
			logger.error({ error, queryId, query: data.query }, "Reasoning analysis failed");
			return c.json(
				{
					queryId,
					error: "Reasoning analysis failed",
					message: error instanceof Error ? error.message : "Unknown error",
				},
				500,
			);
		}
	})

	// Streaming query with reasoning
	.post("/stream", zValidator("json", reasoningRequestSchema), async (c) => {
		const data = c.req.valid("json");
		const queryId = crypto.randomUUID();

		const stream = new ReadableStream({
			async start(controller) {
				const encoder = new TextEncoder();

				try {
					logger.info(
						{
							queryId,
							projectId: data.projectId,
							visibility: data.visibility,
						},
						"Streaming reasoning request received",
					);

					const queryEngine = new QueryEngine();
					const visibility = data.visibility ?? "visible";

					// Send initial status with queryId
					controller.enqueue(
						encoder.encode(
							`data: ${JSON.stringify({
								type: "init",
								queryId,
								content: "Initializing reasoning process...",
							})}\n\n`,
						),
					);

					// Send status update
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
						forceSequentialThinking: true,
					});

					// Store steps for later retrieval
					if (response.reasoning?.steps) {
						reasoningStepsStore.set(queryId, {
							projectId: data.projectId,
							query: data.query,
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
							timestamp: new Date(),
						});
					}

					// If reasoning was used, stream reasoning steps first
					if (response.metadata.usedSequentialThinking && response.reasoning) {
						controller.enqueue(
							encoder.encode(
								`data: ${JSON.stringify({
									type: "reasoning_start",
									steps: response.reasoning.metadata.totalStepsExecuted,
								})}\n\n`,
							),
						);

						// Send each reasoning step
						for (const step of response.reasoning.steps) {
							controller.enqueue(
								encoder.encode(
									`data: ${JSON.stringify({
										type: "reasoning_step",
										step: {
											stepNumber: step.stepNumber,
											totalSteps: step.totalSteps,
											action: step.action,
											thought: step.thought,
											query: step.query,
											confidence: step.confidence,
											partialConclusion: step.partialConclusion,
											isRevision: step.isRevision,
											revisesStep: step.revisesStep,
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
									confidence: response.reasoning.totalConfidence,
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
								queryId,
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
					logger.error({ error, queryId }, "Streaming reasoning failed");
					controller.enqueue(
						encoder.encode(
							`data: ${JSON.stringify({
								type: "error",
								queryId,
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
	})

	// Semantic code analysis
	.post("/semantic", zValidator("json", semanticAnalysisSchema), async (c) => {
		const data = c.req.valid("json");

		try {
			logger.info(
				{
					hasLanguage: !!data.language,
					codeLength: data.code.length,
				},
				"Semantic analysis request received",
			);

			const parser = new SemanticCodeParser();

			// Create a dummy filename based on language if provided
			const fileName = data.language
				? `analysis.${data.language.replace("typescript", "ts").replace("javascript", "js")}`
				: "analysis.ts";

			const result = await parser.parse(data.code, fileName);
			const metadata = result.metadata as {
				entities: Array<{
					type: string;
					name: string;
					lineStart: number;
					lineEnd: number;
					signature?: string;
					docstring?: string;
					parameters?: string[];
					returnType?: string;
					modifiers?: string[];
					isExported?: boolean;
					isAsync?: boolean;
					isStatic?: boolean;
				}>;
				dependencies: Array<{
					source: string;
					items: string[];
					isDefault?: boolean;
					line: number;
				}>;
				patterns: Array<{
					type: string;
					name: string;
					confidence: number;
					entities: string[];
					lineStart: number;
					lineEnd: number;
				}>;
				complexity: {
					cyclomatic: number;
					cognitive: number;
					linesOfCode: number;
					commentRatio: number;
				};
				exports: string[];
				entryPoints: string[];
			};

			return c.json({
				entities: metadata.entities.map((e) => ({
					type: e.type,
					name: e.name,
					location: {
						lineStart: e.lineStart,
						lineEnd: e.lineEnd,
					},
					signature: e.signature,
					docstring: e.docstring,
					parameters: e.parameters,
					returnType: e.returnType,
					modifiers: e.modifiers,
					isExported: e.isExported,
					isAsync: e.isAsync,
					isStatic: e.isStatic,
				})),
				patterns: metadata.patterns.map((p) => ({
					type: p.type,
					name: p.name,
					confidence: p.confidence,
					entities: p.entities,
					location: {
						lineStart: p.lineStart,
						lineEnd: p.lineEnd,
					},
				})),
				complexity: {
					cyclomatic: metadata.complexity.cyclomatic,
					cognitive: metadata.complexity.cognitive,
					linesOfCode: metadata.complexity.linesOfCode,
					commentRatio: metadata.complexity.commentRatio,
					estimatedLevel:
						metadata.complexity.cyclomatic > 20
							? "high"
							: metadata.complexity.cyclomatic > 10
								? "medium"
								: "low",
				},
				dependencies: metadata.dependencies.map((d) => ({
					source: d.source,
					items: d.items,
					isDefault: d.isDefault,
					line: d.line,
				})),
				exports: metadata.exports,
				entryPoints: metadata.entryPoints,
			});
		} catch (error) {
			logger.error({ error }, "Semantic analysis failed");
			return c.json(
				{
					error: "Semantic analysis failed",
					message: error instanceof Error ? error.message : "Unknown error",
				},
				500,
			);
		}
	})

	// Get reasoning steps for a previous query
	.get("/steps/:queryId", async (c) => {
		const queryId = c.req.param("queryId");

		try {
			logger.info({ queryId }, "Retrieving reasoning steps");

			const stored = reasoningStepsStore.get(queryId);

			if (!stored) {
				return c.json(
					{
						error: "Reasoning steps not found",
						message:
							"The queryId may be expired or invalid. Reasoning steps are stored for 1 hour.",
					},
					404,
				);
			}

			return c.json({
				queryId,
				projectId: stored.projectId,
				query: stored.query,
				steps: stored.steps,
				totalConfidence: stored.totalConfidence,
				timestamp: stored.timestamp.toISOString(),
			});
		} catch (error) {
			logger.error({ error, queryId }, "Failed to retrieve reasoning steps");
			return c.json(
				{
					error: "Failed to retrieve reasoning steps",
					message: error instanceof Error ? error.message : "Unknown error",
				},
				500,
			);
		}
	});
