/**
 * Settings Module
 *
 * Centraliza configuración y feature flags del sistema.
 */

export {
	// Feature Flags
	type FeatureFlags,
	type RetrievalFeatures,
	type InferenceFeatures,
	type GenerationFeatures,
	type IngestionFeatures,
	FeaturePresets,
	initializeFeatureFlags,
	getFeatureFlags,
	updateFeatureFlags,
	isEnabled,
	resetFeatureFlags,
	logFeatureConfiguration,
} from "./feature-flags";

export {
	// Settings Store
	type ApiKeysConfig,
	type ModelPreferences,
	type RuntimeSettings,
	initializeSettingsFromEnv,
	updateApiKeys,
	updatePreferences,
	getApiKeys,
	getPreferences,
	getAllSettings,
	hasApiKey,
	getApiKey,
	resetSettings,
} from "./settings-store";

export {
	// Inference Settings
	type InferenceLevel,
	getGlobalInferenceLevel,
	setGlobalInferenceLevel,
	setSessionInferenceLevel,
} from "./inference-settings";

export {
	// Personality Settings
	type PersonalityType,
	type PersonalityConfig,
	PERSONALITY_PRESETS,
	CUSTOM_PERSONALITY_TEMPLATE,
	getPersonalityConfig,
	setGlobalPersonality,
	setSessionPersonality,
	getGlobalPersonality,
	getSessionPersonality,
	clearSessionPersonality,
	resetPersonalities,
	buildPersonalityPrompt,
	getPersonalityInfo,
} from "./personality-settings";
