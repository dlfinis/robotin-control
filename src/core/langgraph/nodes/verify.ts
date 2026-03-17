/**
 * Verify Node - Nodo de verificación de calidad
 *
 * Verifica que la respuesta sea coherente y esté basada en los sources.
 * Este nodo es opcional y se usa para queries complejas.
 */

import type { QueryState, ReasoningStep } from "../state";

export interface VerifyOutput {
	answer: string;
	confidence: number;
	reasoningSteps: ReasoningStep[];
	currentStep: number;
}

/**
 * Nodo de verificación para LangGraph
 */
export async function verifyNode(state: QueryState): Promise<Partial<QueryState>> {
	const { answer, sources, confidence, currentStep, reasoningSteps } = state;

	console.log("[LangGraph] Verifying answer quality");

	try {
		// Verificación simple: ¿la respuesta menciona información no disponible?
		// En producción, esto podría usar un LLM para verificar

		const hasHallucinationIndicators = [
			"I don't have information",
			"not mentioned in",
			"not found in",
		].some((phrase) => answer.toLowerCase().includes(phrase.toLowerCase()));

		let adjustedConfidence = confidence;
		let verificationNote = "Answer verified.";

		if (hasHallucinationIndicators) {
			adjustedConfidence = Math.max(confidence * 0.8, 0.3);
			verificationNote = "Answer indicates insufficient information.";
		}

		// Verificar que las citas coincidan con sources disponibles
		const citationMatches = answer.match(/\[(\d+)\]/g);
		if (citationMatches) {
			const uniqueCitations = new Set(
				citationMatches.map((c) => Number.parseInt(c.replace(/[\[\]]/g, ""))),
			);
			const maxAvailable = sources.length;

			for (const citation of uniqueCitations) {
				if (citation > maxAvailable) {
					verificationNote += ` Warning: citation [${citation}] exceeds available sources.`;
					adjustedConfidence *= 0.9;
				}
			}
		}

		// Crear reasoning step
		const verifyStep: ReasoningStep = {
			stepNumber: currentStep + 1,
			action: "verify",
			thought: verificationNote,
			confidence: adjustedConfidence,
			sources: [],
			partialConclusion: `Verification complete. Final confidence: ${(adjustedConfidence * 100).toFixed(1)}%`,
			timestamp: Date.now(),
		};

		console.log(
			`[LangGraph] Verification complete. Adjusted confidence: ${adjustedConfidence.toFixed(2)}`,
		);

		return {
			confidence: adjustedConfidence,
			reasoningSteps: [...reasoningSteps, verifyStep],
			currentStep: currentStep + 1,
		};
	} catch (error) {
		console.error("[LangGraph] Verification error:", error);
		return {
			error: error instanceof Error ? error.message : "Verification failed",
		};
	}
}
