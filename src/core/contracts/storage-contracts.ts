/**
 * Contratos para el sistema de almacenamiento
 * Basado en principios SOLID - ISP (Interface Segregation Principle)
 */

export interface IVectorStore {
	/**
	 * Busca embeddings similares al vector dado
	 */
	search(query: Vector, options: SearchOptions): Promise<SearchResult[]>;

	/**
	 * Almacena un embedding
	 */
	store(embedding: Embedding): Promise<string>;

	/**
	 * Almacena múltiples embeddings
	 */
	batchStore(embeddings: Embedding[]): Promise<string[]>;

	/**
	 * Elimina un embedding por ID
	 */
	delete(id: string): Promise<void>;

	/**
	 * Elimina múltiples embeddings
	 */
	batchDelete(ids: string[]): Promise<void>;

	/**
	 * Inicializa el store con configuración
	 */
	initialize(config: StoreConfig): Promise<void>;

	/**
	 * Cierra el store
	 */
	close(): Promise<void>;

	/**
	 * Obtiene estadísticas del store
	 */
	getStats(): Promise<StoreStats>;
}

export interface IKnowledgeRepository {
	/**
	 * Almacena conocimiento
	 */
	storeKnowledge(knowledge: Knowledge): Promise<void>;

	/**
	 * Obtiene conocimiento basado en query
	 */
	getKnowledge(query: KnowledgeQuery): Promise<Knowledge[]>;

	/**
	 * Actualiza conocimiento existente
	 */
	updateKnowledge(id: string, knowledge: Knowledge): Promise<void>;

	/**
	 * Elimina conocimiento por ID
	 */
	deleteKnowledge(id: string): Promise<void>;

	/**
	 * Busca relaciones entre conocimientos
	 */
	findRelationships(query: RelationshipQuery): Promise<Relationship[]>;

	/**
	 * Inicializa el repositorio
	 */
	initialize(config: KnowledgeConfig): Promise<void>;
}

export interface IChunkRepository {
	/**
	 * Almacena un chunk
	 */
	storeChunk(chunk: Chunk): Promise<void>;

	/**
	 * Obtiene chunks basados en query
	 */
	getChunks(query: ChunkQuery): Promise<Chunk[]>;

	/**
	 * Elimina chunks de un documento
	 */
	deleteChunks(documentId: string): Promise<void>;

	/**
	 * Obtiene estadísticas de chunks
	 */
	getChunkStats(): Promise<ChunkStats>;
}

// Tipos auxiliares
export type Vector = number[];

export interface SearchOptions {
	limit?: number;
	threshold?: number;
	filters?: Record<string, unknown>;
	includeMetadata?: boolean;
	includeVectors?: boolean;
}

export interface SearchResult {
	id: string;
	score: number;
	content: string;
	metadata: Record<string, unknown>;
	vector?: Vector;
}

export interface Embedding {
	id: string;
	vector: Vector;
	content: string;
	metadata: Record<string, unknown>;
	projectId?: string;
	documentId?: string;
}

export interface StoreConfig {
	path: string;
	dimension: number;
	metric?: "cosine" | "euclidean" | "dot";
	maxConnections?: number;
	efConstruction?: number;
}

export interface StoreStats {
	totalRecords: number;
	dimension: number;
	memoryUsage?: number;
	lastUpdated: Date;
}

export interface Knowledge {
	id: string;
	projectId: string;
	type: "entity" | "relationship" | "inference" | "fact";
	content: string;
	metadata: Record<string, unknown>;
	confidence: number;
	sources: string[];
	createdAt: Date;
	updatedAt: Date;
}

export interface KnowledgeQuery {
	projectId: string;
	query: string;
	filters?: KnowledgeFilters;
	limit?: number;
	includeRelationships?: boolean;
}

export interface KnowledgeFilters {
	types?: ("entity" | "relationship" | "inference" | "fact")[];
	minConfidence?: number;
	sources?: string[];
	dateRange?: { from?: Date; to?: Date };
}

export interface RelationshipQuery {
	projectId: string;
	sourceEntity?: string;
	targetEntity?: string;
	relationshipType?: string;
	limit?: number;
}

export interface Relationship {
	id: string;
	sourceEntity: string;
	targetEntity: string;
	relationshipType: string;
	confidence: number;
	metadata: Record<string, unknown>;
	createdAt: Date;
}

export interface Chunk {
	id: string;
	documentId: string;
	projectId: string;
	content: string;
	metadata: ChunkMetadata;
	embeddingId?: string;
	positionStart: number;
	positionEnd: number;
	createdAt: Date;
}

export interface ChunkMetadata {
	section?: string;
	type: "paragraph" | "code" | "list" | "header";
	weight: number;
	apiContext?: APIContext;
	diagramContext?: DiagramContext;
	language?: string; // Para chunks de código
	lineStart?: number; // Para chunks de código
	lineEnd?: number; // Para chunks de código
}

export interface APIContext {
	endpoint?: string;
	method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
	schema?: string;
	operationId?: string;
}

export interface DiagramContext {
	component?: string;
	relation?: string;
	actors?: string[];
	diagramType?: string;
}

export interface ChunkQuery {
	documentId?: string;
	projectId: string;
	filters?: ChunkFilters;
	limit?: number;
}

export interface ChunkFilters {
	types?: ("paragraph" | "code" | "list" | "header")[];
	minWeight?: number;
	section?: string;
	language?: string;
}

export interface ChunkStats {
	totalChunks: number;
	byType: Record<string, number>;
	avgLength: number;
	lastUpdated: Date;
}

export interface KnowledgeConfig {
	projectId: string;
	maxDepth?: number;
	minConfidence?: number;
	autoUpdate?: boolean;
}
