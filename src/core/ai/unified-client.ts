/**
 * Unified AI Client
 *
 * A generic AI client that works with any provider using a unified interface.
 * Supports dynamic model selection, streaming, and capability detection.
 *
 * @module Alfrederix/AI
 */

import { getLogger } from "@/utils/logger";
import { getAIModelRegistry } from "./model-registry";
import type {
	AIChatOptions,
	AIChatResponse,
	AICostEstimate,
	AIEmbeddingOptions,
	AIMessage,
	AIModelConfig,
	AIProviderConfig,
	AIProviderStatus,
	AIProviderType,
	AIStreamChunk,
	IUnifiedAIClient,
	ModelCapability,
} from "./types";

const logger = getLogger().child({ module: "UnifiedAIClient" });

/**
 * Provider-specific API endpoints
 */
const PROVIDER_ENDPOINTS: Record<AIProviderType, string> = {
	openai: "https://api.openai.com/v1",
	deepseek: "https://api.deepseek.com/v1",
	kimi: "https://api.moonshot.cn/v1",
	mistral: "https://api.mistral.ai/v1",
	groq: "https://api.groq.com/openai/v1",
	anthropic: "https://api.anthropic.com/v1",
	cohere: "https://api.cohere.ai/v1",
	lmstudio: "http://localhost:1234/v1",
	custom: "",
};

/**
 * Unified AI Client implementation
 */
export class UnifiedAIClient implements IUnifiedAIClient {
	readonly config: AIProviderConfig;
	private registry = getAIModelRegistry();
	private baseUrl: string;

	constructor(config: AIProviderConfig) {
		this.config = {
			priority: 100,
			enabled: true,
			...config,
		};
		this.baseUrl = config.baseUrl || PROVIDER_ENDPOINTS[config.provider];
	}

	/**
	 * Check if the provider is available
	 */
	async isAvailable(): Promise<boolean> {
		try {
			const status = await this.getStatus();
			return status.available;
		} catch {
			return false;
		}
	}

	/**
	 * Get detailed provider status
	 */
	async getStatus(): Promise<AIProviderStatus> {
		const startTime = Date.now();

		try {
			// Try to list models (standard OpenAI-compatible endpoint)
			const response = await fetch(`${this.baseUrl}/models`, {
				headers: this.getHeaders(),
			});

			const latency = Date.now() - startTime;

			if (!response.ok) {
				return {
					provider: this.config.provider,
					available: false,
					latency,
					error: `HTTP ${response.status}`,
					models: [],
				};
			}

			const data = (await response.json()) as { data?: Array<{ id: string }> };
			const models = data.data?.map((m) => m.id) || [];

			return {
				provider: this.config.provider,
				available: true,
				latency,
				models,
			};
		} catch (error) {
			return {
				provider: this.config.provider,
				available: false,
				error: error instanceof Error ? error.message : String(error),
				models: [],
			};
		}
	}

	/**
	 * Check if a model supports a specific capability
	 */
	supports(model: string, capability: ModelCapability): boolean {
		return this.registry.supports(model, capability);
	}

	/**
	 * Send a chat completion request
	 */
	async chat(messages: AIMessage[], options: AIChatOptions = {}): Promise<AIChatResponse> {
		const model = this.resolveModel(options);
		const startTime = Date.now();

		logger.debug(
			{
				provider: this.config.provider,
				model,
				messageCount: messages.length,
			},
			"Sending chat request",
		);

		try {
			// Format messages for the provider
			const formattedMessages = this.formatMessages(messages);

			// Build request body
			const body = this.buildRequestBody(formattedMessages, model, options);

			// Make request
			const response = await fetch(`${this.baseUrl}/chat/completions`, {
				method: "POST",
				headers: this.getHeaders(),
				body: JSON.stringify(body),
			});

			if (!response.ok) {
				const error = await response.text();
				throw new Error(`API error: ${response.status} - ${error}`);
			}

			const data = (await response.json()) as {
				model: string;
				choices: Array<{
					message?: {
						content?: string;
						tool_calls?: Array<{
							id: string;
							type: string;
							function: { name: string; arguments: string };
						}>;
					};
					finish_reason?: string;
				}>;
				usage?: {
					prompt_tokens: number;
					completion_tokens: number;
					total_tokens: number;
				};
			};

			const choice = data.choices[0];
			const content = choice?.message?.content || "";
			const toolCalls = choice?.message?.tool_calls?.map((tc) => ({
				id: tc.id,
				type: tc.type as "function",
				function: tc.function,
			}));

			const duration = Date.now() - startTime;

			logger.info(
				{
					provider: this.config.provider,
					model: data.model,
					tokens: data.usage?.total_tokens,
					durationMs: duration,
				},
				"Chat response received",
			);

			return {
				content,
				model: data.model || model,
				provider: this.config.provider,
				usage: data.usage
					? {
							promptTokens: data.usage.prompt_tokens,
							completionTokens: data.usage.completion_tokens,
							totalTokens: data.usage.total_tokens,
						}
					: undefined,
				toolCalls,
				finishReason: this.mapFinishReason(choice?.finish_reason),
			};
		} catch (error) {
			logger.error(
				{
					provider: this.config.provider,
					error: error instanceof Error ? error.message : String(error),
				},
				"Chat request failed",
			);
			throw error;
		}
	}

	/**
	 * Stream a chat completion
	 */
	async *stream(messages: AIMessage[], options: AIChatOptions = {}): AsyncIterable<AIStreamChunk> {
		const model = this.resolveModel(options);

		// Format messages for the provider
		const formattedMessages = this.formatMessages(messages);

		// Build request body with streaming enabled
		const body = {
			...this.buildRequestBody(formattedMessages, model, options),
			stream: true,
		};

		const response = await fetch(`${this.baseUrl}/chat/completions`, {
			method: "POST",
			headers: this.getHeaders(),
			body: JSON.stringify(body),
		});

		if (!response.ok) {
			const error = await response.text();
			throw new Error(`API error: ${response.status} - ${error}`);
		}

		const reader = response.body?.getReader();
		if (!reader) {
			throw new Error("No response body");
		}

		const decoder = new TextDecoder();
		let buffer = "";

		try {
			while (true) {
				const { done, value } = await reader.read();
				if (done) break;

				buffer += decoder.decode(value, { stream: true });
				const lines = buffer.split("\n");
				buffer = lines.pop() || "";

				for (const line of lines) {
					const chunk = this.parseStreamLine(line);
					if (chunk) yield chunk;
				}
			}

			// Yield any remaining content
			if (buffer) {
				const lines = buffer.split("\n");
				for (const line of lines) {
					const chunk = this.parseStreamLine(line);
					if (chunk) yield chunk;
				}
			}
		} finally {
			reader.releaseLock();
		}

		// Yield done chunk
		yield { type: "done" };
	}

	/**
	 * Generate embeddings for texts
	 */
	async embed(texts: string[], options: AIEmbeddingOptions = {}): Promise<number[][]> {
		const model = options.model || this.getEmbeddingModel();

		logger.debug(
			{
				provider: this.config.provider,
				model,
				textCount: texts.length,
			},
			"Generating embeddings",
		);

		try {
			const response = await fetch(`${this.baseUrl}/embeddings`, {
				method: "POST",
				headers: this.getHeaders(),
				body: JSON.stringify({
					model,
					input: texts,
					dimensions: options.dimensions,
				}),
			});

			if (!response.ok) {
				const error = await response.text();
				throw new Error(`API error: ${response.status} - ${error}`);
			}

			const data = (await response.json()) as {
				data: Array<{ embedding: number[] }>;
			};

			return data.data.map((d) => d.embedding);
		} catch (error) {
			logger.error(
				{
					provider: this.config.provider,
					error: error instanceof Error ? error.message : String(error),
				},
				"Embedding request failed",
			);
			throw error;
		}
	}

	/**
	 * Estimate cost for a request
	 */
	estimateCost(messages: AIMessage[], options: AIChatOptions = {}): AICostEstimate {
		const model = this.resolveModel(options);
		const modelConfig = this.registry.get(model);

		// Estimate tokens (rough approximation)
		const inputTokens = messages.reduce((sum, m) => sum + Math.ceil(m.content.length / 4), 0);
		const outputTokens = options.maxTokens || 1024;

		const inputCost = modelConfig ? (inputTokens / 1000) * modelConfig.costPer1KInput : 0;
		const outputCost = modelConfig ? (outputTokens / 1000) * modelConfig.costPer1KOutput : 0;

		return {
			provider: this.config.provider,
			model,
			estimatedInputCost: inputCost,
			estimatedOutputCost: outputCost,
			totalEstimatedCost: inputCost + outputCost,
		};
	}

	/**
	 * List available models for this provider
	 */
	listModels(): AIModelConfig[] {
		return this.registry.getByProvider(this.config.provider);
	}

	/**
	 * Get request headers
	 */
	private getHeaders(): Record<string, string> {
		const headers: Record<string, string> = {
			"Content-Type": "application/json",
		};

		// Anthropic uses x-api-key header
		if (this.config.provider === "anthropic") {
			headers["x-api-key"] = this.config.apiKey;
			headers["anthropic-version"] = "2023-06-01";
		} else {
			headers.Authorization = `Bearer ${this.config.apiKey}`;
		}

		return headers;
	}

	/**
	 * Resolve which model to use
	 */
	private resolveModel(options: AIChatOptions): string {
		// Explicit model takes precedence
		if (options.model) {
			return options.model;
		}

		// Use provider's default
		const defaultModel = this.registry.getDefaultForProvider(this.config.provider);
		if (defaultModel) {
			return defaultModel.id;
		}

		throw new Error(`No model specified and no default for provider ${this.config.provider}`);
	}

	/**
	 * Format messages for the API
	 */
	private formatMessages(messages: AIMessage[]): Array<{ role: string; content: string }> {
		return messages.map((m) => ({
			role: m.role,
			content: m.content,
		}));
	}

	/**
	 * Build request body
	 */
	private buildRequestBody(
		messages: Array<{ role: string; content: string }>,
		model: string,
		options: AIChatOptions,
	): Record<string, unknown> {
		const body: Record<string, unknown> = {
			model,
			messages,
			temperature: options.temperature ?? 0,
			max_tokens: options.maxTokens ?? 1024,
		};

		if (options.responseFormat) {
			body.response_format = { type: options.responseFormat };
		}

		if (options.tools && options.tools.length > 0) {
			body.tools = options.tools;
			body.tool_choice = options.toolChoice || "auto";
		}

		return body;
	}

	/**
	 * Parse a line from SSE stream
	 */
	private parseStreamLine(inputLine: string): AIStreamChunk | null {
		const line = inputLine.trim();

		if (!line || line === "data: [DONE]") {
			return null;
		}

		if (!line.startsWith("data: ")) {
			return null;
		}

		try {
			const data = JSON.parse(line.slice(6)) as {
				choices?: Array<{
					delta?: {
						content?: string;
						role?: string;
					};
					finish_reason?: string;
				}>;
			};

			const delta = data.choices?.[0]?.delta;
			const finishReason = data.choices?.[0]?.finish_reason;

			if (finishReason) {
				return {
					type: "done",
					finishReason: this.mapFinishReason(finishReason),
				};
			}

			if (delta?.content) {
				return {
					type: "content",
					delta: delta.content,
				};
			}

			return null;
		} catch {
			return null;
		}
	}

	/**
	 * Map finish reason to standardized format
	 */
	private mapFinishReason(reason?: string): AIChatResponse["finishReason"] {
		switch (reason) {
			case "stop":
				return "stop";
			case "length":
				return "length";
			case "tool_calls":
			case "function_call":
				return "tool_calls";
			case "content_filter":
				return "content_filter";
			default:
				return "stop";
		}
	}

	/**
	 * Get embedding model for provider
	 */
	private getEmbeddingModel(): string {
		const embeddingModels = this.registry
			.getByCapability("embeddings")
			.filter((m) => m.provider === this.config.provider);

		if (embeddingModels.length > 0) {
			return embeddingModels[0].id;
		}

		// Fallback to text-embedding-3-small for OpenAI-compatible providers
		return "text-embedding-3-small";
	}
}

/**
 * Create a unified AI client from environment variables
 */
export function createAIClientFromEnv(index = 1): UnifiedAIClient | null {
	const prefix = `AI_PROVIDER_${index}`;

	const provider = process.env[`${prefix}_NAME`] as AIProviderType | undefined;
	const apiKey = process.env[`${prefix}_KEY`];
	const baseUrl = process.env[`${prefix}_URL`];
	const model = process.env[`${prefix}_MODEL`];

	if (!provider || !apiKey) {
		return null;
	}

	return new UnifiedAIClient({
		provider,
		name: provider,
		apiKey,
		baseUrl,
		defaultModel: model || "default",
		priority: index,
	});
}

/**
 * Load all AI clients from environment
 */
export function loadAIClientsFromEnv(): UnifiedAIClient[] {
	const clients: UnifiedAIClient[] = [];

	// Try to load up to 5 providers
	for (let i = 1; i <= 5; i++) {
		const client = createAIClientFromEnv(i);
		if (client) {
			clients.push(client);
		}
	}

	// Also check legacy environment variables for backward compatibility
	const legacyMappings: Array<{ provider: AIProviderType; key: string; model?: string }> = [
		{ provider: "deepseek", key: "DEEPSEEK_API_KEY", model: "DEEPSEEK_MODEL" },
		{ provider: "kimi", key: "KIMI_API_KEY", model: "KIMI_MODEL" },
		{ provider: "mistral", key: "MISTRAL_API_KEY", model: "MISTRAL_MODEL" },
		{ provider: "openai", key: "OPENAI_API_KEY", model: "OPENAI_MODEL" },
		{ provider: "groq", key: "GROQ_API_KEY" },
		{ provider: "cohere", key: "COHERE_API_KEY" },
		{ provider: "anthropic", key: "ANTHROPIC_API_KEY" },
	];

	for (const mapping of legacyMappings) {
		const apiKey = process.env[mapping.key];
		if (apiKey) {
			// Check if we already have this provider
			const existing = clients.find((c) => c.config.provider === mapping.provider);
			if (existing) continue;

			const modelId = mapping.model ? process.env[mapping.model] : undefined;
			const defaultModel =
				modelId || getAIModelRegistry().getDefaultForProvider(mapping.provider)?.id || "default";

			clients.push(
				new UnifiedAIClient({
					provider: mapping.provider,
					name: mapping.provider,
					apiKey,
					defaultModel,
					priority: 100 + clients.length,
				}),
			);
		}
	}

	// Sort by priority
	clients.sort((a, b) => (a.config.priority || 100) - (b.config.priority || 100));

	return clients;
}
