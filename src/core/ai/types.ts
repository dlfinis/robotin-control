/**
 * Unified AI Types
 *
 * Type definitions for the unified AI configuration system.
 * Supports multiple providers with generic configuration.
 *
 * @module Alfrederix/AI
 */

/**
 * Model capabilities that can be detected and used
 */
export type ModelCapability =
	| "chat"
	| "vision"
	| "function-calling"
	| "json-mode"
	| "streaming"
	| "reasoning"
	| "embeddings"
	| "tools";

/**
 * Supported AI providers
 */
export type AIProviderType =
	| "openai"
	| "deepseek"
	| "kimi"
	| "mistral"
	| "groq"
	| "cohere"
	| "anthropic"
	| "lmstudio"
	| "custom";

/**
 * Configuration for a specific AI model
 */
export interface AIModelConfig {
	/** Unique model identifier */
	id: string;
	/** Human-readable name */
	name: string;
	/** Provider this model belongs to */
	provider: AIProviderType;
	/** Maximum context window in tokens */
	contextWindow: number;
	/** Supported capabilities */
	capabilities: ModelCapability[];
	/** Cost per 1K input tokens in USD */
	costPer1KInput: number;
	/** Cost per 1K output tokens in USD */
	costPer1KOutput: number;
	/** Whether this is the default model for the provider */
	isDefault?: boolean;
}

/**
 * Configuration for an AI provider
 */
export interface AIProviderConfig {
	/** Provider type identifier */
	provider: AIProviderType;
	/** Display name for the provider */
	name: string;
	/** API key for authentication */
	apiKey: string;
	/** Base URL for API calls (optional, uses default if not set) */
	baseUrl?: string;
	/** Default model to use */
	defaultModel: string;
	/** Available models for this provider */
	models?: AIModelConfig[];
	/** Priority in fallback chain (lower = higher priority) */
	priority?: number;
	/** Whether this provider is enabled */
	enabled?: boolean;
}

/**
 * Message format for chat completions
 */
export interface AIMessage {
	role: "system" | "user" | "assistant" | "tool";
	content: string;
	/** For vision models - image URLs or base64 */
	images?: string[];
	/** For function calling */
	toolCalls?: AIToolCall[];
	toolCallId?: string;
}

/**
 * Tool call from model
 */
export interface AIToolCall {
	id: string;
	type: "function";
	function: {
		name: string;
		arguments: string;
	};
}

/**
 * Tool definition for function calling
 */
export interface AITool {
	type: "function";
	function: {
		name: string;
		description: string;
		parameters: {
			type: "object";
			properties: Record<string, unknown>;
			required?: string[];
		};
	};
}

/**
 * Options for chat completion requests
 */
export interface AIChatOptions {
	/** Model to use (defaults to provider's default) */
	model?: string;
	/** Temperature for sampling */
	temperature?: number;
	/** Maximum tokens to generate */
	maxTokens?: number;
	/** Whether to stream the response */
	stream?: boolean;
	/** Response format (e.g., "json_object") */
	responseFormat?: "text" | "json_object";
	/** Tools for function calling */
	tools?: AITool[];
	/** Force specific tool */
	toolChoice?: "auto" | "none" | { type: "function"; function: { name: string } };
	/** Provider preference (falls back if unavailable) */
	provider?: AIProviderType;
	/** Whether to use reasoning/thinking model if available */
	useReasoning?: boolean;
}

/**
 * Response from chat completion
 */
export interface AIChatResponse {
	content: string;
	model: string;
	provider: AIProviderType;
	usage?: {
		promptTokens: number;
		completionTokens: number;
		totalTokens: number;
	};
	toolCalls?: AIToolCall[];
	reasoning?: string;
	finishReason: "stop" | "length" | "tool_calls" | "content_filter";
}

/**
 * Streaming chunk for SSE
 */
export interface AIStreamChunk {
	/** Chunk type */
	type: "content" | "reasoning" | "tool_call" | "error" | "done";
	/** Content delta (for content type) */
	delta?: string;
	/** Complete content so far */
	content?: string;
	/** Tool call being built */
	toolCall?: Partial<AIToolCall>;
	/** Usage info (only in final chunk) */
	usage?: AIChatResponse["usage"];
	/** Finish reason (only in final chunk) */
	finishReason?: AIChatResponse["finishReason"];
	/** Error message (for error type) */
	error?: string;
}

/**
 * Embedding request options
 */
export interface AIEmbeddingOptions {
	model?: string;
	dimensions?: number;
}

/**
 * Cost estimate for a request
 */
export interface AICostEstimate {
	provider: AIProviderType;
	model: string;
	estimatedInputCost: number;
	estimatedOutputCost: number;
	totalEstimatedCost: number;
}

/**
 * Provider availability status
 */
export interface AIProviderStatus {
	provider: AIProviderType;
	available: boolean;
	latency?: number;
	error?: string;
	models: string[];
}

/**
 * Unified AI Client interface
 * All provider implementations must conform to this
 */
export interface IUnifiedAIClient {
	/** Provider configuration */
	readonly config: AIProviderConfig;

	/** Check if provider is available */
	isAvailable(): Promise<boolean>;

	/** Get provider status */
	getStatus(): Promise<AIProviderStatus>;

	/** Check if model supports capability */
	supports(model: string, capability: ModelCapability): boolean;

	/** Chat completion */
	chat(messages: AIMessage[], options?: AIChatOptions): Promise<AIChatResponse>;

	/** Streaming chat completion */
	stream(messages: AIMessage[], options?: AIChatOptions): AsyncIterable<AIStreamChunk>;

	/** Generate embeddings */
	embed(texts: string[], options?: AIEmbeddingOptions): Promise<number[][]>;

	/** Estimate cost for request */
	estimateCost(messages: AIMessage[], options?: AIChatOptions): AICostEstimate;

	/** List available models */
	listModels(): AIModelConfig[];
}

/**
 * Task types for automatic model selection
 */
export type AITaskType =
	| "simple-chat"
	| "complex-reasoning"
	| "code-generation"
	| "analysis"
	| "creative-writing"
	| "summarization"
	| "classification"
	| "extraction"
	| "vision"
	| "embedding";

/**
 * Model selection strategy
 */
export interface ModelSelectionConfig {
	/** Preferred provider */
	provider?: AIProviderType;
	/** Preferred model */
	model?: string;
	/** Task type for automatic selection */
	task?: AITaskType;
	/** Required capabilities */
	requiredCapabilities?: ModelCapability[];
	/** Maximum cost per request in USD */
	maxCost?: number;
	/** Whether to prioritize speed over quality */
	prioritizeSpeed?: boolean;
	/** Whether to use reasoning model if available */
	useReasoning?: boolean;
}
