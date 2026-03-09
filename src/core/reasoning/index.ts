/**
 * Reasoning Module
 *
 * Sistemas de razonamiento avanzado para RoboRAG.
 *
 * ## Sequential Reasoner
 * Proceso de razonamiento paso a paso para queries complejas.
 * Reduce alucinaciones mediante análisis estructurado:
 * - RETRIEVE: Búsqueda amplia inicial
 * - ANALYZE: Identificar gaps de información
 * - SYNTHESIZE: Conectar piezas de información
 * - VERIFY: Validar coherencia
 *
 * ## Configuración de Visibilidad
 * El reasoning puede configurarse como:
 * - 'visible': Mostrar pasos al usuario (debug/educación)
 * - 'hidden': Solo resultado final (producción, default)
 * - 'on_demand': Disponible bajo demanda (toggle UI)
 *
 * ## Uso
 * ```typescript
 * import { getQueryEngine } from '@/core/query/query-engine';
 *
 * const engine = getQueryEngine();
 * const result = await engine.query(
 *   "¿Por qué el servicio X usa el patrón Y?",
 *   {
 *     reasoningVisibility: 'visible', // Ver el proceso
 *     forceSequentialThinking: false  // Auto-detectar complejidad
 *   }
 * );
 *
 * // El resultado incluye reasoning si visibility != 'hidden'
 * if (result.reasoning) {
 *   console.log('Pasos:', result.reasoning.steps);
 * }
 * ```
 *
 * @module Reasoning
 * @since 0.2.0
 */

export {
	SequentialReasoner,
	createSequentialReasoner,
	requiresSequentialThinking,
	formatReasoningForDisplay,
} from "./sequential-reasoner";

export type {
	ReasoningVisibility,
	ReasoningAction,
	ReasoningStep,
	SequentialReasoningResult,
	ReasoningOptions,
} from "./sequential-reasoner";
