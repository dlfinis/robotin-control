/**
 * LlamaIndex Workflow Integration
 *
 * Alternativa al grafo de LangGraph usando LlamaIndex Workflows.
 * Útil si el proyecto ya usa LlamaIndex extensivamente.
 *
 * 🚧 TEMPORARILY DISABLED - Waiting for LlamaIndex workflow API stabilization
 * The StartEvent/StopEvent exports are not available in current @llamaindex/workflow version.
 *
 * Use LangGraph adapter (adapter.ts) instead for workflow functionality.
 */

// import { hybridChunkSearch } from "@/core/embeddings/chunk-embedder";
// import { getLLMService } from "@/core/llm/llm.service";
// import { StartEvent, StopEvent, Workflow, step } from "@llamaindex/workflow";
// import type { QueryState, ReasoningStep, Source } from "./state";
// import { createInitialState } from "./state";

import { getLogger } from "@/utils/logger";

const logger = getLogger().child({ module: "LlamaIndexWorkflow" });

// Placeholder exports to maintain API compatibility
export class QueryWorkflow {
	constructor() {
		logger.warn("LlamaIndex Workflow is temporarily disabled. Use LangGraph adapter instead.");
	}
}

export async function executeWorkflow(
	query: string,
	projectId: string,
): Promise<{
	answer: string;
	confidence: number;
	sources: Array<{ id: string; documentName: string; relevance: number }>;
	reasoningSteps: Array<{ action: string; thought: string; confidence: number }>;
}> {
	logger.warn("LlamaIndex Workflow is temporarily disabled. Using fallback.");

	// Return fallback response
	return {
		answer: "Workflow temporarily disabled. Please use the standard query engine.",
		confidence: 0,
		sources: [],
		reasoningSteps: [],
	};
}

// TODO: Re-enable when @llamaindex/workflow exports stabilize
// Original implementation preserved below:
/*
// Eventos personalizados
class QueryEvent extends StartEvent<{ query: string; projectId: string }> {}

class RetrievedEvent {
  constructor(
    public sources: Source[],
    public needsMoreContext: boolean,
  ) {}
}

class AnalyzedEvent {
  constructor(
    public intent: string,
    public confidence: number,
  ) {}
}

class SynthesizedEvent {
  constructor(
    public answer: string,
    public confidence: number,
    public reasoningSteps: ReasoningStep[],
  ) {}
}

class ResponseEvent extends StopEvent<{
  answer: string;
  confidence: number;
  sources: Source[];
  reasoningSteps: ReasoningStep[];
}> {}

export class QueryWorkflow extends Workflow {
  @step()
  async retrieve(event: QueryEvent): Promise<RetrievedEvent> {
    const { query, projectId } = event.data;
    // ... implementation
  }
  
  // ... rest of implementation
}
*/
