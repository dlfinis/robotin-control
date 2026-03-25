/**
 * Unified AI Module
 *
 * Provides a unified interface for working with multiple AI providers.
 * Supports dynamic model selection, streaming, and capability detection.
 *
 * @example
 * ```typescript
 * import { getAIService, getAIModelRegistry } from "@/core/ai";
 *
 * // Get AI service (auto-configures from environment)
 * const ai = getAIService();
 *
 * // Simple chat
 * const response = await ai.chat([
 *   { role: "user", content: "Hello!" }
 * ]);
 *
 * // Streaming
 * for await (const chunk of ai.stream(messages)) {
 *   console.log(chunk.delta);
 * }
 *
 * // Model selection
 * const response = await ai.generateWithModelSelection(
 *   "Complex reasoning task",
 *   { task: "complex-reasoning", useReasoning: true }
 * );
 * ```
 *
 * @module Alfrederix/AI
 */

// Types
export type {
	AIMessage,
	AIChatOptions,
	AIChatResponse,
	AIStreamChunk,
	AITool,
	AIToolCall,
	AIEmbeddingOptions,
	AICostEstimate,
	AIProviderStatus,
	AIProviderConfig,
	AIModelConfig,
	ModelCapability,
	AIProviderType,
	ModelSelectionConfig,
	AITaskType,
	IUnifiedAIClient,
} from "./types";

// Model Registry
export {
	AIModelRegistry,
	getAIModelRegistry,
	resetAIModelRegistry,
	PREDEFINED_MODELS,
} from "./model-registry";

// Unified Client
export {
	UnifiedAIClient,
	createAIClientFromEnv,
	loadAIClientsFromEnv,
} from "./unified-client";

// AI Service
export { AIService, getAIService, resetAIService } from "./ai-service";
