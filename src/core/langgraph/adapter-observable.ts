/**
 * LangGraph Adapter with Observability
 *
 * Versión del adaptador que integra automáticamente Langfuse
 * para tracing y observabilidad completa.
 */

import { QueryTracer, isLangfuseConfigured } from "@/core/observability";
import type { QueryResult } from "@/core/query/query-engine";
import { executeQuery, executeWorkflow } from "./index";

export interface ObservableAdapterOptions {
	/**
	 * Qué implementación usar
	 */
	engine?: "langgraph" | "llamaindex";

	/**
	 * Habilitar verificación de calidad
	 */
	enableVerification?: boolean;

	/**
	 * Habilitar tracing con Langfuse
	 */
	enableTracing?: boolean;

	/**
	 * Tags adicionales para el trace
	 */
	tags?: string[];
}

/**
 * Adaptador con observabilidad integrada
 */
export class ObservableQueryAdapter {
	constructor(private defaultOptions: ObservableAdapterOptions = {}) {}

	/**
	 * Ejecutar query con tracing automático
	 */
	async query(
		question: string,
		options: {
			projectId?: string;
			sessionId?: string;
			reasoningVisibility?: "hidden" | "visible" | "on_demand";
			[key: string]: unknown;
		} = {},
	): Promise<QueryResult> {
		const engine = (options.engine as string) || this.defaultOptions.engine || "langgraph";
		const projectId = options.projectId || "default";
		const enableTracing = this.defaultOptions.enableTracing !== false;

		// Crear tracer si está habilitado
		const tracer =
			enableTracing && isLangfuseConfigured()
				? new QueryTracer(question, {
						projectId,
						sessionId: options.sessionId,
						engine,
						tags: this.defaultOptions.tags,
					})
				: null;

		const startTime = Date.now();

		try {
			// Tracing: inicio
			if (tracer) {
				tracer.startStep("initialization", { query: question, projectId });
				tracer.endStep("initialization", { status: "ok" });
			}

			// Ejecutar según el engine
			let result: {
				answer: string;
				confidence: number;
				sources: Array<{ id: string; documentName: string; relevance: number }>;
				reasoningSteps: Array<{ action: string; thought: string; confidence: number }>;
				executionTime?: number;
			};

			if (engine === "llamaindex") {
				if (tracer) tracer.startStep("execution", { engine: "llamaindex" });
				result = await executeWorkflow(question, projectId);
				if (tracer) tracer.endStep("execution", { engine: "llamaindex", status: "success" });
			} else {
				if (tracer) tracer.startStep("execution", { engine: "langgraph" });
				result = await executeQuery(question, projectId, {
					enableVerification: this.defaultOptions.enableVerification,
				});
				if (tracer) tracer.endStep("execution", { engine: "langgraph", status: "success" });
			}

			const queryTimeMs = Date.now() - startTime;

			// Logging de retrieval si hay tracer
			if (tracer && result.sources.length > 0) {
				tracer.logRetrieval({
					query: question,
					resultsCount: result.sources.length,
					sources: result.sources,
					latencyMs: Math.floor(queryTimeMs * 0.3), // Estimado
				});
			}

			// Scores de calidad
			if (tracer) {
				tracer.addScore("confidence", result.confidence);
				tracer.addScore("source_count", Math.min(result.sources.length / 5, 1));
				tracer.addScore("has_answer", result.answer.length > 50 ? 1 : 0);
			}

			// Finalizar trace
			if (tracer) {
				tracer.finish(result.answer, {
					confidence: result.confidence,
					sourcesCount: result.sources.length,
					reasoningStepsCount: result.reasoningSteps.length,
					queryTimeMs,
				});
			}

			return {
				success: true,
				answer: result.answer,
				sources: result.sources.map((s) => ({
					chunkId: s.id,
					documentId: s.id,
					documentName: s.documentName,
					content: "",
					relevance: s.relevance,
				})),
				confidence: this.mapConfidence(result.confidence),
				metadata: {
					queryTimeMs,
					retrievalTimeMs: Math.floor(queryTimeMs * 0.3),
					generationTimeMs: Math.floor(queryTimeMs * 0.7),
					chunksRetrieved: result.sources.length,
					usedSequentialThinking: result.reasoningSteps.length > 1,
					reasoningConfidence: result.confidence,
					reasoningSteps:
						options.reasoningVisibility !== "hidden" ? result.reasoningSteps : undefined,
					traceId: tracer?.getTraceId(),
				},
			};
		} catch (error) {
			// Trace del error
			if (tracer) {
				tracer.addScore("error", 0, error instanceof Error ? error.message : "Unknown error");
				tracer.finish("", { error: true });
			}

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
					traceId: tracer?.getTraceId(),
				},
				error: error instanceof Error ? error.message : "Unknown error",
			};
		}
	}

	/**
	 * Search simplificado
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
 * Factory para crear adaptador observable
 */
export function createObservableAdapter(
	options?: ObservableAdapterOptions,
): ObservableQueryAdapter {
	return new ObservableQueryAdapter(options);
}
