/**
 * Langfuse Integration - Observabilidad para LLM
 *
 * Proporciona tracing, métricas y análisis de costos para todas las
 * interacciones con LLM en el sistema.
 *
 * Características:
 * - Tracing automático de queries y respuestas
 * - Tracking de costos y tokens
 * - Métricas de latencia
 * - Detección de anomalías
 * - Integración con LangGraph
 */

import type { QueryState } from "@/core/langgraph/state";
import { Langfuse } from "langfuse";

// Singleton instance
let langfuseInstance: Langfuse | null = null;

/**
 * Obtener instancia de Langfuse (singleton)
 */
export function getLangfuse(): Langfuse {
	if (!langfuseInstance) {
		const publicKey = process.env.LANGFUSE_PUBLIC_KEY;
		const secretKey = process.env.LANGFUSE_SECRET_KEY;
		const baseUrl = process.env.LANGFUSE_BASE_URL || "https://cloud.langfuse.com";

		if (!publicKey || !secretKey) {
			console.warn(
				"[Langfuse] Keys not configured. Set LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY",
			);
		}

		langfuseInstance = new Langfuse({
			publicKey: publicKey || "",
			secretKey: secretKey || "",
			baseUrl,
			flushInterval: 10000, // Flush cada 10 segundos
			requestTimeout: 10000,
		});
	}

	return langfuseInstance;
}

/**
 * Verificar si Langfuse está configurado
 */
export function isLangfuseConfigured(): boolean {
	return !!process.env.LANGFUSE_PUBLIC_KEY && !!process.env.LANGFUSE_SECRET_KEY;
}

/**
 * Crear un trace para una query
 */
export function createQueryTrace(query: string, metadata?: Record<string, unknown>) {
	if (!isLangfuseConfigured()) {
		return null;
	}

	const langfuse = getLangfuse();

	return langfuse.trace({
		name: "query_execution",
		input: query,
		metadata: {
			project: "robotin-rag",
			environment: process.env.NODE_ENV || "development",
			...metadata,
		},
		tags: ["rag", "query"],
	});
}

/**
 * Crear un span para un paso del reasoning
 */
export function createReasoningSpan(
	traceId: string,
	stepName: string,
	input: unknown,
	metadata?: Record<string, unknown>,
) {
	if (!isLangfuseConfigured()) {
		return null;
	}

	const langfuse = getLangfuse();

	return langfuse.span({
		traceId,
		name: stepName,
		input,
		metadata: {
			stepType: "reasoning",
			...metadata,
		},
	});
}

/**
 * Registrar una generación de LLM
 */
export function createLLMGeneration(
	traceId: string,
	params: {
		name: string;
		model: string;
		input: unknown;
		output: string;
		usage?: {
			inputTokens?: number;
			outputTokens?: number;
			totalTokens?: number;
		};
		metadata?: Record<string, unknown>;
		startTime?: Date;
		endTime?: Date;
	},
) {
	if (!isLangfuseConfigured()) {
		return null;
	}

	const langfuse = getLangfuse();

	return langfuse.generation({
		traceId,
		name: params.name,
		model: params.model,
		input: params.input,
		output: params.output,
		usage: params.usage,
		metadata: params.metadata,
		startTime: params.startTime,
		endTime: params.endTime,
	});
}

/**
 * Registrar un evento de retrieval
 */
export function createRetrievalEvent(
	traceId: string,
	params: {
		query: string;
		resultsCount: number;
		sources: Array<{ id: string; relevance: number; documentName: string }>;
		latencyMs: number;
	},
) {
	if (!isLangfuseConfigured()) {
		return null;
	}

	const langfuse = getLangfuse();

	return langfuse.event({
		traceId,
		name: "document_retrieval",
		input: params.query,
		output: {
			count: params.resultsCount,
			sources: params.sources.map((s) => ({
				id: s.id,
				relevance: s.relevance,
				document: s.documentName,
			})),
		},
		metadata: {
			latencyMs: params.latencyMs,
			topRelevance:
				params.sources.length > 0 ? Math.max(...params.sources.map((s) => s.relevance)) : 0,
		},
	});
}

/**
 * Score/Evaluación de una respuesta
 */
export function scoreResponse(traceId: string, name: string, value: number, comment?: string) {
	if (!isLangfuseConfigured()) {
		return null;
	}

	const langfuse = getLangfuse();

	return langfuse.score({
		traceId,
		name,
		value,
		comment,
	});
}

/**
 * Clase wrapper para tracing completo de queries
 */
export class QueryTracer {
	private trace: ReturnType<typeof createQueryTrace>;
	private spans: Map<string, ReturnType<typeof createReasoningSpan>> = new Map();
	private startTime: number;

	constructor(query: string, metadata?: Record<string, unknown>) {
		this.trace = createQueryTrace(query, metadata);
		this.startTime = Date.now();
	}

	/**
	 * Iniciar un span para un paso
	 */
	startStep(stepName: string, input?: unknown) {
		if (!this.trace) return null;

		const span = createReasoningSpan(this.trace.id, stepName, input);
		if (span) {
			this.spans.set(stepName, span);
		}
		return span;
	}

	/**
	 * Finalizar un span
	 */
	endStep(stepName: string, output?: unknown, metadata?: Record<string, unknown>) {
		const span = this.spans.get(stepName);
		if (span) {
			span.end({
				output,
				metadata,
			});
			this.spans.delete(stepName);
		}
	}

	/**
	 * Registrar generación de LLM
	 */
	logLLMGeneration(params: Parameters<typeof createLLMGeneration>[1]) {
		if (!this.trace) return null;
		return createLLMGeneration(this.trace.id, params);
	}

	/**
	 * Registrar evento de retrieval
	 */
	logRetrieval(params: Parameters<typeof createRetrievalEvent>[1]) {
		if (!this.trace) return null;
		return createRetrievalEvent(this.trace.id, params);
	}

	/**
	 * Añadir score/evaluación
	 */
	addScore(name: string, value: number, comment?: string) {
		if (!this.trace) return null;
		return scoreResponse(this.trace.id, name, value, comment);
	}

	/**
	 * Finalizar el trace completo
	 */
	finish(output: string, metadata?: Record<string, unknown>) {
		if (this.trace) {
			// Cerrar spans abiertos
			for (const [name, span] of this.spans) {
				span.end();
			}
			this.spans.clear();

			this.trace.update({
				output,
				metadata: {
					...metadata,
					totalDurationMs: Date.now() - this.startTime,
				},
			});
		}
	}

	/**
	 * Obtener ID del trace
	 */
	getTraceId(): string | null {
		return this.trace?.id || null;
	}
}

/**
 * Decorator para tracing automático de funciones
 */
export function traced<T extends (...args: unknown[]) => unknown>(
	name: string,
	metadata?: Record<string, unknown>,
) {
	return (target: unknown, propertyKey: string, descriptor: PropertyDescriptor) => {
		const originalMethod = descriptor.value;

		descriptor.value = async function (...args: unknown[]) {
			if (!isLangfuseConfigured()) {
				return originalMethod.apply(this, args);
			}

			const langfuse = getLangfuse();
			const span = langfuse.span({
				name: name || propertyKey,
				input: args,
				metadata,
			});

			try {
				const result = await originalMethod.apply(this, args);
				span.end({ output: result });
				return result;
			} catch (error) {
				span.end({
					output: error,
					metadata: { error: true },
				});
				throw error;
			}
		};

		return descriptor;
	};
}

/**
 * Flush manual de eventos pendientes
 * Útil antes de cerrar la aplicación
 */
export async function flushLangfuse(): Promise<void> {
	if (langfuseInstance) {
		await langfuseInstance.flushAsync();
		console.log("[Langfuse] Events flushed");
	}
}

/**
 * Shutdown graceful de Langfuse
 */
export async function shutdownLangfuse(): Promise<void> {
	if (langfuseInstance) {
		await flushLangfuse();
		await langfuseInstance.shutdownAsync();
		langfuseInstance = null;
		console.log("[Langfuse] Shutdown complete");
	}
}
