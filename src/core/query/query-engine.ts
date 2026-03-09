import type { ProjectId } from "../../models/types";
import { getLogger } from "../../utils/logger";
import { type LLMOptions, getLLMService } from "../llm/llm.service";
import {
	type ReasoningVisibility,
	type SequentialReasoningResult,
	createSequentialReasoner,
	requiresSequentialThinking,
} from "../reasoning/sequential-reasoner";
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
	 * Útil para debugging o cuando se quiere máxima calidad.
	 * @default false
	 * @since 0.2.0
	 */
	forceSequentialThinking?: boolean;
}

const DEFAULT_QUERY_OPTIONS: QueryOptions = {
	format: "markdown",
	temperature: 0,
	maxTokens: 1024,
	includeSources: true,
	reasoningVisibility: "hidden",
	forceSequentialThinking: false,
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
		 * Pasos de razonamiento (solo si visibility != 'hidden')
		 * @since 0.2.0
		 */
		reasoningSteps?: SequentialReasoningResult["steps"];
		/**
		 * Confianza del razonamiento (0-1)
		 * @since 0.2.0
		 */
		reasoningConfidence?: number;
	};
	error?: string;
	/**
	 * Proceso de razonamiento completo (solo si visibility != 'hidden')
	 * @since 0.2.0
	 */
	reasoning?: SequentialReasoningResult;
}

/**
 * Main query engine that orchestrates the entire query pipeline:
 * 1. Analyze query intent
 * 2. Determine if sequential thinking is needed
 * 3a. Use standard RAG for simple queries
 * 3b. Use sequential reasoning for complex queries
 * 4. Generate and return response
 *
 * ## Sequential Thinking
 * Para queries complejas (detectadas automáticamente o forzadas),
 * el engine usa un proceso de razonamiento paso a paso:
 * - RETRIEVE: Búsqueda amplia inicial
 * - ANALYZE: Identificar gaps de información
 * - SYNTHESIZE: Conectar piezas de información
 * - VERIFY: Validar coherencia
 *
 * La visibilidad de este proceso es configurable via {@link QueryOptions.reasoningVisibility}
 *
 * @since 0.1.0
 * @version 0.2.0 - Added sequential thinking support
 */
export class QueryEngine {
	private analyzer = getQueryAnalyzer();
	private retrieval = getRetrievalService();
	private promptBuilder = getPromptBuilder();
	private responseProcessor = getResponseProcessor();
	private llmPromise = getLLMService();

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

		try {
			logger.info({ query: question, projectId: opts.projectId }, "Query started");

			// Step 1: Analyze query
			const analyzed = this.analyzer.analyze(question);

			// Step 2: Determine if sequential thinking is needed
			const needsSequentialThinking =
				opts.forceSequentialThinking || requiresSequentialThinking(question);

			logger.debug(
				{
					query: question,
					needsSequentialThinking,
					reasoningVisibility: opts.reasoningVisibility,
				},
				"Query analysis completed",
			);

			// Step 3: Route to appropriate execution strategy
			if (needsSequentialThinking) {
				logger.info({ query: question }, "Using sequential thinking for complex query");
				return this.executeSequentialQuery(question, analyzed, opts, startTime);
			}

			return this.executeStandardQuery(question, analyzed, opts, startTime);
		} catch (error) {
			const errorMessage = error instanceof Error ? error.message : "Unknown error";
			logger.error({ error, query: question }, "Query failed");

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
	 */
	private async executeSequentialQuery(
		question: string,
		analyzed: AnalyzedQuery,
		options: Required<QueryOptions>,
		startTime: number,
	): Promise<QueryResult> {
		// Create sequential reasoner with injected dependencies
		const reasoner = createSequentialReasoner({
			visibility: options.reasoningVisibility,
			projectId: options.projectId,
			retrieveFn: async (query, limit = 10) => {
				return this.retrieval.retrieve(this.analyzer.analyze(query), {
					projectId: options.projectId,
					limit: limit ?? 10,
					threshold: 0.5, // Umbral más bajo para búsqueda amplia
				});
			},
			generateFn: async (prompt) => {
				const llm = await this.llmPromise;
				const response = await llm.generate(prompt, {
					temperature: options.temperature,
					maxTokens: options.maxTokens,
				});
				return response.content;
			},
		});

		// Execute sequential reasoning
		const reasoningResult = await reasoner.reason(question);
		const totalTime = Date.now() - startTime;

		// Calculate retrieval time (approximate from steps)
		const retrievalTimeMs = reasoningResult.steps
			.filter((s) => s.action === "retrieve")
			.reduce((sum, s) => sum + 100, 0); // Estimación simplificada

		// Calculate generation time
		const generationTimeMs = totalTime - retrievalTimeMs;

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
	 * Mantiene el flujo original optimizado para queries directas
	 */
	private async executeStandardQuery(
		question: string,
		analyzed: AnalyzedQuery,
		options: Required<QueryOptions>,
		startTime: number,
	): Promise<QueryResult> {
		// Step 1: Retrieve relevant chunks
		const retrievalStart = Date.now();
		const chunks = await this.retrieval.retrieve(analyzed, {
			projectId: options.projectId,
			limit: 10,
			threshold: 0.6,
		});
		const retrievalTimeMs = Date.now() - retrievalStart;

		// Step 2: Check if we have any relevant information
		if (chunks.length === 0) {
			logger.warn({ query: question }, "No relevant chunks found");
			const processed = this.responseProcessor.processNoInfoResponse(Date.now() - startTime);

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
				},
			};
		}

		// Step 3: Build prompt
		const prompt = this.promptBuilder.build(analyzed, chunks, options.format);

		// Step 4: Generate response via LLM
		const generationStart = Date.now();
		const llmOptions: LLMOptions = {
			temperature: options.temperature,
			maxTokens: options.maxTokens,
		};

		const llm = await this.llmPromise;
		const llmResponse = await llm.generate(prompt.userPrompt, llmOptions);
		const generationTimeMs = Date.now() - generationStart;

		// Step 5: Process response
		const processed = this.responseProcessor.process(
			llmResponse,
			prompt.contextChunks,
			Date.now() - startTime,
		);

		const totalTime = Date.now() - startTime;

		logger.info(
			{
				query: question,
				chunksRetrieved: chunks.length,
				confidence: processed.confidence,
				queryTimeMs: totalTime,
				mode: "standard",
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
	 * Quick search without LLM generation
	 * Returns raw chunks for programmatic use
	 */
	async search(question: string, projectId?: ProjectId, limit = 5): Promise<RetrievedChunk[]> {
		const analyzed = this.analyzer.analyze(question);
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
