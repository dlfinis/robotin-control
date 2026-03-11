/**
 * Query Engine DI - Dependency Injection Implementation
 *
 * This module provides a QueryEngine implementation that uses the DI container
 * instead of singleton patterns, following SOLID principles.
 *
 * @module QueryEngineDI
 * @since 0.3.0
 */

import { type DIContainer, SERVICE_TOKENS } from "@/core/container";
import type {
	IKnowledgeService,
	ILLMService,
	IRetrievalService,
	Query,
	RetrievalOptions,
	RetrievalResult,
	RetrievedChunk,
} from "@/core/contracts";
import {
	type ReasoningVisibility,
	type SequentialReasoningResult,
	createSequentialReasoner,
	requiresSequentialThinking,
} from "@/core/reasoning/sequential-reasoner";
import type { ProjectId } from "@/models/types";
import { getLogger } from "@/utils/logger";
import { type ResponseFormat, getPromptBuilder } from "./prompt-builder";
import { type AnalyzedQuery, getQueryAnalyzer } from "./query-analyzer";
import { type ProcessedResponse, getResponseProcessor } from "./response-processor";

const logger = getLogger().child({ module: "QueryEngineDI" });

/**
 * Visibilidad del reasoning para queries complejas
 * @since 0.3.0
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
	 * @since 0.3.0
	 */
	reasoningVisibility?: ReasoningVisibility;
	/**
	 * Forzar uso de sequential thinking incluso para queries simples.
	 * Útil para debugging o cuando se quiere máxima calidad.
	 * @default false
	 * @since 0.3.0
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
		 * @since 0.3.0
		 */
		usedSequentialThinking?: boolean;
		/**
		 * Pasos de razonamiento (solo si visibility != 'hidden')
		 * @since 0.3.0
		 */
		reasoningSteps?: SequentialReasoningResult["steps"];
		/**
		 * Confianza del razonamiento (0-1)
		 * @since 0.3.0
		 */
		reasoningConfidence?: number;
	};
	error?: string;
	/**
	 * Proceso de razonamiento completo (solo si visibility != 'hidden')
	 * @since 0.3.0
	 */
	reasoning?: SequentialReasoningResult;
}

/**
 * Dependencies required by QueryEngineDI
 */
export interface QueryEngineDIDependencies {
	llmService: ILLMService;
	retrievalService: IRetrievalService;
	knowledgeService?: IKnowledgeService;
}

/**
 * Main query engine that orchestrates the entire query pipeline using Dependency Injection:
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
 * @since 0.3.0
 */
export class QueryEngineDI {
	private analyzer = getQueryAnalyzer();
	private promptBuilder = getPromptBuilder();
	private responseProcessor = getResponseProcessor();

	/**
	 * Creates a new QueryEngineDI instance with injected dependencies
	 * @param dependencies - The services required for query processing
	 */
	constructor(private readonly dependencies: QueryEngineDIDependencies) {
		logger.debug("QueryEngineDI initialized with dependencies");
	}

	/**
	 * Execute a query and return the result
	 *
	 * ## Flujo de ejecución
	 * 1. Analiza la query para detectar intención y complejidad
	 * 2. Si es compleja o se fuerza, usa {@link executeSequentialQuery}
	 * 3. Si es simple, usa {@link executeStandardQuery}
	 * 4. Retorna resultado con metadata apropiada
	 *
	 * @param question - The user's question
	 * @param options - Query options
	 * @returns Query result with answer and metadata
	 */
	async query(question: string, options: QueryOptions = {}): Promise<QueryResult> {
		const opts = { ...DEFAULT_QUERY_OPTIONS, ...options };
		const startTime = Date.now();

		try {
			logger.info({ query: question, projectId: opts.projectId }, "Query started (DI)");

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
				logger.info({ query: question }, "Using sequential thinking for complex query (DI)");
				return this.executeSequentialQuery(question, analyzed, opts, startTime);
			}

			return this.executeStandardQuery(question, analyzed, opts, startTime);
		} catch (error) {
			const errorMessage = error instanceof Error ? error.message : "Unknown error";
			logger.error({ error, query: question }, "Query failed (DI)");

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
	 *
	 * @param question - The user's question
	 * @param analyzed - Analyzed query metadata
	 * @param options - Query options
	 * @param startTime - Query start timestamp
	 * @returns Query result with sequential reasoning
	 */
	private async executeSequentialQuery(
		question: string,
		analyzed: AnalyzedQuery,
		options: Required<QueryOptions>,
		startTime: number,
	): Promise<QueryResult> {
		const { retrievalService, llmService } = this.dependencies;

		// Create sequential reasoner with injected dependencies
		const reasoner = createSequentialReasoner({
			visibility: options.reasoningVisibility,
			projectId: options.projectId,
			retrieveFn: async (query, limit = 10) => {
				const queryObj: Query = {
					text: query,
					projectId: options.projectId || "default",
				};

				const retrievalOptions: RetrievalOptions = {
					projectId: options.projectId || "default",
					limit: limit ?? 10,
					threshold: 0.5, // Umbral más bajo para búsqueda amplia
				};

				const result = await retrievalService.retrieve(queryObj, retrievalOptions);
				return result.chunks;
			},
			generateFn: async (prompt) => {
				const response = await llmService.generateResponse(
					{
						query: prompt,
						options: {
							temperature: options.temperature,
							maxTokens: options.maxTokens,
						},
					},
					{},
				);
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
			"Sequential query completed (DI)",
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
	 *
	 * @param question - The user's question
	 * @param analyzed - Analyzed query metadata
	 * @param options - Query options
	 * @param startTime - Query start timestamp
	 * @returns Query result with standard RAG response
	 */
	private async executeStandardQuery(
		question: string,
		analyzed: AnalyzedQuery,
		options: Required<QueryOptions>,
		startTime: number,
	): Promise<QueryResult> {
		const { retrievalService, llmService } = this.dependencies;

		// Step 1: Retrieve relevant chunks
		const retrievalStart = Date.now();

		const queryObj: Query = {
			text: question,
			projectId: options.projectId || "default",
		};

		const retrievalOptions: RetrievalOptions = {
			projectId: options.projectId || "default",
			limit: 10,
			threshold: 0.6,
		};

		const retrievalResult = await retrievalService.retrieve(queryObj, retrievalOptions);
		const chunks = retrievalResult.chunks;
		const retrievalTimeMs = Date.now() - retrievalStart;

		// Step 2: Check if we have any relevant information
		if (chunks.length === 0) {
			logger.warn({ query: question }, "No relevant chunks found (DI)");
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

		const llmResponse = await llmService.generateResponse(
			{
				query: prompt.userPrompt,
				options: {
					temperature: options.temperature,
					maxTokens: options.maxTokens,
				},
			},
			{},
		);

		const generationTimeMs = Date.now() - generationStart;

		// Step 5: Process response
		const processed = this.responseProcessor.process(
			{
				content: llmResponse.content,
				tokensUsed: llmResponse.metadata.usage?.totalTokens,
				model: llmResponse.metadata.model,
			},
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
			"Standard query completed (DI)",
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
				tokensUsed: llmResponse.metadata.usage?.totalTokens,
				modelUsed: llmResponse.metadata.model,
				usedSequentialThinking: false,
			},
		};
	}

	/**
	 * Map numeric confidence to categorical
	 * @param numericConfidence - Numeric confidence value (0-1)
	 * @returns Categorical confidence level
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
	 *
	 * @param question - The search query
	 * @param projectId - Optional project ID filter
	 * @param limit - Maximum number of results
	 * @returns Array of retrieved chunks
	 */
	async search(question: string, projectId?: ProjectId, limit = 5): Promise<RetrievedChunk[]> {
		const { retrievalService } = this.dependencies;

		const analyzed = this.analyzer.analyze(question);

		const queryObj: Query = {
			text: question,
			projectId: projectId || "default",
		};

		const retrievalOptions: RetrievalOptions = {
			projectId: projectId || "default",
			limit,
		};

		const result = await retrievalService.retrieve(queryObj, retrievalOptions);
		return result.chunks;
	}

	/**
	 * Check if the query engine is ready
	 * Verifies that the LLM service is available
	 *
	 * @returns True if the engine is ready to process queries
	 */
	async isReady(): Promise<boolean> {
		try {
			const { llmService } = this.dependencies;
			const provider = llmService.getProvider();
			// Check if provider is available (has a valid getName method)
			return provider && typeof provider.getName === "function";
		} catch {
			return false;
		}
	}
}

/**
 * Factory function to create a QueryEngineDI instance from a DI container
 *
 * This factory resolves all required dependencies from the container and
 * returns a fully configured QueryEngineDI instance.
 *
 * @param container - The DI container to resolve dependencies from
 * @returns Configured QueryEngineDI instance
 * @throws Error if required services are not registered in the container
 *
 * @example
 * ```typescript
 * const container = createDIContainer();
 * // ... register services ...
 * const queryEngine = createQueryEngineDI(container);
 * const result = await queryEngine.query("What is the architecture?");
 * ```
 */
export function createQueryEngineDI(container: DIContainer): QueryEngineDI {
	// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
	// Resolve required dependencies
	const llmService = container.resolve<ILLMService>(SERVICE_TOKENS.LLM_SERVICE);
	const retrievalService = container.resolve<IRetrievalService>(SERVICE_TOKENS.RETRIEVAL_SERVICE);

	// Resolve optional dependencies
	let knowledgeService: IKnowledgeService | undefined;
	try {
		knowledgeService = container.resolve<IKnowledgeService>(SERVICE_TOKENS.KNOWLEDGE_SERVICE);
	} catch {
		logger.debug("KnowledgeService not registered in container, continuing without it");
	}

	logger.info("QueryEngineDI created from DI container");

	return new QueryEngineDI({
		llmService,
		retrievalService,
		knowledgeService,
	});
}

export default QueryEngineDI;
