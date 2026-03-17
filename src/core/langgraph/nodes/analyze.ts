/**
 * Analyze Node - Nodo de análisis de la query
 *
 * Analiza la intención de la query y determina si es necesario
 * más contexto o refinement.
 */

import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { ChatOpenAI } from "@langchain/openai";
import type { QueryState, ReasoningStep } from "../state";

export interface AnalyzeOutput {
	intent: string;
	keywords: string[];
	needsMoreContext: boolean;
	reasoningSteps: ReasoningStep[];
	currentStep: number;
}

/**
 * Nodo de análisis para LangGraph
 */
export async function analyzeNode(state: QueryState): Promise<Partial<QueryState>> {
	const { query, sources, currentStep } = state;

	console.log("[LangGraph] Analyzing query intent");

	try {
		// Análisis simple basado en keywords
		const keywords = query
			.toLowerCase()
			.split(/\s+/)
			.filter((word) => word.length > 3)
			.filter(
				(word) =>
					![
						"what",
						"when",
						"where",
						"which",
						"how",
						"does",
						"this",
						"that",
						"with",
						"from",
						"have",
					].includes(word),
			);

		// Determinar intent
		let intent = "general";
		if (query.toLowerCase().includes("compare")) intent = "comparison";
		else if (query.toLowerCase().includes("why")) intent = "causal";
		else if (query.toLowerCase().includes("how")) intent = "procedural";
		else if (query.toLowerCase().includes("what is") || query.toLowerCase().includes("define"))
			intent = "definition";

		// Crear reasoning step
		const reasoningStep: ReasoningStep = {
			stepNumber: currentStep + 1,
			action: "analyze",
			thought:
				`Analyzed query intent: ${intent}. Found ${sources.length} relevant sources. ` +
				`Average relevance: ${
					sources.length > 0
						? (sources.reduce((sum, s) => sum + s.relevance, 0) / sources.length).toFixed(2)
						: 0
				}.`,
			confidence:
				sources.length > 0
					? Math.min(
							sources.reduce((max, s) => Math.max(max, s.relevance), 0),
							0.9,
						)
					: 0.3,
			sources: sources.slice(0, 3),
			timestamp: Date.now(),
		};

		// Determinar si necesitamos más contexto
		const needsMoreContext =
			sources.length < 3 ||
			(sources.length > 0 && Math.max(...sources.map((s) => s.relevance)) < 0.6);

		console.log(`[LangGraph] Intent: ${intent}, Needs more context: ${needsMoreContext}`);

		return {
			intent,
			keywords,
			needsMoreContext,
			reasoningSteps: [reasoningStep],
			currentStep: currentStep + 1,
		};
	} catch (error) {
		console.error("[LangGraph] Analysis error:", error);
		return {
			intent: "general",
			keywords: [],
			needsMoreContext: true,
			error: error instanceof Error ? error.message : "Analysis failed",
		};
	}
}
