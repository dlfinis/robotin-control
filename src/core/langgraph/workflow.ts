/**
 * LlamaIndex Workflow Integration
 *
 * Alternativa al grafo de LangGraph usando LlamaIndex Workflows.
 * Útil si el proyecto ya usa LlamaIndex extensivamente.
 */

import { hybridChunkSearch } from "@/core/embeddings/chunk-embedder";
import { getLLMService } from "@/core/llm/llm.service";
import { StartEvent, StopEvent, Workflow, step } from "@llamaindex/workflow";
import type { QueryState, ReasoningStep, Source } from "./state";
import { createInitialState } from "./state";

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

/**
 * Workflow de Query usando LlamaIndex
 *
 * Similar al grafo de LangGraph pero usando la sintaxis de LlamaIndex
 */
export class QueryWorkflow extends Workflow {
	@step()
	async retrieve(event: QueryEvent): Promise<RetrievedEvent> {
		const { query, projectId } = event.data;

		console.log(`[LlamaIndex Workflow] Retrieving for: ${query}`);

		const results = await hybridChunkSearch(query, projectId, {
			topK: 10,
			minEmbeddingSimilarity: 0.25,
		});

		const sources: Source[] = results.map((r, i) => ({
			id: r.id || `chunk-${i}`,
			content: r.content,
			documentId: r.docId || "unknown",
			documentName: r.docName || "Unknown",
			relevance: r.relevance,
		}));

		const needsMoreContext =
			sources.length < 3 || Math.max(...sources.map((s) => s.relevance)) < 0.5;

		return new RetrievedEvent(sources, needsMoreContext);
	}

	@step()
	async analyze(event: RetrievedEvent, ctx: QueryEvent): Promise<AnalyzedEvent> {
		const { sources } = event;
		const { query } = ctx.data;

		console.log(`[LlamaIndex Workflow] Analyzing ${sources.length} sources`);

		// Análisis simple de intención
		let intent = "general";
		if (query.toLowerCase().includes("compare")) intent = "comparison";
		else if (query.toLowerCase().includes("why")) intent = "causal";

		const avgRelevance =
			sources.length > 0 ? sources.reduce((sum, s) => sum + s.relevance, 0) / sources.length : 0;

		return new AnalyzedEvent(intent, avgRelevance);
	}

	@step()
	async synthesize(
		event: AnalyzedEvent,
		ctx: QueryEvent,
		retrieved: RetrievedEvent,
	): Promise<SynthesizedEvent> {
		const { intent, confidence } = event;
		const { query } = ctx.data;
		const { sources } = retrieved;

		console.log("[LlamaIndex Workflow] Synthesizing response");

		if (sources.length === 0) {
			return new SynthesizedEvent("I don't have enough information to answer.", 0, [
				{
					stepNumber: 1,
					action: "synthesize",
					thought: "No sources found",
					confidence: 0,
					sources: [],
					timestamp: Date.now(),
				},
			]);
		}

		// Generar respuesta con LLM
		const llm = await getLLMService();
		const context = sources
			.map((s, i) => `[${i + 1}] ${s.documentName}: ${s.content.substring(0, 300)}...`)
			.join("\n\n");

		const prompt = `Context:\n${context}\n\nQuestion: ${query}\n\nAnswer:`;

		const response = await llm.generate(prompt, {
			temperature: 0,
			maxTokens: 1024,
		});

		const reasoningSteps: ReasoningStep[] = [
			{
				stepNumber: 1,
				action: "retrieve",
				thought: `Retrieved ${sources.length} sources`,
				confidence,
				sources: sources.slice(0, 3),
				timestamp: Date.now(),
			},
			{
				stepNumber: 2,
				action: "synthesize",
				thought: `Synthesized answer with intent: ${intent}`,
				confidence: Math.min(confidence * 1.2, 0.95),
				sources: sources.slice(0, 3),
				timestamp: Date.now(),
			},
		];

		return new SynthesizedEvent(response.content, Math.min(confidence * 1.2, 0.95), reasoningSteps);
	}

	@step()
	async respond(event: SynthesizedEvent, retrieved: RetrievedEvent): Promise<ResponseEvent> {
		const { answer, confidence, reasoningSteps } = event;
		const { sources } = retrieved;

		return new ResponseEvent({
			answer,
			confidence,
			sources,
			reasoningSteps,
		});
	}
}

/**
 * Ejecutar workflow de forma simple
 */
export async function executeWorkflow(
	query: string,
	projectId: string,
): Promise<{
	answer: string;
	confidence: number;
	sources: Array<{ id: string; documentName: string; relevance: number }>;
	reasoningSteps: Array<{ action: string; thought: string; confidence: number }>;
}> {
	const workflow = new QueryWorkflow();

	const result = await workflow.run(new QueryEvent({ query, projectId }));

	return {
		answer: result.data.answer,
		confidence: result.data.confidence,
		sources: result.data.sources.map((s) => ({
			id: s.id,
			documentName: s.documentName,
			relevance: s.relevance,
		})),
		reasoningSteps: result.data.reasoningSteps.map((r) => ({
			action: r.action,
			thought: r.thought,
			confidence: r.confidence,
		})),
	};
}
