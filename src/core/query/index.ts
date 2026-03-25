// Query Engine exports
export {
	QueryEngine,
	getQueryEngine,
	resetQueryEngine,
	createQueryEngine,
} from "./query-engine";
export type {
	QueryOptions,
	QueryResult,
	ReasoningVisibility,
} from "./query-engine";

// Dependency Injection Query Engine (SOLID Architecture)
export {
	QueryEngineDI,
	createQueryEngineDI,
} from "./query-engine-di";
export type { QueryEngineDIDependencies } from "./query-engine-di";

export { QueryAnalyzer, getQueryAnalyzer } from "./query-analyzer";
export type { QueryIntent, AnalyzedQuery } from "./query-analyzer";

export { RetrievalService, getRetrievalService } from "./retrieval.service";
export type { RetrievedChunk, RetrievalOptions } from "./retrieval.service";

export { PromptBuilder, getPromptBuilder } from "./prompt-builder";
export type { ResponseFormat, BuiltPrompt } from "./prompt-builder";

export { ResponseProcessor, getResponseProcessor } from "./response-processor";
export type {
	ProcessedResponse,
	SourceCitation,
	ConfidenceLevel,
	ResponseMetadata,
} from "./response-processor";

// Re-exportar tipos de reasoning para conveniencia
export type {
	SequentialReasoningResult,
	ReasoningStep,
	ReasoningAction,
} from "../reasoning/sequential-reasoner";

// LangGraph.js Integration
// Note: Import directly from @/core/langgraph for LangGraph functionality
// export { createLangGraphAdapter } from "@/core/langgraph/adapter";
// Re-exporting from here causes circular dependency issues with Bun
export type {
	QueryState,
	Source as LangGraphSource,
	ReasoningStep as LangGraphReasoningStep,
} from "../langgraph";
