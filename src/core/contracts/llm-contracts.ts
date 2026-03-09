/**
 * Contratos para el sistema de LLM (Language Model)
 * Basado en principios SOLID - ISP (Interface Segregation Principle)
 */

export interface ILLMProvider {
	/**
	 * Genera una respuesta basada en un prompt
	 */
	generate(prompt: string, options?: GenerateOptions): Promise<GenerationResult>;

	/**
	 * Verifica si el proveedor soporta un modelo específico
	 */
	supports(model: string): boolean;

	/**
	 * Valida la configuración del proveedor
	 */
	validateConfig(config: LLMConfig): boolean;

	/**
	 * Obtiene el nombre del proveedor
	 */
	getName(): string;

	/**
	 * Obtiene las capacidades del proveedor
	 */
	getCapabilities?(): ProviderCapabilities;
}

export interface ILLMService {
	/**
	 * Genera una respuesta para una query dada
	 */
	generateResponse(query: QueryRequest, context: Context): Promise<Response>;

	/**
	 * Obtiene las capacidades del servicio
	 */
	getCapabilities(): ProviderCapabilities;

	/**
	 * Obtiene el proveedor actual
	 */
	getProvider(): ILLMProvider;
}

// Tipos auxiliares
export interface GenerateOptions {
	temperature?: number;
	maxTokens?: number;
	topP?: number;
	frequencyPenalty?: number;
	presencePenalty?: number;
	stop?: string[];
	seed?: number;
}

export interface GenerationResult {
	content: string;
	usage?: TokenUsage;
	model: string;
	timestamp: Date;
	finishReason?: string;
}

export interface TokenUsage {
	promptTokens: number;
	completionTokens: number;
	totalTokens: number;
}

export interface LLMConfig {
	provider: string;
	model: string;
	apiKey: string;
	baseURL?: string;
	temperature?: number;
	maxTokens?: number;
}

export interface ProviderCapabilities {
	streaming: boolean;
	functionCalling: boolean;
	jsonMode: boolean;
	maxContextLength: number;
	supportsVision?: boolean;
	supportsAudio?: boolean;
}

export interface QueryRequest {
	query: string;
	context?: Context;
	options?: GenerateOptions;
}

export interface Response {
	content: string;
	sources: Source[];
	metadata: ResponseMetadata;
}

export interface Source {
	id: string;
	type: string;
	relevance: number;
	content: string;
}

export interface ResponseMetadata {
	provider: string;
	model: string;
	usage?: TokenUsage;
	timestamp: Date;
}

export interface Context {
	documents?: DocumentContext[];
	previousQueries?: QueryContext[];
	projectInfo?: ProjectContext;
	sessionInfo?: SessionContext;
}

export interface DocumentContext {
	id: string;
	content: string;
	metadata: Record<string, unknown>;
	relevanceScore: number;
}

export interface QueryContext {
	query: string;
	response: string;
	timestamp: Date;
}

export interface ProjectContext {
	id: string;
	name: string;
	settings: Record<string, unknown>;
}

export interface SessionContext {
	id: string;
	timestamp: Date;
	metadata: Record<string, unknown>;
}
