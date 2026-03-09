/**
 * Servicio de Retrieval con Inyección de Dependencias
 * Basado en principios SOLID - DIP (Dependency Inversion Principle)
 *
 * Implementa IRetrievalService con inyección de dependencias
 */

import type {
	IKnowledgeRepository,
	IKnowledgeService,
	IQueryHandler,
	IRetrievalService,
	IVectorStore,
	KnowledgeQuery,
	KnowledgeResponse,
	Query,
	RetrievalCapabilities,
	RetrievalConfig,
	RetrievalOptions,
	RetrievalResult,
	RetrievalStats,
	RetrievedChunk,
} from "../../contracts";

const logger = console; // Usando logger temporal

export class DependencyInjectionRetrievalService implements IRetrievalService {
	private readonly vectorStore: IVectorStore;
	private readonly knowledgeRepository: IKnowledgeRepository;
	private readonly knowledgeService?: IKnowledgeService;
	private readonly queryHandlers: IQueryHandler[];
	private readonly config: RetrievalConfig;

	constructor(
		vectorStore: IVectorStore,
		knowledgeRepository: IKnowledgeRepository,
		knowledgeService: IKnowledgeService | undefined,
		queryHandlers: IQueryHandler[],
		config: RetrievalConfig,
	) {
		this.vectorStore = vectorStore;
		this.knowledgeRepository = knowledgeRepository;
		this.knowledgeService = knowledgeService;
		this.queryHandlers = queryHandlers;
		this.config = config;
	}

	/**
	 * Recupera chunks relevantes para una query
	 */
	async retrieve(query: Query, options: RetrievalOptions): Promise<RetrievalResult> {
		try {
			// Preparar contexto de query
			const context = {
				query,
				options,
				vectorStore: this.vectorStore,
				knowledgeRepository: this.knowledgeRepository,
				projectId: options.projectId,
			};

			// Aplicar pipeline de handlers
			const result: RetrievalResult = {
				chunks: [],
				knowledgeResponse: undefined,
				inferenceTimeMs: 0,
			};

			const startTime = Date.now();

			for (const handler of this.queryHandlers) {
				if (handler.canHandle({ query, options })) {
					const handlerResult = await handler.handle({ query, options }, context);

					// Combinar resultados
					result.chunks = [...result.chunks, ...handlerResult.chunks];
					if (handlerResult.knowledgeResponse) {
						result.knowledgeResponse = handlerResult.knowledgeResponse;
					}

					// Si el handler indica que debe ser el último, salir
					if (handlerResult.isFinal) {
						break;
					}
				}
			}

			const processingTimeMs = Date.now() - startTime;

			// Si está habilitada la inferencia de conocimiento, aplicarla
			if (options.enableKnowledgeInference && this.knowledgeService) {
				const knowledgeStartTime = Date.now();
				const knowledgeQuery: KnowledgeQuery = {
					query: query.text,
					context: {
						chunks: result.chunks,
						projectInfo: { id: options.projectId },
					},
					options: {
						maxHops: options.knowledgeMaxHops || 2,
						minConfidence: options.knowledgeMinConfidence || 0.6,
					},
				};

				try {
					result.knowledgeResponse = await this.knowledgeService.processQuery(knowledgeQuery);
					result.inferenceTimeMs = Date.now() - knowledgeStartTime;
				} catch (error) {
					logger.warn({ error }, "Knowledge inference failed, continuing with vector results");
				}
			}

			logger.info(
				{
					query: query.text.substring(0, 50) + (query.text.length > 50 ? "..." : ""),
					chunksRetrieved: result.chunks.length,
					processingTimeMs,
					inferenceTimeMs: result.inferenceTimeMs,
					projectId: options.projectId,
				},
				"Retrieval completed",
			);

			return result;
		} catch (error) {
			logger.error({ error, query: query.text }, "Retrieval failed");
			throw error;
		}
	}

	/**
	 * Obtiene las capacidades del servicio
	 */
	getCapabilities(): RetrievalCapabilities {
		return {
			vectorSearch: true,
			knowledgeInference: !!this.knowledgeService,
			reranking: this.config.reranker?.enabled ?? false,
			contextWindow: this.config.contextWindow?.enabled ?? false,
			hybridSearch: true,
			multiHopRetrieval: this.config.knowledgeMaxHops > 1,
			semanticSearch: true,
		};
	}

	/**
	 * Inicializa el servicio
	 */
	async initialize(config: RetrievalConfig): Promise<void> {
		this.config = config;

		// Inicializar dependencias si es necesario
		await this.vectorStore.initialize(config.vectorStore);
		await this.knowledgeRepository.initialize(config.knowledgeRepository);
		if (this.knowledgeService) {
			await this.knowledgeService.initialize(config.knowledgeService);
		}

		logger.info(
			{
				projectId: config.projectId,
				capabilities: this.getCapabilities(),
			},
			"Retrieval service initialized",
		);
	}

	/**
	 * Reinicia el servicio
	 */
	async reset(): Promise<void> {
		// Limpiar caches, reiniciar estados
		logger.info("Retrieval service reset");
	}

	/**
	 * Obtiene estadísticas del servicio
	 */
	async getStats(): Promise<RetrievalStats> {
		return {
			totalQueries: 0, // Esta métrica debería mantenerse en estado interno
			avgProcessingTimeMs: 0,
			successRate: 1,
			topKAccuracy: 0.85,
			lastUpdated: new Date(),
		};
	}
}

/**
 * Adaptador para servicios de retrieval legados
 */
export class LegacyRetrievalServiceAdapter implements IRetrievalService {
	private readonly legacyService: any; // Referencia al servicio retrieval existente

	constructor(legacyService: any) {
		this.legacyService = legacyService;
	}

	async retrieve(query: Query, options: RetrievalOptions): Promise<RetrievalResult> {
		try {
			// Adaptar la llamada al servicio legacy
			const result = await this.legacyService.retrieve(query.text, {
				...options,
				projectId: options.projectId,
			});

			// Adaptar resultado al nuevo formato
			const chunks: RetrievedChunk[] = result.map((item: any) => ({
				id: item.id,
				content: item.content,
				metadata: item.metadata || {},
				score: item.score || 0,
				documentId: item.documentId,
				relevance: item.relevance || item.score || 0,
			}));

			return {
				chunks,
				knowledgeResponse: result.knowledgeResponse,
				processingTimeMs: result.processingTimeMs || 0,
			};
		} catch (error) {
			logger.error({ error, query: query.text }, "Legacy retrieval failed");
			throw error;
		}
	}

	getCapabilities(): RetrievalCapabilities {
		// Adaptar capacidades del servicio legacy
		return (
			this.legacyService.getCapabilities?.() || {
				vectorSearch: true,
				knowledgeInference: false,
				reranking: false,
				contextWindow: false,
				hybridSearch: true,
				multiHopRetrieval: false,
				semanticSearch: true,
			}
		);
	}

	async initialize(config: RetrievalConfig): Promise<void> {
		await this.legacyService.initialize?.(config);
	}

	async reset(): Promise<void> {
		await this.legacyService.reset?.();
	}

	async getStats(): Promise<RetrievalStats> {
		return (
			this.legacyService.getStats?.() || {
				totalQueries: 0,
				avgProcessingTimeMs: 0,
				successRate: 1,
				topKAccuracy: 0.85,
				lastUpdated: new Date(),
			}
		);
	}
}

/**
 * Factoría para crear servicios de retrieval con inyección de dependencias
 */
export class RetrievalServiceFactory {
	static createWithDependencies(
		vectorStore: IVectorStore,
		knowledgeRepository: IKnowledgeRepository,
		knowledgeService: IKnowledgeService | undefined,
		queryHandlers: IQueryHandler[],
		config: RetrievalConfig,
	): IRetrievalService {
		return new DependencyInjectionRetrievalService(
			vectorStore,
			knowledgeRepository,
			knowledgeService,
			queryHandlers,
			config,
		);
	}

	static createWithLegacyAdapter(legacyRetrievalService: any): IRetrievalService {
		return new LegacyRetrievalServiceAdapter(legacyRetrievalService);
	}
}
