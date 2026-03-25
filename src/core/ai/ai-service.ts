/**
 * AI Service
 *
 * High-level service for AI operations with automatic provider fallback,
 * model selection, and unified interface across all providers.
 *
 * @module Alfrederix/AI
 */

import { getLogger } from "@/utils/logger";
import { getAIModelRegistry } from "./model-registry";
import type {
	AIChatOptions,
	AIChatResponse,
	AIEmbeddingOptions,
	AIMessage,
	AIProviderType,
	AIStreamChunk,
	ModelSelectionConfig,
} from "./types";
import { type UnifiedAIClient, loadAIClientsFromEnv } from "./unified-client";

const logger = getLogger().child({ module: "AIService" });

/**
 * AI Service for managing multiple providers with fallback
 */
export class AIService {
	private clients: UnifiedAIClient[] = [];
	private registry = getAIModelRegistry();
	private isInitialized = false;

	/**
	 * Initialize the AI service
	 */
	async initialize(): Promise<void> {
		if (this.isInitialized) return;

		// Load clients from environment
		this.clients = loadAIClientsFromEnv();

		if (this.clients.length === 0) {
			logger.warn("No AI providers configured");
		} else {
			logger.info(
				{
					providers: this.clients.map((c) => c.config.provider),
					models: this.clients.map((c) => c.config.defaultModel),
				},
				"AI service initialized with providers",
			);
		}

		this.isInitialized = true;
	}

	/**
	 * Reinitialize with new configuration
	 */
	async reinitialize(): Promise<void> {
		this.isInitialized = false;
		this.clients = [];
		await this.initialize();
	}

	/**
	 * Chat with automatic provider fallback
	 */
	async chat(messages: AIMessage[], options: AIChatOptions = {}): Promise<AIChatResponse> {
		await this.initialize();

		// If provider specified, try that first
		if (options.provider) {
			const client = this.getClientForProvider(options.provider);
			if (client) {
				try {
					return await client.chat(messages, options);
				} catch (error) {
					logger.warn(
						{
							provider: options.provider,
							error: error instanceof Error ? error.message : String(error),
						},
						"Specified provider failed, falling back",
					);
				}
			}
		}

		// Try all clients in priority order
		const errors: Array<{ provider: string; error: string }> = [];

		for (const client of this.clients) {
			if (!client.config.enabled) continue;

			try {
				// Check if available
				const available = await client.isAvailable();
				if (!available) {
					logger.debug({ provider: client.config.provider }, "Provider not available, skipping");
					continue;
				}

				// Try chat
				const response = await client.chat(messages, options);

				logger.info(
					{
						provider: response.provider,
						model: response.model,
						tokens: response.usage?.totalTokens,
					},
					"AI response received",
				);

				return response;
			} catch (error) {
				const errorMessage = error instanceof Error ? error.message : String(error);
				logger.warn(
					{
						provider: client.config.provider,
						error: errorMessage,
					},
					"Provider failed",
				);
				errors.push({ provider: client.config.provider, error: errorMessage });
			}
		}

		throw new Error(
			`All AI providers failed: ${errors.map((e) => `${e.provider} (${e.error})`).join(", ")}`,
		);
	}

	/**
	 * Stream with automatic provider fallback
	 */
	async *stream(messages: AIMessage[], options: AIChatOptions = {}): AsyncIterable<AIStreamChunk> {
		await this.initialize();

		// If provider specified, try that first
		if (options.provider) {
			const client = this.getClientForProvider(options.provider);
			if (client) {
				try {
					yield* client.stream(messages, options);
					return;
				} catch (error) {
					logger.warn(
						{
							provider: options.provider,
							error: error instanceof Error ? error.message : String(error),
						},
						"Specified provider failed for streaming, falling back",
					);
				}
			}
		}

		// Try all clients
		for (const client of this.clients) {
			if (!client.config.enabled) continue;

			try {
				const available = await client.isAvailable();
				if (!available) continue;

				yield* client.stream(messages, options);
				return;
			} catch (error) {
				logger.warn(
					{
						provider: client.config.provider,
						error: error instanceof Error ? error.message : String(error),
					},
					"Provider failed for streaming, trying next",
				);
			}
		}

		throw new Error("All AI providers failed for streaming");
	}

	/**
	 * Generate embeddings
	 */
	async embed(texts: string[], options: AIEmbeddingOptions = {}): Promise<number[][]> {
		await this.initialize();

		// Find client with embedding capability
		for (const client of this.clients) {
			if (!client.config.enabled) continue;

			try {
				const available = await client.isAvailable();
				if (!available) continue;

				// Check if provider supports embeddings
				const models = client.listModels();
				const hasEmbeddingModel = models.some((m) => m.capabilities.includes("embeddings"));

				if (!hasEmbeddingModel) continue;

				return await client.embed(texts, options);
			} catch (error) {
				logger.warn(
					{
						provider: client.config.provider,
						error: error instanceof Error ? error.message : String(error),
					},
					"Provider failed for embeddings, trying next",
				);
			}
		}

		throw new Error("No provider available for embeddings");
	}

	/**
	 * Generate a simple response
	 */
	async generate(prompt: string, options: AIChatOptions = {}): Promise<AIChatResponse> {
		return this.chat([{ role: "user", content: prompt }], options);
	}

	/**
	 * Generate with automatic model selection
	 */
	async generateWithModelSelection(
		prompt: string,
		selectionConfig: ModelSelectionConfig,
		chatOptions: AIChatOptions = {},
	): Promise<AIChatResponse> {
		await this.initialize();

		// Find best model for task
		const model = this.registry.findBestForTask(selectionConfig);

		if (!model) {
			throw new Error("No suitable model found for task");
		}

		// Find client for this model
		const client = this.getClientForProvider(model.provider);

		if (!client) {
			throw new Error(`Provider ${model.provider} not configured`);
		}

		return client.chat([{ role: "user", content: prompt }], {
			...chatOptions,
			model: model.id,
		});
	}

	/**
	 * Check if any provider is available
	 */
	async isAvailable(): Promise<boolean> {
		await this.initialize();

		for (const client of this.clients) {
			if (await client.isAvailable()) {
				return true;
			}
		}

		return false;
	}

	/**
	 * Get available providers
	 */
	async getAvailableProviders(): Promise<AIProviderType[]> {
		await this.initialize();

		const available: AIProviderType[] = [];

		for (const client of this.clients) {
			if (await client.isAvailable()) {
				available.push(client.config.provider);
			}
		}

		return available;
	}

	/**
	 * Get status of all providers
	 */
	async getAllStatuses(): Promise<Array<{ provider: AIProviderType; available: boolean }>> {
		await this.initialize();

		return Promise.all(
			this.clients.map(async (client) => {
				const status = await client.getStatus();
				return {
					provider: client.config.provider,
					available: status.available,
				};
			}),
		);
	}

	/**
	 * Estimate cost across all providers
	 */
	async estimateCosts(
		messages: AIMessage[],
		options: AIChatOptions = {},
	): Promise<Array<{ provider: AIProviderType; cost: number }>> {
		await this.initialize();

		return this.clients.map((client) => {
			const estimate = client.estimateCost(messages, options);
			return {
				provider: client.config.provider,
				cost: estimate.totalEstimatedCost,
			};
		});
	}

	/**
	 * Get client for specific provider
	 */
	getClientForProvider(provider: AIProviderType): UnifiedAIClient | undefined {
		return this.clients.find((c) => c.config.provider === provider);
	}

	/**
	 * Get all configured clients
	 */
	getClients(): UnifiedAIClient[] {
		return this.clients;
	}

	/**
	 * Add a client dynamically
	 */
	addClient(client: UnifiedAIClient): void {
		this.clients.push(client);
		// Re-sort by priority
		this.clients.sort((a, b) => (a.config.priority || 100) - (b.config.priority || 100));
	}

	/**
	 * Remove a client
	 */
	removeClient(provider: AIProviderType): boolean {
		const index = this.clients.findIndex((c) => c.config.provider === provider);
		if (index >= 0) {
			this.clients.splice(index, 1);
			return true;
		}
		return false;
	}
}

// Singleton instance
let aiServiceInstance: AIService | null = null;

/**
 * Get the AI service singleton
 */
export function getAIService(): AIService {
	if (!aiServiceInstance) {
		aiServiceInstance = new AIService();
	}
	return aiServiceInstance;
}

/**
 * Reset the AI service singleton
 */
export function resetAIService(): void {
	aiServiceInstance = null;
}
