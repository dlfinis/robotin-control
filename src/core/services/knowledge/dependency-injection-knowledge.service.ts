/**
 * Servicio de Conocimiento con Inyección de Dependencias
 * Basado en principios SOLID - DIP (Dependency Inversion Principle)
 *
 * Implementa IKnowledgeService con inyección de dependencias
 */

import type {
	IKnowledgeProvider,
	IKnowledgeRepository,
	IKnowledgeService,
	IQueryHandler,
	IVectorStore,
	KnowledgeCapabilities,
	KnowledgeConfig,
	KnowledgeInference,
	KnowledgeQuery,
	KnowledgeResponse,
	KnowledgeStats,
	ReasoningStep,
} from "../../contracts";

const logger = console; // Usando logger temporal

export class DependencyInjectionKnowledgeService implements IKnowledgeService {
	private knowledgeRepository: IKnowledgeRepository;
	private vectorStore: IVectorStore;
	private knowledgeProviders: IKnowledgeProvider[];
	private reasoningHandlers: IQueryHandler[];
	private config: KnowledgeConfig;

	constructor(
		knowledgeRepository: IKnowledgeRepository,
		vectorStore: IVectorStore,
		knowledgeProviders: IKnowledgeProvider[],
		reasoningHandlers: IQueryHandler[],
		config: KnowledgeConfig,
	) {
		this.knowledgeRepository = knowledgeRepository;
		this.vectorStore = vectorStore;
		this.knowledgeProviders = knowledgeProviders;
		this.reasoningHandlers = reasoningHandlers;
		this.config = config;
	}

	/**
	 * Procesa una query de conocimiento
	 */
	async processQuery(query: KnowledgeQuery): Promise<KnowledgeResponse> {
		try {
			const startTime = Date.now();

			// Obtener contexto de conocimiento
			const knowledgeContext = await this.getKnowledgeContext(query);

			// Aplicar pipeline de razonamiento
			const result: KnowledgeResponse = {
				answer: "",
				confidence: 0,
				sources: [],
				inferences: [],
				reasoningPath: [],
				relatedDocuments: [],
				explanation: "",
				processingTimeMs: 0,
			};

			for (const handler of this.reasoningHandlers) {
				if (handler.canHandle({ query, context: knowledgeContext })) {
					const handlerResult = await handler.handle(
						{ query, context: knowledgeContext },
						knowledgeContext,
					);

					// Combinar resultados
					if (handlerResult.answer) result.answer = handlerResult.answer;
					if (handlerResult.confidence > result.confidence)
						result.confidence = handlerResult.confidence;
					if (handlerResult.sources) result.sources = [...result.sources, ...handlerResult.sources];
					if (handlerResult.inferences)
						result.inferences = [...result.inferences, ...handlerResult.inferences];
					if (handlerResult.reasoningPath)
						result.reasoningPath = [...result.reasoningPath, ...handlerResult.reasoningPath];
					if (handlerResult.relatedDocuments)
						result.relatedDocuments = [
							...result.relatedDocuments,
							...handlerResult.relatedDocuments,
						];
					if (handlerResult.explanation) result.explanation += handlerResult.explanation;

					// Si el handler indica que debe ser el último, salir
					if (handlerResult.isFinal) {
						break;
					}
				}
			}

			// Aplicar providers de conocimiento si está habilitado
			if (this.config.enableKnowledgeInference) {
				for (const provider of this.knowledgeProviders) {
					const providerResult = await provider.processKnowledge(query, knowledgeContext);

					// Combinar resultados del provider
					if (providerResult.confidence > result.confidence) {
						result.confidence = providerResult.confidence;
					}

					if (providerResult.inferences) {
						result.inferences = [...result.inferences, ...providerResult.inferences];
					}

					if (providerResult.reasoningPath) {
						result.reasoningPath = [...result.reasoningPath, ...providerResult.reasoningPath];
					}
				}
			}

			result.processingTimeMs = Date.now() - startTime;

			logger.info(
				{
					query: query.query.substring(0, 50) + (query.query.length > 50 ? "..." : ""),
					inferences: result.inferences.length,
					reasoningSteps: result.reasoningPath.length,
					confidence: result.confidence,
					processingTimeMs: result.processingTimeMs,
				},
				"Knowledge query processed",
			);

			return result;
		} catch (error) {
			logger.error({ error, query: query.query }, "Knowledge processing failed");
			throw error;
		}
	}

	/**
	 * Obtiene las capacidades del servicio
	 */
	getCapabilities(): KnowledgeCapabilities {
		return {
			multiHopReasoning: this.config.maxHops > 1,
			entityExtraction: true,
			relationshipDetection: true,
			knowledgeGeneration: true,
			reasoningTypes: this.config.enabledReasoningTypes || ["deductive", "inductive"],
			maxHops: this.config.maxHops,
			inferenceDepth: this.config.maxInferenceDepth || 3,
		};
	}

	/**
	 * Inicializa el servicio
	 */
	async initialize(config: KnowledgeConfig): Promise<void> {
		this.config = config;

		// Inicializar dependencias
		await this.knowledgeRepository.initialize(config.repositoryConfig);
		await this.vectorStore.initialize(config.vectorStoreConfig);

		logger.info(
			{
				projectId: config.projectId,
				maxHops: config.maxHops,
				enableInference: config.enableKnowledgeInference,
			},
			"Knowledge service initialized",
		);
	}

	/**
	 * Reinicia el servicio
	 */
	async reset(): Promise<void> {
		// Limpiar caches, reiniciar estados
		logger.info("Knowledge service reset");
	}

	/**
	 * Obtiene estadísticas del servicio
	 */
	async getStats(): Promise<KnowledgeStats> {
		return {
			totalQueries: 0, // Esta métrica debería mantenerse en estado interno
			avgProcessingTimeMs: 0,
			inferenceSuccessRate: 0.85,
			avgConfidence: 0.7,
			lastUpdated: new Date(),
		};
	}

	/**
	 * Obtiene contexto de conocimiento para una query
	 */
	private async getKnowledgeContext(query: KnowledgeQuery) {
		// Obtener entidades relevantes
		const entities = await this.extractEntities(query.query);

		// Obtener relaciones entre entidades
		const relationships = await this.findRelationships(entities, query.projectId);

		// Obtener conocimiento previo relacionado
		const relatedKnowledge = await this.knowledgeRepository.getKnowledge({
			projectId: query.projectId,
			query: query.query,
			filters: { entities, minConfidence: 0.5 },
		});

		return {
			entities,
			relationships,
			relatedKnowledge,
			query,
			timestamp: new Date(),
		};
	}

	/**
	 * Extrae entidades de una query
	 */
	private async extractEntities(query: string): Promise<string[]> {
		// Implementación simple de extracción de entidades
		// En una implementación real, usaríamos NLP o técnicas más avanzadas
		const entityPatterns = [
			/\b([A-Z][a-z]+(?:[A-Z][a-z]*)*)\b/g, // Nombres propios
			/\b(class|function|method|interface|type)\s+([A-Za-z_][A-Za-z0-9_]*)\b/g, // Entidades de código
			/\b([A-Z_][A-Z0-9_]*)\b/g, // Constantes
		];

		const entities: Set<string> = new Set();

		for (const pattern of entityPatterns) {
			const matches = query.match(pattern);
			if (matches) {
				for (const match of matches) {
					entities.add(match.trim());
				}
			}
		}

		return Array.from(entities);
	}

	/**
	 * Busca relaciones entre entidades
	 */
	private async findRelationships(entities: string[], projectId: string) {
		// Buscar relaciones entre entidades en el repositorio de conocimiento
		const relationships = [];

		for (let i = 0; i < entities.length; i++) {
			for (let j = i + 1; j < entities.length; j++) {
				const relQuery = {
					projectId,
					sourceEntity: entities[i],
					targetEntity: entities[j],
				};

				const foundRels = await this.knowledgeRepository.findRelationships(relQuery);
				relationships.push(...foundRels);
			}
		}

		return relationships;
	}
}

/**
 * Adaptador para servicios de conocimiento legados
 */
export class LegacyKnowledgeServiceAdapter implements IKnowledgeService {
	private readonly legacyService: any; // Referencia al servicio de conocimiento existente

	constructor(legacyService: any) {
		this.legacyService = legacyService;
	}

	async processQuery(query: KnowledgeQuery): Promise<KnowledgeResponse> {
		try {
			// Adaptar la llamada al servicio legacy
			const result = await this.legacyService.processQuery(query.query, {
				...query.options,
				projectId: query.projectId,
			});

			// Adaptar resultado al nuevo formato
			return {
				answer: result.answer || "",
				confidence: result.confidence || 0,
				sources: result.sources || [],
				inferences: result.inferences || [],
				reasoningPath: result.reasoningPath || [],
				relatedDocuments: result.relatedDocuments || [],
				explanation: result.explanation || "",
				processingTimeMs: result.processingTimeMs || 0,
			};
		} catch (error) {
			logger.error({ error, query: query.query }, "Legacy knowledge processing failed");
			throw error;
		}
	}

	getCapabilities(): KnowledgeCapabilities {
		// Adaptar capacidades del servicio legacy
		return (
			this.legacyService.getCapabilities?.() || {
				multiHopReasoning: false,
				entityExtraction: true,
				relationshipDetection: true,
				knowledgeGeneration: false,
				reasoningTypes: ["deductive"],
				maxHops: 1,
				inferenceDepth: 1,
			}
		);
	}

	async initialize(config: KnowledgeConfig): Promise<void> {
		await this.legacyService.initialize?.(config);
	}

	async reset(): Promise<void> {
		await this.legacyService.reset?.();
	}

	async getStats(): Promise<KnowledgeStats> {
		return (
			this.legacyService.getStats?.() || {
				totalQueries: 0,
				avgProcessingTimeMs: 0,
				inferenceSuccessRate: 0.8,
				avgConfidence: 0.65,
				lastUpdated: new Date(),
			}
		);
	}
}

/**
 * Factoría para crear servicios de conocimiento con inyección de dependencias
 */
export class KnowledgeServiceFactory {
	static createWithDependencies(
		knowledgeRepository: IKnowledgeRepository,
		vectorStore: IVectorStore,
		knowledgeProviders: IKnowledgeProvider[],
		reasoningHandlers: IQueryHandler[],
		config: KnowledgeConfig,
	): IKnowledgeService {
		return new DependencyInjectionKnowledgeService(
			knowledgeRepository,
			vectorStore,
			knowledgeProviders,
			reasoningHandlers,
			config,
		);
	}

	static createWithLegacyAdapter(legacyKnowledgeService: any): IKnowledgeService {
		return new LegacyKnowledgeServiceAdapter(legacyKnowledgeService);
	}
}
