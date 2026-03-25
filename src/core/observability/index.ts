/**
 * Observability Module - Exportaciones principales
 *
 * Integración con Langfuse para observabilidad de LLM
 */

export {
	// Core
	getLangfuse,
	isLangfuseConfigured,
	flushLangfuse,
	shutdownLangfuse,
	// Tracing
	createQueryTrace,
	createReasoningSpan,
	createLLMGeneration,
	createRetrievalEvent,
	scoreResponse,
	QueryTracer,
	traced,
} from "./langfuse";

// Re-exportar para conveniencia
export { Langfuse } from "langfuse";
