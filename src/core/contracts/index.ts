/**
 * Índice de Contratos - Interfaces para arquitectura SOLID
 *
 * Este archivo exporta todos los contratos definidos para mantener
 * una arquitectura desacoplada basada en principios SOLID.
 */

// Contratos de LLM
export type {
	ILLMProvider,
	ILLMService,
	GenerateOptions,
	GenerationResult,
	TokenUsage,
	LLMConfig,
	ProviderCapabilities,
	QueryRequest,
	Response,
	Source,
	ResponseMetadata,
	Context,
	DocumentContext,
	QueryContext,
	ProjectContext,
	SessionContext,
} from "./llm-contracts";

// Contratos de Storage
export type {
	IVectorStore,
	IKnowledgeRepository,
	IChunkRepository,
	Vector,
	SearchOptions,
	SearchResult,
	Embedding,
	StoreConfig,
	StoreStats,
	Knowledge,
	KnowledgeQuery,
	KnowledgeFilters,
	RelationshipQuery,
	Relationship,
	Chunk,
	ChunkMetadata,
	APIContext,
	DiagramContext,
	ChunkQuery,
	ChunkFilters,
	ChunkStats,
	KnowledgeConfig,
} from "./storage-contracts";

// Contratos de Parsing
export type {
	IParser,
	IParserRegistry,
	ParsedDocument,
	DocumentMetadata,
	CodeEntity,
	CodeDependency,
	BusinessPattern,
	CodeComplexityMetrics,
	ParserCapabilities,
	ErrorHandlingCapabilities,
	ICodeParser,
	ITextParser,
	IDataParser,
} from "./parsing-contracts";

// Contratos de Retrieval
export type {
	IRetrievalService,
	IQueryHandler,
	IKnowledgeService,
	Query,
	QueryRequest as RetrievalQueryRequest,
	QueryResponse,
	QueryContext as RetrievalQueryContext,
	Source as RetrievalSource,
	ResponseMetadata as RetrievalResponseMetadata,
	RetrievalOptions,
	RetrievalResult,
	RetrievedChunk,
	InferredConnection,
	RetrievalCapabilities,
	RetrievalConfig,
	VectorStoreConfig,
	RerankerConfig,
	ContextWindowConfig,
	RetrievalStats,
	KnowledgeQuery as KnowledgeQueryType,
	KnowledgeQueryOptions,
	KnowledgeResponse,
	KnowledgeSource,
	KnowledgeInference,
	ReasoningStep,
	KnowledgeCapabilities,
	KnowledgeConfig as KnowledgeServiceConfig,
	KnowledgeStats,
	QueryFilters,
	QueryAnalysis,
	ReasoningTrace,
	UserContext,
	UserPreferences,
	QueryHistory,
	ProjectContext as RetrievalProjectContext,
	ProjectPreferences,
} from "./retrieval-contracts";

// Contratos de Handler
export type {
	IQueryHandler as IHandler,
	HandlerCapabilities,
	HandlerOperationType,
	ResourceRequirements,
} from "./handler-contracts";

export {
	AbstractQueryHandler,
	QueryPipelineBuilder,
} from "./handler-contracts";

// Exportar tokens de servicio
export {
	SERVICE_TOKENS,
	type ServiceTokens,
} from "../container/di-container";
