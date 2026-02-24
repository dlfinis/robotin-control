/**
 * Inference Level Settings
 * 
 * Configura el nivel de inferencia permitido para respuestas RAG:
 * - strict: Solo información explícita en documentos (sin inferencia)
 * - balanced: Inferencia de conceptos relacionados (default)
 * - creative: Permite síntesis e inferencia amplia
 */

export type InferenceLevel = 'strict' | 'balanced' | 'creative';

export interface InferenceSettings {
  level: InferenceLevel;
  // Umbrales de relevancia para cada nivel
  minChunkRelevance: number;      // Mínima relevancia de chunk para considerar
  minSimilarityThreshold: number; // Mínima similitud para modo project_knowledge
  // Pesos para estimateCoverage
  embeddingWeight: number;        // Peso de relevancia semántica (0-1)
  keywordWeight: number;          // Peso de coincidencia de keywords (0-1)
  // Prompt behavior
  allowInference: boolean;        // Permitir marcado de inferencias
  requireExplicitDefinitions: boolean; // Requerir definiciones explícitas
}

// Configuraciones predefinidas para cada nivel
export const INFERENCE_PRESETS: Record<InferenceLevel, InferenceSettings> = {
  strict: {
    level: 'strict',
    minChunkRelevance: 0.70,      // Solo chunks muy relevantes
    minSimilarityThreshold: 0.72,  // Threshold alto
    embeddingWeight: 0.6,
    keywordWeight: 0.4,
    allowInference: false,
    requireExplicitDefinitions: true,
  },
  balanced: {
    level: 'balanced',
    minChunkRelevance: 0.50,      // Chunks moderadamente relevantes
    minSimilarityThreshold: 0.60,  // Threshold medio
    embeddingWeight: 0.8,
    keywordWeight: 0.2,
    allowInference: true,
    requireExplicitDefinitions: false,
  },
  creative: {
    level: 'creative',
    minChunkRelevance: 0.30,      // Chunks con relevancia baja aceptada
    minSimilarityThreshold: 0.45,  // Threshold bajo
    embeddingWeight: 0.9,
    keywordWeight: 0.1,
    allowInference: true,
    requireExplicitDefinitions: false,
  },
};

// Settings globales (persistidas en memoria por ahora)
let globalInferenceLevel: InferenceLevel = 'balanced';
let globalCustomSettings: Partial<InferenceSettings> = {};

// Settings por sesión
const sessionInferenceSettings = new Map<string, {
  level: InferenceLevel;
  customSettings?: Partial<InferenceSettings>;
}>();

/**
 * Obtener settings efectivos para una sesión
 * Combina: defaults -> globales -> por sesión
 */
export function getInferenceSettings(sessionId?: string): InferenceSettings {
  const baseSettings = INFERENCE_PRESETS[globalInferenceLevel];
  
  // Aplicar overrides globales
  let settings = { ...baseSettings, ...globalCustomSettings };
  
  // Aplicar overrides de sesión si existe
  if (sessionId && sessionInferenceSettings.has(sessionId)) {
    const sessionConfig = sessionInferenceSettings.get(sessionId)!;
    const sessionBase = INFERENCE_PRESETS[sessionConfig.level];
    settings = { ...settings, ...sessionBase, ...sessionConfig.customSettings };
  }
  
  return settings;
}

/**
 * Establecer nivel de inferencia global
 */
export function setGlobalInferenceLevel(level: InferenceLevel): void {
  globalInferenceLevel = level;
  globalCustomSettings = {};
}

/**
 * Establecer settings globales personalizados
 */
export function setGlobalInferenceSettings(settings: Partial<InferenceSettings>): void {
  globalCustomSettings = settings;
}

/**
 * Establecer nivel de inferencia para una sesión
 */
export function setSessionInferenceLevel(
  sessionId: string, 
  level: InferenceLevel,
  customSettings?: Partial<InferenceSettings>
): void {
  sessionInferenceSettings.set(sessionId, { level, customSettings });
}

/**
 * Obtener nivel de inferencia de una sesión
 */
export function getSessionInferenceLevel(sessionId: string): InferenceLevel | null {
  return sessionInferenceSettings.get(sessionId)?.level || null;
}

/**
 * Limpiar settings de una sesión
 */
export function clearSessionInferenceSettings(sessionId: string): void {
  sessionInferenceSettings.delete(sessionId);
}

/**
 * Obtener el nivel global actual
 */
export function getGlobalInferenceLevel(): InferenceLevel {
  return globalInferenceLevel;
}

/**
 * Resetear todo a defaults
 */
export function resetInferenceSettings(): void {
  globalInferenceLevel = 'balanced';
  globalCustomSettings = {};
  sessionInferenceSettings.clear();
}
