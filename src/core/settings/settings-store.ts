/**
 * Settings Store
 *
 * Mantiene configuración en memoria que puede ser actualizada
 * en tiempo de ejecución sin reiniciar el servidor.
 */

import { logger } from "../utils/logger";

/**
 * API Keys configuration
 */
export interface ApiKeysConfig {
	deepseekApiKey?: string;
	kimiApiKey?: string;
	mistralApiKey?: string;
	openaiApiKey?: string;
	embeddingApiKey?: string; // For OpenAI/Mistral embeddings
}

/**
 * Model preferences
 */
export interface ModelPreferences {
	provider: "deepseek" | "kimi" | "mistral" | "openai" | "lmstudio";
	model: string;
	embeddingProvider: "local" | "openai" | "mistral";
	embeddingModel: string;
}

/**
 * Complete runtime settings
 */
export interface RuntimeSettings {
	apiKeys: ApiKeysConfig;
	preferences: ModelPreferences;
	updatedAt: Date;
}

// Default settings
const defaultSettings: RuntimeSettings = {
	apiKeys: {},
	preferences: {
		provider: "deepseek",
		model: "deepseek-chat",
		embeddingProvider: "local",
		embeddingModel: "Xenova/all-MiniLM-L6-v2",
	},
	updatedAt: new Date(),
};

// In-memory store
let runtimeSettings: RuntimeSettings = { ...defaultSettings };

/**
 * Initialize settings from environment variables
 * Called at server startup
 */
export function initializeSettingsFromEnv(): void {
	const env = process.env;

	runtimeSettings.apiKeys = {
		deepseekApiKey: env.DEEPSEEK_API_KEY,
		kimiApiKey: env.KIMI_API_KEY,
		mistralApiKey: env.MISTRAL_API_KEY,
		openaiApiKey: env.OPENAI_API_KEY,
		embeddingApiKey: env.EMBEDDING_API_KEY || env.OPENAI_API_KEY,
	};

	runtimeSettings.preferences = {
		provider: (env.LLM_PROVIDER as ModelPreferences["provider"]) || "deepseek",
		model: env.LLM_MODEL || "deepseek-chat",
		embeddingProvider: (env.EMBEDDING_PROVIDER as ModelPreferences["embeddingProvider"]) || "local",
		embeddingModel: env.EMBEDDING_MODEL || "Xenova/all-MiniLM-L6-v2",
	};

	runtimeSettings.updatedAt = new Date();

	logger.info("SettingsStore", "Settings initialized from environment", {
		provider: runtimeSettings.preferences.provider,
		embeddingProvider: runtimeSettings.preferences.embeddingProvider,
		hasDeepseekKey: !!runtimeSettings.apiKeys.deepseekApiKey,
		hasKimiKey: !!runtimeSettings.apiKeys.kimiApiKey,
		hasMistralKey: !!runtimeSettings.apiKeys.mistralApiKey,
		hasOpenAIKey: !!runtimeSettings.apiKeys.openaiApiKey,
	});
}

/**
 * Update API keys
 */
export function updateApiKeys(keys: Partial<ApiKeysConfig>): void {
	runtimeSettings.apiKeys = {
		...runtimeSettings.apiKeys,
		...keys,
	};
	runtimeSettings.updatedAt = new Date();

	logger.info("SettingsStore", "API keys updated", {
		updatedFields: Object.keys(keys).filter((k) => keys[k as keyof ApiKeysConfig] !== undefined),
	});
}

/**
 * Update model preferences
 */
export function updatePreferences(prefs: Partial<ModelPreferences>): void {
	runtimeSettings.preferences = {
		...runtimeSettings.preferences,
		...prefs,
	};
	runtimeSettings.updatedAt = new Date();

	logger.info("SettingsStore", "Preferences updated", {
		provider: runtimeSettings.preferences.provider,
		model: runtimeSettings.preferences.model,
		embeddingProvider: runtimeSettings.preferences.embeddingProvider,
	});
}

/**
 * Get current API keys (be careful with this!)
 */
export function getApiKeys(): ApiKeysConfig {
	return { ...runtimeSettings.apiKeys };
}

/**
 * Get current preferences
 */
export function getPreferences(): ModelPreferences {
	return { ...runtimeSettings.preferences };
}

/**
 * Get all settings (for admin/debug)
 */
export function getAllSettings(): RuntimeSettings {
	return {
		...runtimeSettings,
		apiKeys: maskApiKeys(runtimeSettings.apiKeys),
	};
}

/**
 * Mask API keys for safe display
 */
function maskApiKeys(keys: ApiKeysConfig): ApiKeysConfig {
	const mask = (key?: string): string | undefined => {
		if (!key) return undefined;
		if (key.length <= 8) return "****";
		return `${key.slice(0, 4)}...${key.slice(-4)}`;
	};

	return {
		deepseekApiKey: mask(keys.deepseekApiKey),
		kimiApiKey: mask(keys.kimiApiKey),
		mistralApiKey: mask(keys.mistralApiKey),
		openaiApiKey: mask(keys.openaiApiKey),
		embeddingApiKey: mask(keys.embeddingApiKey),
	};
}

/**
 * Check if a specific API key is configured
 */
export function hasApiKey(provider: keyof ApiKeysConfig): boolean {
	return !!runtimeSettings.apiKeys[provider];
}

/**
 * Get API key for a specific provider
 */
export function getApiKey(provider: keyof ApiKeysConfig): string | undefined {
	return runtimeSettings.apiKeys[provider];
}

/**
 * Reset settings to defaults
 */
export function resetSettings(): void {
	runtimeSettings = { ...defaultSettings };
	logger.info("SettingsStore", "Settings reset to defaults");
}
