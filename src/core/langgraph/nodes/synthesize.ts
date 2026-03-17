/**
 * Synthesize Node - Nodo de síntesis de respuesta
 *
 * Genera la respuesta final basada en los sources recuperados.
 * Integra con el LLM existente.
 */

import { getLLMService } from "@/core/llm/llm.service";
import type { QueryState, ReasoningStep } from "../state";

export interface SynthesizeOutput {
	answer: string;
	confidence: number;
	reasoningSteps: ReasoningStep[];
	currentStep: number;
}

/**
 * Construye el prompt para el LLM
 */
function buildPrompt(
	query: string,
	sources: Array<{ content: string; documentName: string; relevance: number }>,
): string {
	const context = sources
		.map(
			(s, i) =>
				`Source ${i + 1} [${s.documentName}] (relevance: ${(s.relevance * 100).toFixed(1)}%):\n${s.content}`,
		)
		.join("\n\n");

	return `You are a helpful assistant answering questions based on the provided context.

Context:
${context}

User Question: ${query}

Instructions:
- Answer based ONLY on the provided context
- If the context doesn't contain enough information, say so clearly
- Cite sources using [1], [2], etc.
- Be concise but complete

Answer:`;
}

/**
 * Nodo de síntesis para LangGraph
 */
export async function synthesizeNode(state: QueryState): Promise<Partial<QueryState>> {
	const { query, sources, currentStep, reasoningSteps } = state;

	console.log(`[LangGraph] Synthesizing answer from ${sources.length} sources`);

	try {
		// Si no hay sources, retornar respuesta de "no sé"
		if (sources.length === 0) {
			const noInfoStep: ReasoningStep = {
				stepNumber: currentStep + 1,
				action: "synthesize",
				thought: "No relevant sources found. Cannot provide an answer.",
				confidence: 0,
				sources: [],
				partialConclusion: "Insufficient information to answer.",
				timestamp: Date.now(),
			};

			return {
				answer:
					"I don't have enough information to answer this question based on the available documents.",
				confidence: 0,
				reasoningSteps: [...reasoningSteps, noInfoStep],
				currentStep: currentStep + 1,
				endTime: Date.now(),
			};
		}

		// Usar el LLM service existente
		const llm = await getLLMService();
		const prompt = buildPrompt(query, sources);

		const response = await llm.generate(prompt, {
			temperature: 0,
			maxTokens: 1024,
		});

		const answer = response.content;

		// Calcular confianza basada en relevance de sources
		const avgRelevance = sources.reduce((sum, s) => sum + s.relevance, 0) / sources.length;
		const confidence = Math.min(avgRelevance * 1.2, 0.95); // Cap at 0.95

		// Crear reasoning step
		const synthesisStep: ReasoningStep = {
			stepNumber: currentStep + 1,
			action: "synthesize",
			thought:
				`Synthesized answer from ${sources.length} sources. ` +
				`Used sources: ${sources.map((s) => s.documentName).join(", ")}.`,
			confidence,
			sources: sources.slice(0, 3),
			partialConclusion: `${answer.substring(0, 200)}...`,
			timestamp: Date.now(),
		};

		console.log(`[LangGraph] Synthesized answer with confidence: ${confidence.toFixed(2)}`);

		return {
			answer,
			confidence,
			reasoningSteps: [...reasoningSteps, synthesisStep],
			currentStep: currentStep + 1,
			endTime: Date.now(),
		};
	} catch (error) {
		console.error("[LangGraph] Synthesis error:", error);
		return {
			answer: "Sorry, I encountered an error generating the response.",
			confidence: 0,
			error: error instanceof Error ? error.message : "Synthesis failed",
			endTime: Date.now(),
		};
	}
}
