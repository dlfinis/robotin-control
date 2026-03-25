/**
 * Feature Flags Configuration
 * 
 * Este archivo centraliza todas las features opcionales del sistema.
 * Cada feature puede habilitarse/deshabilitarse independientemente.
 * 
 * Objetivo: Hacer el sistema modular - usar solo lo que se necesite.
 * 
 * @example
 * // Configuración mínima (solo RAG básico)
const minimalConfig: FeatureFlags = {
  retrieval: {
    vectorSearch: true,  // Siempre necesario
    bm25: false,
    reranking: false,
    contextWindow: false,
  },
  inference: {
    knowledgeGraph: false,
    multiQuery: false,
    fewShot: false,
  },
  generation: {
    sequentialThinking: false,
    agentMode: false,
  },
  ingestion: {
    visionAI: false,  // Desactivado por defecto (costo)
  },
};
 * 
 * @example
 * // Configuración completa para inferencia semántica
const fullInferenceConfig: FeatureFlags = {
  retrieval: {
    vectorSearch: true,
    bm25: true,           // Keywords + semántica
    reranking: true,      // Re-ordenar por relevancia
    contextWindow: true,  // Contexto de chunks adyacentes
  },
  inference: {
    knowledgeGraph: true, // Conectar conceptos
    multiQuery: true,     // Expandir query
    fewShot: true,        // Aprender de feedback
  },
  generation: {
    sequentialThinking: true, // Razonamiento multi-paso
    agentMode: false,         // Experimental
  },
  ingestion: {
    visionAI: false,  // Futuro
  },
};
 */

import { getLogger } from "@/utils/logger";

const logger = getLogger().child({ module: "FeatureFlags" });

/**
 * Configuration for retrieval features
 */
export interface RetrievalFeatures {
	/** Vector similarity search (required base) */
	vectorSearch: boolean;
	/** BM25 lexical search + hybrid fusion */
	bm25: boolean;
	/** Cohere re-ranking */
	reranking: boolean;
	/** Context window expansion (parent-child chunks) */
	contextWindow: boolean;
	/** Deduplication of results */
	deduplication: boolean;
}

/**
 * Configuration for inference features
 */
export interface InferenceFeatures {
	/** Knowledge graph integration */
	knowledgeGraph: boolean;
	/** Multi-query expansion (LLM generates variants) */
	multiQuery: boolean;
	/** Few-shot prompting from feedback */
	fewShot: boolean;
	/** Query analysis and intent detection */
	queryAnalysis: boolean;
}

/**
 * Configuration for generation features
 */
export interface GenerationFeatures {
	/** Sequential thinking for complex queries */
	sequentialThinking: boolean;
	/** Agent mode with tools */
	agentMode: boolean;
	/** Streaming responses */
	streaming: boolean;
}

/**
 * Configuration for ingestion features
 */
export interface IngestionFeatures {
	/** Vision AI for PDF images (GPT-4o Vision) */
	visionAI: boolean;
	/** Audio transcription */
	audio: boolean;
	/** YouTube video processing */
	youtube: boolean;
	/** Semantic chunking */
	semanticChunking: boolean;
	/** Parent-child hierarchical chunking */
	hierarchicalChunking: boolean;
}

/**
 * Complete feature flags configuration
 */
export interface FeatureFlags {
	retrieval: RetrievalFeatures;
	inference: InferenceFeatures;
	generation: GenerationFeatures;
	ingestion: IngestionFeatures;
}

/**
 * Preset configurations for common use cases
 */
export const FeaturePresets = {
	/**
	 * Minimal configuration - fastest, lowest cost
	 * Use case: Simple Q&A, prototyping
	 */
	minimal: (): FeatureFlags => ({
		retrieval: {
			vectorSearch: true,
			bm25: false,
			reranking: false,
			contextWindow: false,
			deduplication: true,
		},
		inference: {
			knowledgeGraph: false,
			multiQuery: false,
			fewShot: false,
			queryAnalysis: true,
		},
		generation: {
			sequentialThinking: false,
			agentMode: false,
			streaming: true,
		},
		ingestion: {
			visionAI: false,
			audio: true,
			youtube: true,
			semanticChunking: false,
			hierarchicalChunking: false,
		},
	}),

	/**
	 * Balanced configuration - good quality, reasonable cost
	 * Use case: Production RAG, coach financiero
	 */
	balanced: (): FeatureFlags => ({
		retrieval: {
			vectorSearch: true,
			bm25: true,
			reranking: false, // Disabled for speed/cost
			contextWindow: true,
			deduplication: true,
		},
		inference: {
			knowledgeGraph: true,
			multiQuery: true,
			fewShot: true,
			queryAnalysis: true,
		},
		generation: {
			sequentialThinking: false, // Disabled - use only when needed
			agentMode: false,
			streaming: true,
		},
		ingestion: {
			visionAI: false,
			audio: true,
			youtube: true,
			semanticChunking: true,
			hierarchicalChunking: true,
		},
	}),

	/**
	 * Full inference configuration - maximum quality
	 * Use case: Complex research, legal analysis
	 */
	fullInference: (): FeatureFlags => ({
		retrieval: {
			vectorSearch: true,
			bm25: true,
			reranking: true,
			contextWindow: true,
			deduplication: true,
		},
		inference: {
			knowledgeGraph: true,
			multiQuery: true,
			fewShot: true,
			queryAnalysis: true,
		},
		generation: {
			sequentialThinking: true,
			agentMode: false, // Still experimental
			streaming: true,
		},
		ingestion: {
			visionAI: false,
			audio: true,
			youtube: true,
			semanticChunking: true,
			hierarchicalChunking: true,
		},
	}),

	/**
	 * Experimental configuration - all features enabled
	 * Use case: Testing, development
	 */
	experimental: (): FeatureFlags => ({
		retrieval: {
			vectorSearch: true,
			bm25: true,
			reranking: true,
			contextWindow: true,
			deduplication: true,
		},
		inference: {
			knowledgeGraph: true,
			multiQuery: true,
			fewShot: true,
			queryAnalysis: true,
		},
		generation: {
			sequentialThinking: true,
			agentMode: true, // Experimental
			streaming: true,
		},
		ingestion: {
			visionAI: false, // Keep disabled until implemented
			audio: true,
			youtube: true,
			semanticChunking: true,
			hierarchicalChunking: true,
		},
	}),
};

// Global instance
let currentFlags: FeatureFlags = FeaturePresets.balanced();
let isInitialized = false;

/**
 * Initialize feature flags from environment or use default
 */
export function initializeFeatureFlags(
	preset: keyof typeof FeaturePresets = "balanced",
): FeatureFlags {
	if (isInitialized) {
		logger.warn("Feature flags already initialized, returning current config");
		return currentFlags;
	}

	// Check for environment override
	const envPreset = process.env.FEATURE_PRESET as keyof typeof FeaturePresets;
	const effectivePreset = envPreset && FeaturePresets[envPreset] ? envPreset : preset;

	currentFlags = FeaturePresets[effectivePreset]();
	isInitialized = true;

	// Log enabled features
	logger.info(
		{
			preset: effectivePreset,
			retrieval: Object.entries(currentFlags.retrieval)
				.filter(([, v]) => v)
				.map(([k]) => k),
			inference: Object.entries(currentFlags.inference)
				.filter(([, v]) => v)
				.map(([k]) => k),
			generation: Object.entries(currentFlags.generation)
				.filter(([, v]) => v)
				.map(([k]) => k),
		},
		"Feature flags initialized",
	);

	return currentFlags;
}

/**
 * Get current feature flags
 */
export function getFeatureFlags(): FeatureFlags {
	if (!isInitialized) {
		logger.warn("Feature flags not initialized, using default balanced preset");
		return initializeFeatureFlags("balanced");
	}
	return currentFlags;
}

/**
 * Update specific feature flags
 */
export function updateFeatureFlags(updates: Partial<FeatureFlags>): FeatureFlags {
	currentFlags = {
		retrieval: { ...currentFlags.retrieval, ...updates.retrieval },
		inference: { ...currentFlags.inference, ...updates.inference },
		generation: { ...currentFlags.generation, ...updates.generation },
		ingestion: { ...currentFlags.ingestion, ...updates.ingestion },
	};

	logger.info({ updates }, "Feature flags updated");
	return currentFlags;
}

/**
 * Check if a specific feature is enabled
 */
export function isEnabled(category: keyof FeatureFlags, feature: string): boolean {
	const flags = getFeatureFlags();
	const categoryFlags = flags[category] as unknown as Record<string, boolean>;
	return categoryFlags?.[feature] ?? false;
}

/**
 * Reset feature flags (useful for testing)
 */
export function resetFeatureFlags(): void {
	isInitialized = false;
	currentFlags = FeaturePresets.balanced();
}

/**
 * Log current feature configuration
 */
export function logFeatureConfiguration(): void {
	const flags = getFeatureFlags();

	logger.info("=== Feature Flags Configuration ===");
	logger.info("Retrieval Features:");
	Object.entries(flags.retrieval).forEach(([k, v]) => {
		logger.info(`  ${k}: ${v ? "✅ ENABLED" : "❌ disabled"}`);
	});

	logger.info("Inference Features:");
	Object.entries(flags.inference).forEach(([k, v]) => {
		logger.info(`  ${k}: ${v ? "✅ ENABLED" : "❌ disabled"}`);
	});

	logger.info("Generation Features:");
	Object.entries(flags.generation).forEach(([k, v]) => {
		logger.info(`  ${k}: ${v ? "✅ ENABLED" : "❌ disabled"}`);
	});

	logger.info("Ingestion Features:");
	Object.entries(flags.ingestion).forEach(([k, v]) => {
		logger.info(`  ${k}: ${v ? "✅ ENABLED" : "❌ disabled"}`);
	});
	logger.info("====================================");
}
