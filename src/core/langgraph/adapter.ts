/**
 * LangGraph Adapter
 *
 * Adaptador que permite usar el nuevo QueryEngine basado en LangGraph
 * manteniendo compatibilidad con la API existente.
 *
 * Esto permite migrar gradualmente sin romper el código existente.
 */

import type { QueryResult } from "@/core/query/query-engine";
import { executeQuery } from "./query-graph";
import { executeWorkflow } from "./workflow";

export interface AdapterOptions {
	/**
	 * Qué implementación usar
	 * - "langgraph": Usa LangGraph.js (recomendado para complejos)
	 * - "llamaindex": Usa LlamaIndex Workflows (recomendado si ya usas LlamaIndex)
	 * - "legacy": Usa la implementación anterior
	 */
	engine?: "langgraph" | "llamaindex" | "legacy";

	/**
	 * Habilitar verificación de calidad
	 */
	enableVerification?: boolean;

	/**
	 * Número máximo de iteraciones de expansión
	 */
	maxIterations?: number;
}

/**
 * Adaptador compatible con la interfaz existente
 */
export class LangGraphQueryAdapter {
	constructor(private defaultOptions: AdapterOptions = {}) {}

	/**
	 * Ejecutar query manteniendo compatibilidad con QueryResult
	 */
	async query(
		question: string,
		options: {
			projectId?: string;
			reasoningVisibility?: "hidden" | "visible" | "on_demand";
			[key: string]: unknown;
		} = {},
	): Promise<QueryResult> {
		const engine = (options.engine as string) || this.defaultOptions.engine || "langgraph";
		const projectId = options.projectId || "default";

		const startTime = Date.now();

		try {
			let result: {
				answer: string;
				confidence: number;
				sources: Array<{ id: string; documentName: string; relevance: number }>;
				reasoningSteps: Array<{ action: string; thought: string; confidence: number }>;
				executionTime?: number;
			};

			if (engine === "llamaindex") {
				// Usar LlamaIndex Workflows
				result = await executeWorkflow(question, projectId);
			} else {
				// Usar LangGraph por defecto
				result = await executeQuery(question, projectId, {
					enableVerification: this.defaultOptions.enableVerification,
					maxIterations: this.defaultOptions.maxIterations,
				});
			}

			const queryTimeMs = Date.now() - startTime;

			// Mapear al formato QueryResult existente
			return {
				success: true,
				answer: result.answer,
				sources: result.sources.map((s) => ({
					chunkId: s.id,
					documentId: s.id, // Simplificado
					documentName: s.documentName,
					content: "", // No incluimos contenido completo en respuesta
					relevance: s.relevance,
				})),
				confidence: this.mapConfidence(result.confidence),
				metadata: {
					queryTimeMs,
					retrievalTimeMs: Math.floor(queryTimeMs * 0.3), // Estimado
					generationTimeMs: Math.floor(queryTimeMs * 0.7), // Estimado
					chunksRetrieved: result.sources.length,
					usedSequentialThinking: result.reasoningSteps.length > 1,
					reasoningConfidence: result.confidence,
					reasoningSteps:
						options.reasoningVisibility !== "hidden" ? result.reasoningSteps : undefined,
				},
			};
		} catch (error) {
			return {
				success: false,
				answer: "",
				sources: [],
				confidence: "insufficient",
				metadata: {
					queryTimeMs: Date.now() - startTime,
					retrievalTimeMs: 0,
					generationTimeMs: 0,
					chunksRetrieved: 0,
				},
				error: error instanceof Error ? error.message : "Unknown error",
			};
		}
	}

	/**
	 * Search simplificado (sin LLM generation)
	 */
	async search(
		question: string,
		projectId?: string,
		limit = 5,
	): Promise<
		Array<{
			id: string;
			content: string;
			documentId: string;
			documentName: string;
			score: number;
		}>
	> {
		// Importar directamente desde embeddings
		const { hybridChunkSearch } = await import("@/core/embeddings/chunk-embedder");

		const results = await hybridChunkSearch(question, projectId || "default", {
			topK: limit,
			minEmbeddingSimilarity: 0.25,
		});

		return results.map((r) => ({
			id: r.id || "",
			content: r.content,
			documentId: r.docId || "",
			documentName: r.docName || "",
			score: r.relevance,
		}));
	}

	/**
	 * Verificar si está listo
	 */
	async isReady(): Promise<boolean> {
		try {
			// Verificar que podemos hacer una query simple
			await this.query("test", { projectId: "test" });
			return true;
		} catch {
			return false;
		}
	}

	/**
	 * Mapear confianza numérica a categorías
	 */
	private mapConfidence(numericConfidence: number): "high" | "medium" | "low" | "insufficient" {
		if (numericConfidence >= 0.8) return "high";
		if (numericConfidence >= 0.6) return "medium";
		if (numericConfidence >= 0.4) return "low";
		return "insufficient";
	}
}

/**
 * Factory function para crear el adaptador
 */
export function createLangGraphAdapter(options?: AdapterOptions): LangGraphQueryAdapter {
	return new LangGraphQueryAdapter(options);
}

/**
 * Helper para comparar resultados entre engines
 * Útil para validación durante migración
 */
export async function compareEngines(
	query: string,
	projectId: string,
): Promise<{
	langgraph: Awaited<ReturnType<typeof executeQuery>>;
	llamaindex: Awaited<ReturnType<typeof executeWorkflow>>;
}> {
	const [langgraphResult, llamaindexResult] = await Promise.all([
		executeQuery(query, projectId),
		executeWorkflow(query, projectId),
	]);

	return {
		langgraph: langgraphResult,
		llamaindex: llamaindexResult,
	};
}
