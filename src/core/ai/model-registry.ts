/**
 * AI Model Registry
 *
 * Central registry for AI models across all providers.
 * Allows dynamic model registration and capability-based selection.
 *
 * @module Alfrederix/AI
 */

import { getLogger } from "@/utils/logger";
import type {
	AIModelConfig,
	AIProviderType,
	AITaskType,
	ModelCapability,
	ModelSelectionConfig,
} from "./types";

const logger = getLogger().child({ module: "AIModelRegistry" });

/**
 * Predefined model configurations for known models
 */
export const PREDEFINED_MODELS: AIModelConfig[] = [
	// DeepSeek Models
	{
		id: "deepseek-chat",
		name: "DeepSeek Chat",
		provider: "deepseek",
		contextWindow: 64000,
		capabilities: ["chat", "json-mode", "streaming"],
		costPer1KInput: 0.00014,
		costPer1KOutput: 0.00028,
		isDefault: true,
	},
	{
		id: "deepseek-reasoner",
		name: "DeepSeek Reasoner (R1)",
		provider: "deepseek",
		contextWindow: 64000,
		capabilities: ["chat", "json-mode", "streaming", "reasoning"],
		costPer1KInput: 0.00055,
		costPer1KOutput: 0.00219,
	},

	// Kimi Models
	{
		id: "kimi-k2.5",
		name: "Kimi K2.5",
		provider: "kimi",
		contextWindow: 256000,
		capabilities: ["chat", "json-mode", "streaming"],
		costPer1KInput: 0.0015,
		costPer1KOutput: 0.006,
		isDefault: true,
	},

	// Mistral Models
	{
		id: "mistral-small-latest",
		name: "Mistral Small",
		provider: "mistral",
		contextWindow: 32000,
		capabilities: ["chat", "json-mode", "streaming"],
		costPer1KInput: 0.0002,
		costPer1KOutput: 0.0006,
		isDefault: true,
	},
	{
		id: "mistral-medium-latest",
		name: "Mistral Medium",
		provider: "mistral",
		contextWindow: 32000,
		capabilities: ["chat", "json-mode", "streaming", "function-calling"],
		costPer1KInput: 0.0006,
		costPer1KOutput: 0.0018,
	},
	{
		id: "mistral-large-latest",
		name: "Mistral Large",
		provider: "mistral",
		contextWindow: 128000,
		capabilities: ["chat", "json-mode", "streaming", "function-calling", "reasoning"],
		costPer1KInput: 0.002,
		costPer1KOutput: 0.006,
	},

	// OpenAI Models
	{
		id: "gpt-3.5-turbo",
		name: "GPT-3.5 Turbo",
		provider: "openai",
		contextWindow: 16000,
		capabilities: ["chat", "json-mode", "streaming", "function-calling"],
		costPer1KInput: 0.0005,
		costPer1KOutput: 0.0015,
		isDefault: true,
	},
	{
		id: "gpt-4o",
		name: "GPT-4o",
		provider: "openai",
		contextWindow: 128000,
		capabilities: ["chat", "vision", "json-mode", "streaming", "function-calling", "tools"],
		costPer1KInput: 0.0025,
		costPer1KOutput: 0.01,
	},
	{
		id: "gpt-4o-mini",
		name: "GPT-4o Mini",
		provider: "openai",
		contextWindow: 128000,
		capabilities: ["chat", "vision", "json-mode", "streaming", "function-calling"],
		costPer1KInput: 0.00015,
		costPer1KOutput: 0.0006,
	},
	{
		id: "o1-preview",
		name: "O1 Preview",
		provider: "openai",
		contextWindow: 128000,
		capabilities: ["chat", "reasoning", "streaming"],
		costPer1KInput: 0.015,
		costPer1KOutput: 0.06,
	},

	// Groq Models
	{
		id: "llama-3.1-70b-versatile",
		name: "Llama 3.1 70B",
		provider: "groq",
		contextWindow: 128000,
		capabilities: ["chat", "json-mode", "streaming", "function-calling"],
		costPer1KInput: 0.00059,
		costPer1KOutput: 0.00079,
		isDefault: true,
	},
	{
		id: "llama-3.1-8b-instant",
		name: "Llama 3.1 8B",
		provider: "groq",
		contextWindow: 128000,
		capabilities: ["chat", "json-mode", "streaming"],
		costPer1KInput: 0.00005,
		costPer1KOutput: 0.00008,
	},

	// Anthropic Models
	{
		id: "claude-3-5-sonnet-20241022",
		name: "Claude 3.5 Sonnet",
		provider: "anthropic",
		contextWindow: 200000,
		capabilities: ["chat", "vision", "json-mode", "streaming", "function-calling", "tools"],
		costPer1KInput: 0.003,
		costPer1KOutput: 0.015,
		isDefault: true,
	},
	{
		id: "claude-3-opus-20240229",
		name: "Claude 3 Opus",
		provider: "anthropic",
		contextWindow: 200000,
		capabilities: [
			"chat",
			"vision",
			"json-mode",
			"streaming",
			"function-calling",
			"tools",
			"reasoning",
		],
		costPer1KInput: 0.015,
		costPer1KOutput: 0.075,
	},

	// Cohere Models
	{
		id: "command-r",
		name: "Command R",
		provider: "cohere",
		contextWindow: 128000,
		capabilities: ["chat", "json-mode", "streaming"],
		costPer1KInput: 0.00015,
		costPer1KOutput: 0.0006,
		isDefault: true,
	},
	{
		id: "command-r-plus",
		name: "Command R+",
		provider: "cohere",
		contextWindow: 128000,
		capabilities: ["chat", "json-mode", "streaming", "function-calling", "tools"],
		costPer1KInput: 0.003,
		costPer1KOutput: 0.015,
	},

	// Embedding Models
	{
		id: "text-embedding-3-small",
		name: "OpenAI Embedding 3 Small",
		provider: "openai",
		contextWindow: 8192,
		capabilities: ["embeddings"],
		costPer1KInput: 0.00002,
		costPer1KOutput: 0,
	},
	{
		id: "text-embedding-3-large",
		name: "OpenAI Embedding 3 Large",
		provider: "openai",
		contextWindow: 8192,
		capabilities: ["embeddings"],
		costPer1KInput: 0.00013,
		costPer1KOutput: 0,
	},
];

/**
 * Task-to-capability mapping for automatic model selection
 */
const TASK_CAPABILITY_MAP: Record<AITaskType, ModelCapability[]> = {
	"simple-chat": ["chat"],
	"complex-reasoning": ["chat", "reasoning"],
	"code-generation": ["chat", "function-calling"],
	analysis: ["chat", "json-mode"],
	"creative-writing": ["chat"],
	summarization: ["chat"],
	classification: ["chat", "json-mode"],
	extraction: ["chat", "json-mode", "function-calling"],
	vision: ["chat", "vision"],
	embedding: ["embeddings"],
};

/**
 * Model Registry for managing available AI models
 */
export class AIModelRegistry {
	private models = new Map<string, AIModelConfig>();
	private providerDefaults = new Map<AIProviderType, string>();

	constructor() {
		// Register predefined models
		for (const model of PREDEFINED_MODELS) {
			this.register(model);
		}
	}

	/**
	 * Register a new model
	 */
	register(model: AIModelConfig): void {
		this.models.set(model.id, model);

		// Track default models per provider
		if (model.isDefault) {
			this.providerDefaults.set(model.provider, model.id);
		}

		logger.debug({ modelId: model.id, provider: model.provider }, "Model registered");
	}

	/**
	 * Get model by ID
	 */
	get(modelId: string): AIModelConfig | undefined {
		return this.models.get(modelId);
	}

	/**
	 * Check if model exists
	 */
	has(modelId: string): boolean {
		return this.models.has(modelId);
	}

	/**
	 * Get all registered models
	 */
	getAll(): AIModelConfig[] {
		return Array.from(this.models.values());
	}

	/**
	 * Get models by provider
	 */
	getByProvider(provider: AIProviderType): AIModelConfig[] {
		return this.getAll().filter((m) => m.provider === provider);
	}

	/**
	 * Get models by capability
	 */
	getByCapability(capability: ModelCapability): AIModelConfig[] {
		return this.getAll().filter((m) => m.capabilities.includes(capability));
	}

	/**
	 * Get default model for provider
	 */
	getDefaultForProvider(provider: AIProviderType): AIModelConfig | undefined {
		const defaultId = this.providerDefaults.get(provider);
		if (defaultId) {
			return this.get(defaultId);
		}
		// Return first model for provider if no default set
		return this.getByProvider(provider)[0];
	}

	/**
	 * Find best model for a task
	 */
	findBestForTask(config: ModelSelectionConfig): AIModelConfig | undefined {
		let candidates = this.getAll();

		// Filter by provider if specified
		if (config.provider) {
			candidates = candidates.filter((m) => m.provider === config.provider);
		}

		// Filter by required capabilities
		if (config.requiredCapabilities && config.requiredCapabilities.length > 0) {
			candidates = candidates.filter((m) =>
				config.requiredCapabilities!.every((cap) => m.capabilities.includes(cap)),
			);
		}

		// Filter by task type capabilities
		if (config.task) {
			const requiredCaps = TASK_CAPABILITY_MAP[config.task];
			candidates = candidates.filter((m) =>
				requiredCaps.every((cap) => m.capabilities.includes(cap)),
			);
		}

		// Filter by cost
		if (config.maxCost !== undefined) {
			candidates = candidates.filter(
				(m) => m.costPer1KInput <= config.maxCost! && m.costPer1KOutput <= config.maxCost!,
			);
		}

		// Filter by specific model if requested
		if (config.model) {
			const specific = candidates.find((m) => m.id === config.model);
			if (specific) return specific;
		}

		// Sort by criteria
		if (config.prioritizeSpeed) {
			// Prefer smaller, faster models
			candidates.sort((a, b) => a.costPer1KOutput - b.costPer1KOutput);
		} else {
			// Prefer more capable models (by capability count, then context window)
			candidates.sort((a, b) => {
				const capDiff = b.capabilities.length - a.capabilities.length;
				if (capDiff !== 0) return capDiff;
				return b.contextWindow - a.contextWindow;
			});
		}

		return candidates[0];
	}

	/**
	 * Get all available providers
	 */
	getAvailableProviders(): AIProviderType[] {
		const providers = new Set<AIProviderType>();
		for (const model of this.models.values()) {
			providers.add(model.provider);
		}
		return Array.from(providers);
	}

	/**
	 * Get capabilities for a model
	 */
	getCapabilities(modelId: string): ModelCapability[] {
		const model = this.get(modelId);
		return model?.capabilities || [];
	}

	/**
	 * Check if model supports a capability
	 */
	supports(modelId: string, capability: ModelCapability): boolean {
		const caps = this.getCapabilities(modelId);
		return caps.includes(capability);
	}

	/**
	 * Get cost estimate for using a model
	 */
	getCostEstimate(modelId: string, inputTokens: number, outputTokens: number): number {
		const model = this.get(modelId);
		if (!model) return 0;

		const inputCost = (inputTokens / 1000) * model.costPer1KInput;
		const outputCost = (outputTokens / 1000) * model.costPer1KOutput;
		return inputCost + outputCost;
	}

	/**
	 * Unregister a model
	 */
	unregister(modelId: string): boolean {
		const model = this.models.get(modelId);
		if (model) {
			this.models.delete(modelId);
			if (model.isDefault && this.providerDefaults.get(model.provider) === modelId) {
				this.providerDefaults.delete(model.provider);
			}
			logger.debug({ modelId }, "Model unregistered");
			return true;
		}
		return false;
	}

	/**
	 * Clear all models
	 */
	clear(): void {
		this.models.clear();
		this.providerDefaults.clear();
		logger.debug("Model registry cleared");
	}
}

// Singleton instance
let registryInstance: AIModelRegistry | null = null;

/**
 * Get the global model registry
 */
export function getAIModelRegistry(): AIModelRegistry {
	if (!registryInstance) {
		registryInstance = new AIModelRegistry();
	}
	return registryInstance;
}

/**
 * Reset the global model registry (for testing)
 */
export function resetAIModelRegistry(): void {
	registryInstance = null;
}
