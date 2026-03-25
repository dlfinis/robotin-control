/**
 * LangGraph Integration - Exportaciones principales
 *
 * Este módulo proporciona dos alternativas para el procesamiento de queries:
 *
 * 1. LangGraph.js: Grafo basado en estados con conditional edges
 *    - Mejor para flujos complejos con ramificaciones
 *    - Human-in-the-loop nativo
 *    - Mejor integración con LangSmith
 *
 * 2. LlamaIndex Workflows: Workflow basado en pasos
 *    - Mejor si ya usas LlamaIndex
 *    - Sintaxis más simple con decorators
 *    - Integración con llama-deploy
 */

// LangGraph.js exports
export {
	createQueryGraph,
	createQueryGraphWithPersistence,
	executeQuery,
	createInitialState,
} from "./query-graph";

export { compareEngines } from "./adapter";

export type { QueryState } from "./query-graph";

// LlamaIndex Workflow exports
export {
	QueryWorkflow,
	executeWorkflow,
} from "./workflow";

// State types
export type {
	Source,
	ReasoningStep,
} from "./state";

// Nodes (para uso avanzado)
export {
	retrieveNode,
	analyzeNode,
	synthesizeNode,
	verifyNode,
} from "./nodes";

/**
 * Recomendación de uso:
 *
 * Para queries simples y si ya usas LlamaIndex:
 * ```typescript
 * import { executeWorkflow } from "@/core/langgraph";
 * const result = await executeWorkflow(query, projectId);
 * ```
 *
 * Para queries complejas con human-in-the-loop:
 * ```typescript
 * import { executeQuery } from "@/core/langgraph";
 * const result = await executeQuery(query, projectId, { enableVerification: true });
 * ```
 */
