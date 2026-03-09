/**
 * Contratos para el sistema de retrieval
 * Basado en principios SOLID - ISP (Interface Segregation Principle)
 */

export interface IRetrievalService {
	/**
	 * Recupera chunks relevantes para una query
	 */
	retrieve(query: Query, options: RetrievalOptions): Promise<RetrievalResult>;

	/**
	 * Obtiene las capacidades del servicio
	 */
	getCapabilities(): RetrievalCapabilities;

	/**
	 * Inicializa el servicio con configuración
	 */
	initialize(config: RetrievalConfig): Promise<void>;

	/**
	 * Reinicia el servicio
	 */
	reset(): Promise<void>;

	/**
	 * Obtiene estadísticas del servicio
	 */
	getStats(): Promise<RetrievalStats>;
}

export interface IQueryHandler {
	/**
	 * Maneja una solicitud de query
	 */
	handle(request: QueryRequest, context: QueryContext): Promise<QueryResponse>;

	/**
	 * Verifica si puede manejar la solicitud
	 */
	canHandle(request: QueryRequest): boolean;

	/**
	 * Establece el siguiente handler en la cadena
	 */
	setNext(handler: IQueryHandler): IQueryHandler;

	/**
	 * Obtiene la prioridad del handler (menor número = mayor prioridad)
	 */
	getPriority(): number;
}

export interface IKnowledgeService {
	/**
	 * Procesa una query de conocimiento
	 */
	processQuery(query: KnowledgeQuery): Promise<KnowledgeResponse>;

	/**
	 * Obtiene las capacidades del servicio
	 */
	getCapabilities(): KnowledgeCapabilities;

	/**
	 * Inicializa el servicio
	 */
	initialize(config: KnowledgeConfig): Promise<void>;

	/**
	 * Obtiene estadísticas del servicio
	 */
	getStats(): Promise<KnowledgeStats>;

	/**
	 * Reinicia el servicio
	 */
	reset(): Promise<void>;
}

// Tipos auxiliares
export interface Query {
	text: string;
	projectId: string;
	userId?: string;
	sessionId?: string;
	context?: QueryContext;
	filters?: QueryFilters;
}

export interface QueryRequest {
	query: Query;
	retrievalOptions?: RetrievalOptions;
	skipAnalysis?: boolean;
	skipRetrieval?: boolean;
	skipKnowledge?: boolean;
	options?: Record<string, unknown>;
}

export interface QueryResponse {
	content: string;
	sources: Source[];
	metadata: ResponseMetadata;
	knowledge?: KnowledgeResponse;
	reasoning?: ReasoningTrace;
}

export interface QueryContext {
	previousQueries?: Query[];
	documentContext?: DocumentContext[];
	userContext?: UserContext;
	projectContext?: ProjectContext;
	analysis?: QueryAnalysis;
	retrievalResults?: RetrievalResult;
	knowledgeResults?: KnowledgeResponse;
	startTime?: Date;
	endTime?: Date;
}

export interface Source {
	chunkId: string;
	documentId: string;
	relevance: number;
	content: string;
	metadata: Record<string, unknown>;
}

export interface ResponseMetadata {
	provider: string;
	model: string;
	usage?: TokenUsage;
	timestamp: Date;
	processingTimeMs: number;
}

export interface RetrievalOptions {
	projectId: string;
	limit?: number;
	threshold?: number;
	includeContextWindow?: boolean;
	contextWindowSize?: number;
	enableReranking?: boolean;
	enableKnowledgeInference?: boolean;
	knowledgeMaxHops?: number;
	knowledgeMinConfidence?: number;
	deduplicate?: boolean;
	filters?: QueryFilters;
}

export interface RetrievalResult {
	chunks: RetrievedChunk[];
	knowledgeResponse?: KnowledgeResponse;
	inferenceTimeMs?: number;
	retrievalTimeMs: number;
}

export interface RetrievedChunk extends Source {
	rank: number;
	score: number;
	duplicateOf?: string;
	isContextChunk?: boolean;
	primaryChunkId?: string;
	contextDistance?: number;
	inferredConnections?: InferredConnection[];
}

export interface InferredConnection {
	entity: string;
	relation: string;
	target: string;
	confidence: number;
}

export interface RetrievalCapabilities {
	vectorSearch: boolean;
	knowledgeInference: boolean;
	reranking: boolean;
	contextWindow: boolean;
	crossModalSearch?: boolean;
	hybridSearch: boolean;
	multiHopRetrieval: boolean;
	semanticSearch: boolean;
}

export interface RetrievalConfig {
	projectId: string;
	vectorStore: VectorStoreConfig;
	knowledgeService?: KnowledgeConfig;
	reranker?: RerankerConfig;
	contextWindow?: ContextWindowConfig;
	enableKnowledgeInference: boolean;
	knowledgeMaxHops: number;
	knowledgeMinConfidence: number;
}

export interface VectorStoreConfig {
	dimension: number;
	metric: "cosine" | "euclidean" | "dot";
	maxConnections?: number;
	efConstruction?: number;
}

export interface RerankerConfig {
	enabled: boolean;
	model?: string;
	batchSize?: number;
	maxCandidates?: number;
}

export interface ContextWindowConfig {
	enabled: boolean;
	size: number;
	overlap: number;
	weight: number;
}

export interface RetrievalStats {
	totalQueries: number;
	avgProcessingTimeMs: number;
	successRate: number;
	topKAccuracy: number;
	lastUpdated: Date;
}

export interface KnowledgeQuery {
	query: string;
	context?: string;
	options?: KnowledgeQueryOptions;
}

export interface KnowledgeQueryOptions {
	enableInference?: boolean;
	enableSynthesis?: boolean;
	enableReasoning?: boolean;
	maxHops?: number;
	minConfidence?: number;
	includeExplanations?: boolean;
	projectId?: string;
}

export interface KnowledgeResponse {
	answer: string;
	confidence: number;
	sources: KnowledgeSource[];
	inferences?: KnowledgeInference[];
	reasoningPath?: ReasoningStep[];
	relatedDocuments?: string[];
	explanation?: string;
	processingTimeMs: number;
}

export interface KnowledgeSource {
	docId: string;
	chunkId: string;
	relevance: number;
	excerpt: string;
}

export interface KnowledgeInference {
	statement: string;
	confidence: number;
	evidence: string[];
	reasoningType: "deductive" | "inductive" | "abductive" | "analogical";
	relatedEntities: string[];
}

export interface ReasoningStep {
	step: number;
	operation: string;
	result: string;
	confidence: number;
	sources: string[];
}

export interface KnowledgeCapabilities {
	multiHopReasoning: boolean;
	entityExtraction: boolean;
	relationshipDetection: boolean;
	knowledgeGeneration: boolean;
	reasoningTypes: ("deductive" | "inductive" | "abductive" | "analogical")[];
	maxHops: number;
	inferenceDepth: number;
}

export interface KnowledgeConfig {
	projectId: string;
	maxHops: number;
	minConfidence: number;
	enableSynthesis: boolean;
	enableGeneration: boolean;
	cacheEnabled: boolean;
	cacheTTL: number;
}

export interface KnowledgeStats {
	totalQueries: number;
	avgProcessingTimeMs: number;
	inferenceSuccessRate: number;
	avgConfidence: number;
	lastUpdated: Date;
}

export interface QueryFilters {
	documentTypes?: string[];
	dateRange?: { from?: Date; to?: Date };
	confidence?: number;
	excludeSources?: string[];
	includeSources?: string[];
	metadataFilters?: Record<string, unknown>;
}

export interface QueryAnalysis {
	intent: "informational" | "navigational" | "transactional" | "comparative" | "analytical";
	entities: string[];
	complexity: "low" | "medium" | "high";
	requiresReasoning: boolean;
	requiresContext: boolean;
	queryType: "factual" | "exploratory" | "diagnostic" | "comparative";
	estimatedSteps: number;
}

export interface ReasoningTrace {
	steps: ReasoningStep[];
	confidence: number;
	sources: string[];
	timeTakenMs: number;
}

export interface DocumentContext {
	id: string;
	content: string;
	metadata: Record<string, unknown>;
	relevance: number;
}

export interface UserContext {
	id: string;
	preferences: UserPreferences;
	history: QueryHistory;
}

export interface UserPreferences {
	responseStyle: "concise" | "detailed" | "technical" | "layman";
	preferredSources: string[];
	excludedSources: string[];
}

export interface QueryHistory {
	recentQueries: string[];
	preferredTopics: string[];
	commonQuestions: string[];
}

export interface ProjectContext {
	id: string;
	name: string;
	domain: string;
	preferences: ProjectPreferences;
}

export interface ProjectPreferences {
	defaultModel: string;
	confidenceThreshold: number;
	responseFormat: "markdown" | "json" | "plain";
}
