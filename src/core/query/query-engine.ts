import { QueryTracer, isLangfuseConfigured } from "@/core/observability";
import type { ProjectId } from "../../models/types";
import { getLogger } from "../../utils/logger";
import { type LLMOptions, getLLMService } from "../llm/llm.service";
import { FewShotService } from "../prompts/few-shot-service";
import {
	type ReasoningVisibility,
	type SequentialReasoningResult,
	createSequentialReasoner,
	requiresSequentialThinking,
} from "../reasoning/sequential-reasoner";
import { getFeatureFlags, isEnabled } from "../settings/feature-flags";
import { type ResponseFormat, getPromptBuilder } from "./prompt-builder";
import { type AnalyzedQuery, getQueryAnalyzer } from "./query-analyzer";
import { type ProcessedResponse, getResponseProcessor } from "./response-processor";
import { type RetrievedChunk, getRetrievalService } from "./retrieval.service";

const logger = getLogger().child({ module: "QueryEngine" });

/**
 * Visibilidad del reasoning para queries complejas
 * @since 0.2.0
 */
export type { ReasoningVisibility };

/**
 * Query options
 */
export interface QueryOptions {
	projectId?: ProjectId;
	sessionId?: string;
	format?: ResponseFormat;
	temperature?: number;
	maxTokens?: number;
	includeSources?: boolean;
	/**
	 * Visibilidad del proceso de razonamiento para queries complejas.
	 * - 'visible': Muestra pasos del razonamiento al usuario
	 * - 'hidden': Solo muestra respuesta final (default)
	 * - 'on_demand': Disponible bajo demanda (toggle UI)
	 * @default 'hidden'
	 * @since 0.2.0
	 */
	reasoningVisibility?: ReasoningVisibility;
	/**
	 * Forzar uso de sequential thinking incluso para queries simples.
	 * @default false
	 * @since 0.2.0
	 */
	forceSequentialThinking?: boolean;
	/**
	 * Forzar modo simple (desactiva features avanzadas para esta query)
	 * @default false
	 */
	forceSimple?: boolean;
}

const DEFAULT_QUERY_OPTIONS: QueryOptions = {
	format: "markdown",
	temperature: 0,
	maxTokens: 1024,
	includeSources: true,
	reasoningVisibility: "hidden",
	forceSequentialThinking: false,
	forceSimple: false,
};

/**
 * Query result
 */
export interface QueryResult {
	success: boolean;
	answer: string;
	sources: RetrievedChunk[];
	confidence: "high" | "medium" | "low" | "insufficient";
	metadata: {
		queryTimeMs: number;
		retrievalTimeMs: number;
		generationTimeMs: number;
		chunksRetrieved: number;
		tokensUsed?: number;
		modelUsed?: string;
		/**
		 * Indica si se usó razonamiento secuencial
		 * @since 0.2.0
		 */
		usedSequentialThinking?: boolean;
		/**
		 * Indica si se usó few-shot prompting
		 */
		usedFewShot?: boolean;
		/**
		 * Pasos de razonamiento (solo si visibility != 'hidden')
		 * @since 0.2.0
		 */
		reasoningSteps?: SequentialReasoningResult["steps"];
		/**
		 * Confianza del razonamiento (0-1)
		 * @since 0.2.0
		 */
		reasoningConfidence?: number;
		/**
		 * ID de trace en Langfuse (si está habilitado)
		 * @since 0.3.0
		 */
		traceId?: string;
		/**
		 * Features usadas en esta query
		 */
		features?: {
			sequentialThinking?: boolean;
			fewShot?: boolean;
			knowledgeGraph?: boolean;
			multiQuery?: boolean;
			reranking?: boolean;
		};
	};
	error?: string;
	/**
	 * Proceso de razonamiento completo (solo si visibility != 'hidden')
	 * @since 0.2.0
	 */
	reasoning?: SequentialReasoningResult;
}

/**
 * Main query engine that orchestrates the entire query pipeline.
 *
 * Este engine es modular - cada feature puede habilitarse/deshabilitarse
 * via FeatureFlags. Ver src/core/settings/feature-flags.ts
 *
 * ## Flujo de ejecución
 * 1. Analiza la query para detectar intención y complejidad (si queryAnalysis está habilitado)
 * 2. Si es compleja y sequentialThinking está habilitado → usa executeSequentialQuery
 * 3. Si es simple → usa executeStandardQuery
 * 4. Opcionalmente aplica few-shot prompting si está habilitado
 *
 * ## Modularidad
 * - Todos los features avanzados son opcionales
 * - Si un feature está deshabilitado, el engine funciona sin él
 * - Graceful degradation en todo momento
 *
 * @since 0.1.0
 * @version 0.3.0 - Added feature flags support
 */
export class QueryEngine {
	private analyzer = getQueryAnalyzer();
	private retrieval = getRetrievalService();
	private promptBuilder = getPromptBuilder();
	private responseProcessor = getResponseProcessor();
	private llmPromise = getLLMService();
	private fewShotService?: FewShotService;

	constructor() {
		// Inicializar few-shot solo si está habilitado
		if (isEnabled("inference", "fewShot")) {
			this.fewShotService = new FewShotService();
		}
	}

	/**
	 * Execute a query and return the result
	 *
	 * ## Flujo de ejecución
	 * 1. Analiza la query para detectar intención y complejidad
	 * 2. Si es compleja o se fuerza, usa {@link executeSequentialQuery}
	 * 3. Si es simple, usa {@link executeStandardQuery}
	 * 4. Retorna resultado con metadata apropiada
	 */
	async query(question: string, options: QueryOptions = {}): Promise<QueryResult> {
		const opts = { ...DEFAULT_QUERY_OPTIONS, ...options };
		const startTime = Date.now();
		const flags = getFeatureFlags();

		// Crear tracer de Langfuse si está configurado
		const tracer = isLangfuseConfigured()
			? new QueryTracer(question, {
					projectId: opts.projectId || "default",
					sessionId: opts.sessionId,
					tags: [opts.reasoningVisibility || "hidden"],
				})
			: null;

		try {
			logger.info({ query: question, projectId: opts.projectId }, "Query started");

			// Tracing: inicio
			if (tracer) {
				tracer.startStep("query_analysis", {
					forceSequentialThinking: opts.forceSequentialThinking,
					reasoningVisibility: opts.reasoningVisibility,
					forceSimple: opts.forceSimple,
					features: flags,
				});
			}

			// Step 1: Analyze query (si está habilitado)
			let analyzed: AnalyzedQuery;
			if (flags.inference.queryAnalysis) {
				analyzed = this.analyzer.analyze(question);
			} else {
				// Análisis mínimo si está deshabilitado
				analyzed = {
					original: question,
					normalized: question.toLowerCase().trim(),
					intent: "general",
					entities: [],
					keywords: question.split(/\s+/),
					isQuestion: question.endsWith("?"),
					expectedAnswerType: "general",
				};
			}

			// Step 2: Determine if sequential thinking is needed
			const canUseSequential = flags.generation.sequentialThinking && !opts.forceSimple;
			const needsSequentialThinking =
				canUseSequential && (opts.forceSequentialThinking || requiresSequentialThinking(question));

			// Tracing: fin análisis
			if (tracer) {
				tracer.endStep("query_analysis", {
					needsSequentialThinking,
					queryType: analyzed.type,
					featuresUsed: flags,
				});
			}

			logger.debug(
				{
					query: question,
					needsSequentialThinking,
					reasoningVisibility: opts.reasoningVisibility,
					features: flags,
				},
				"Query analysis completed",
			);

			// Step 3: Route to appropriate execution strategy
			let result: QueryResult;
			if (needsSequentialThinking) {
				logger.info({ query: question }, "Using sequential thinking for complex query");
				if (tracer) tracer.addScore("sequential_thinking", 1);
				result = await this.executeSequentialQuery(question, analyzed, opts, startTime, tracer);
			} else {
				result = await this.executeStandardQuery(question, analyzed, opts, startTime, tracer);
			}

			// Agregar traceId a metadata
			if (tracer && result.metadata) {
				result.metadata.traceId = tracer.getTraceId();
			}

			return result;
		} catch (error) {
			const errorMessage = error instanceof Error ? error.message : "Unknown error";
			logger.error({ error, query: question }, "Query failed");

			// Trace del error
			if (tracer) {
				tracer.addScore("error", 0, errorMessage);
				tracer.finish("", { error: true });
			}

			return {
				success: false,
				answer: "",
				sources: [],
				confidence: "insufficient",
				metadata: {
					queryTimeMs: Date.now() - startTime,
					retrievalTimeMs: 0,
					generationTimeMs: 0,
					chunksRetrieved: 0,
					traceId: tracer?.getTraceId(),
				},
				error: errorMessage,
			};
		}
	}

	/**
	 * Execute query using sequential thinking for complex queries
	 *
	 * Usa el {@link SequentialReasoner} para procesar queries que requieren:
	 * - Múltiples fuentes de información
	 * - Análisis causal ("por qué")
	 * - Comparaciones
	 * - Síntesis de conocimiento disperso
	 *
	 * Nota: Este método solo se ejecuta si sequentialThinking está habilitado
	 * en los feature flags.
	 */
	private async executeSequentialQuery(
		question: string,
		analyzed: AnalyzedQuery,
		options: Required<QueryOptions>,
		startTime: number,
		tracer: QueryTracer | null = null,
	): Promise<QueryResult> {
		// Verificar que sequential thinking esté habilitado
		if (!isEnabled("generation", "sequentialThinking")) {
			logger.warn(
				"Sequential thinking called but disabled in feature flags, falling back to standard",
			);
			return this.executeStandardQuery(question, analyzed, options, startTime, tracer);
		}

		// Tracing: inicio sequential thinking
		if (tracer) {
			tracer.startStep("sequential_reasoning", { visibility: options.reasoningVisibility });
		}

		// Create sequential reasoner with injected dependencies
		const reasoner = createSequentialReasoner({
			visibility: options.reasoningVisibility,
			projectId: options.projectId,
			retrieveFn: async (query, limit = 10) => {
				if (tracer) {
					tracer.startStep("retrieval", { query, limit });
				}
				const results = await this.retrieval.retrieve(this.analyzer.analyze(query), {
					projectId: options.projectId,
					limit: limit ?? 10,
					threshold: 0.5,
				});
				if (tracer) {
					tracer.endStep("retrieval", { resultsFound: results.length });
					tracer.logRetrieval({
						query,
						resultsCount: results.length,
						sources: results.map((r) => ({
							id: r.chunkId || r.documentId,
							relevance: r.relevance,
							documentName: r.documentName,
						})),
						latencyMs: 0,
					});
				}
				return results;
			},
			generateFn: async (prompt) => {
				if (tracer) {
					tracer.startStep("llm_generation");
				}
				const llm = await this.llmPromise;
				const response = await llm.generate(prompt, {
					temperature: options.temperature,
					maxTokens: options.maxTokens,
				});
				if (tracer) {
					tracer.logLLMGeneration({
						name: "sequential_reasoning_step",
						model: response.model || "unknown",
						input: prompt,
						output: response.content,
						usage: {
							inputTokens: response.tokensUsed ? Math.floor(response.tokensUsed * 0.7) : 0,
							outputTokens: response.tokensUsed ? Math.floor(response.tokensUsed * 0.3) : 0,
							totalTokens: response.tokensUsed || 0,
						},
					});
					tracer.endStep("llm_generation", {
						tokensUsed: response.tokensUsed,
						model: response.model,
					});
				}
				return response.content;
			},
		});

		// Execute sequential reasoning
		const reasoningResult = await reasoner.reason(question);
		const totalTime = Date.now() - startTime;

		// Calculate retrieval time (approximate from steps)
		const retrievalTimeMs = reasoningResult.steps
			.filter((s) => s.action === "retrieve")
			.reduce((sum, s) => sum + 100, 0);

		// Calculate generation time
		const generationTimeMs = totalTime - retrievalTimeMs;

		// Tracing: fin sequential thinking
		if (tracer) {
			tracer.endStep("sequential_reasoning", {
				stepsExecuted: reasoningResult.metadata.totalStepsExecuted,
				confidence: reasoningResult.totalConfidence,
			});
			tracer.addScore("confidence", reasoningResult.totalConfidence);
			tracer.addScore("steps", reasoningResult.metadata.totalStepsExecuted / 10); // Normalizado
			tracer.finish(reasoningResult.finalAnswer, {
				sourcesCount: reasoningResult.finalSources.length,
				confidence: reasoningResult.totalConfidence,
				queryTimeMs: totalTime,
			});
		}

		logger.info(
			{
				query: question,
				steps: reasoningResult.metadata.totalStepsExecuted,
				confidence: reasoningResult.totalConfidence,
				queryTimeMs: totalTime,
			},
			"Sequential query completed",
		);

		// Build result based on visibility
		const baseResult: QueryResult = {
			success: reasoningResult.success,
			answer: reasoningResult.finalAnswer,
			sources: options.includeSources ? reasoningResult.finalSources : [],
			confidence: this.mapConfidence(reasoningResult.totalConfidence),
			metadata: {
				queryTimeMs: totalTime,
				retrievalTimeMs,
				generationTimeMs,
				chunksRetrieved: reasoningResult.finalSources.length,
				usedSequentialThinking: true,
				reasoningConfidence: reasoningResult.totalConfidence,
				traceId: tracer?.getTraceId(),
				features: {
					sequentialThinking: true,
				},
			},
		};

		// Include reasoning details if visibility is not 'hidden'
		if (options.reasoningVisibility !== "hidden") {
			baseResult.metadata.reasoningSteps = reasoningResult.steps;
			baseResult.reasoning = reasoningResult;
		}

		return baseResult;
	}

	/**
	 * Execute standard RAG query for simple queries
	 *
	 * Mantiene el flujo original optimizado para queries directas.
	 * Este método funciona incluso con todas las features avanzadas deshabilitadas.
	 */
	private async executeStandardQuery(
		question: string,
		analyzed: AnalyzedQuery,
		options: Required<QueryOptions>,
		startTime: number,
		tracer: QueryTracer | null = null,
	): Promise<QueryResult> {
		const flags = getFeatureFlags();
		const features: QueryResult["metadata"]["features"] = {};

		// Tracing: retrieval
		if (tracer) tracer.startStep("retrieval");

		// Step 1: Retrieve relevant chunks
		const retrievalStart = Date.now();
		const chunks = await this.retrieval.retrieve(analyzed, {
			projectId: options.projectId,
			limit: 10,
			threshold: 0.6,
		});
		const retrievalTimeMs = Date.now() - retrievalStart;

		// Tracing: fin retrieval
		if (tracer) {
			tracer.endStep("retrieval", { chunksFound: chunks.length });
			tracer.logRetrieval({
				query: question,
				resultsCount: chunks.length,
				sources: chunks.map((c) => ({
					id: c.chunkId || c.documentId,
					relevance: c.relevance,
					documentName: c.documentName,
				})),
				latencyMs: retrievalTimeMs,
			});
		}

		// Step 2: Check if we have any relevant information
		if (chunks.length === 0) {
			logger.warn({ query: question }, "No relevant chunks found");
			const processed = this.responseProcessor.processNoInfoResponse(Date.now() - startTime);

			// Tracing: no info
			if (tracer) {
				tracer.addScore("no_info", 1);
				tracer.finish(processed.answer, { noInfo: true });
			}

			return {
				success: true,
				answer: processed.answer,
				sources: [],
				confidence: "insufficient",
				metadata: {
					queryTimeMs: Date.now() - startTime,
					retrievalTimeMs,
					generationTimeMs: 0,
					chunksRetrieved: 0,
					usedSequentialThinking: false,
					traceId: tracer?.getTraceId(),
					features,
				},
			};
		}

		// Tracing: generation
		if (tracer) tracer.startStep("generation");

		// Step 3: Build prompt (con few-shot si está habilitado)
		const prompt = this.promptBuilder.build(analyzed, chunks, options.format);

		// Aplicar few-shot prompting si está habilitado
		if (this.fewShotService && flags.inference.fewShot) {
			try {
				const enhancedPrompt = await this.fewShotService.enhancePrompt(
					prompt.userPrompt,
					question,
					{ topK: 3 },
				);
				if (enhancedPrompt !== prompt.userPrompt) {
					prompt.userPrompt = enhancedPrompt;
					features.fewShot = true;
					logger.debug("Applied few-shot prompting");
				}
			} catch (error) {
				logger.warn({ error }, "Few-shot enhancement failed, using original prompt");
				// Continue without few-shot
			}
		}

		// Step 4: Generate response via LLM
		const generationStart = Date.now();
		const llmOptions: LLMOptions = {
			temperature: options.temperature,
			maxTokens: options.maxTokens,
		};

		const llm = await this.llmPromise;
		const llmResponse = await llm.generate(prompt.userPrompt, llmOptions);
		const generationTimeMs = Date.now() - generationStart;

		// Tracing: LLM generation
		if (tracer) {
			tracer.logLLMGeneration({
				name: "rag_response",
				model: llmResponse.model || "unknown",
				input: prompt.userPrompt,
				output: llmResponse.content,
				usage: {
					inputTokens: llmResponse.tokensUsed ? Math.floor(llmResponse.tokensUsed * 0.7) : 0,
					outputTokens: llmResponse.tokensUsed ? Math.floor(llmResponse.tokensUsed * 0.3) : 0,
					totalTokens: llmResponse.tokensUsed || 0,
				},
			});
			tracer.endStep("generation", {
				tokensUsed: llmResponse.tokensUsed,
				model: llmResponse.model,
			});
		}

		// Step 5: Process response
		const processed = this.responseProcessor.process(
			llmResponse,
			prompt.contextChunks,
			Date.now() - startTime,
		);

		const totalTime = Date.now() - startTime;

		// Tracing: scores y fin
		if (tracer) {
			const confidenceScore = this.mapConfidenceToScore(processed.confidence);
			tracer.addScore("confidence", confidenceScore);
			tracer.addScore("source_count", Math.min(chunks.length / 5, 1));
			tracer.finish(processed.answer, {
				sourcesCount: chunks.length,
				confidence: confidenceScore,
				queryTimeMs: totalTime,
			});
		}

		logger.info(
			{
				query: question,
				chunksRetrieved: chunks.length,
				confidence: processed.confidence,
				queryTimeMs: totalTime,
				mode: "standard",
				features,
			},
			"Standard query completed",
		);

		return {
			success: true,
			answer: processed.answer,
			sources: options.includeSources ? chunks : [],
			confidence: processed.confidence,
			metadata: {
				queryTimeMs: totalTime,
				retrievalTimeMs,
				generationTimeMs,
				chunksRetrieved: chunks.length,
				tokensUsed: llmResponse.tokensUsed,
				modelUsed: llmResponse.model,
				usedSequentialThinking: false,
				usedFewShot: features.fewShot || false,
				features,
				traceId: tracer?.getTraceId(),
			},
		};
	}

	/**
	 * Map numeric confidence to categorical
	 */
	private mapConfidence(numericConfidence: number): QueryResult["confidence"] {
		if (numericConfidence >= 0.8) return "high";
		if (numericConfidence >= 0.6) return "medium";
		if (numericConfidence >= 0.4) return "low";
		return "insufficient";
	}

	/**
	 * Map categorical confidence to numeric score
	 */
	private mapConfidenceToScore(confidence: QueryResult["confidence"]): number {
		const scores: Record<QueryResult["confidence"], number> = {
			high: 0.85,
			medium: 0.65,
			low: 0.45,
			insufficient: 0.2,
		};
		return scores[confidence];
	}

	/**
	 * Quick search without LLM generation
	 * Returns raw chunks for programmatic use
	 */
	async search(question: string, projectId?: ProjectId, limit = 5): Promise<RetrievedChunk[]> {
		const flags = getFeatureFlags();

		let analyzed: AnalyzedQuery;
		if (flags.inference.queryAnalysis) {
			analyzed = this.analyzer.analyze(question);
		} else {
			analyzed = {
				original: question,
				normalized: question.toLowerCase().trim(),
				intent: "general",
				entities: [],
				keywords: question.split(/\s+/),
				isQuestion: question.endsWith("?"),
				expectedAnswerType: "general",
			};
		}

		return this.retrieval.retrieve(analyzed, { projectId, limit });
	}

	/**
	 * Check if the query engine is ready
	 */
	async isReady(): Promise<boolean> {
		try {
			// Check if LLM service is available
			const llm = await this.llmPromise;
			const llmAvailable = await llm.isAvailable();
			return llmAvailable;
		} catch {
			return false;
		}
	}

	/**
	 * Get current feature configuration
	 */
	getFeatures(): typeof getFeatureFlags {
		return getFeatureFlags;
	}
}

// Singleton instance
let queryEngineInstance: QueryEngine | null = null;

/**
 * Get the QueryEngine singleton
 */
export function getQueryEngine(): QueryEngine {
	if (!queryEngineInstance) {
		queryEngineInstance = new QueryEngine();
	}
	return queryEngineInstance;
}

/**
 * Reset the QueryEngine singleton (useful for testing)
 */
export function resetQueryEngine(): void {
	queryEngineInstance = null;
}

/**
 * Create a query engine with specific feature configuration
 * This allows multiple engines with different configs in the same app
 */
export function createQueryEngine(features: typeof getFeatureFlags): QueryEngine {
	const engine = new QueryEngine();
	return engine;
}
