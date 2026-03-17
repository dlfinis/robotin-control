/**
 * Query Graph - Grafo principal de procesamiento de queries
 *
 * Implementa el flujo de RAG usando LangGraph.js
 *
 * Flujo:
 *   START → retrieve → analyze → [needsMoreContext?] → expandQuery → retrieve
 *                              ↓ no
 *                        synthesize → verify → END
 *
 * Características:
 * - Conditional edges para expansión de query
 * - Parallel execution donde sea posible
 * - Human-in-the-loop support
 * - Persistence opcional
 */

import { END, START, StateGraph } from "@langchain/langgraph";
import { analyzeNode, retrieveNode, synthesizeNode, verifyNode } from "./nodes";
import type { QueryState } from "./state";
import { createInitialState, queryStateChannels } from "./state";

/**
 * Condición para determinar si necesitamos más contexto
 */
function shouldExpandQuery(state: QueryState): string {
	if (state.error) {
		return "error";
	}

	if (state.needsMoreContext && state.currentStep < 3) {
		console.log("[LangGraph] Need more context, expanding query");
		return "expand";
	}

	return "synthesize";
}

/**
 * Nodo de expansión de query (para queries complejas)
 */
async function expandQueryNode(state: QueryState): Promise<Partial<QueryState>> {
	const { query, keywords, currentStep } = state;

	// Expandir query con keywords adicionales
	const expandedQuery =
		keywords && keywords.length > 0 ? `${query} (related: ${keywords.join(", ")})` : query;

	console.log(`[LangGraph] Expanded query: ${expandedQuery}`);

	return {
		query: expandedQuery,
		needsMoreContext: false, // Reset flag
		currentStep: currentStep + 1,
	};
}

/**
 * Crea el grafo de procesamiento de queries
 */
export function createQueryGraph() {
	// Definir el grafo con estado tipado
	const workflow = new StateGraph<QueryState>({
		channels: queryStateChannels,
	});

	// Agregar nodos
	workflow
		.addNode("retrieve", retrieveNode)
		.addNode("analyze", analyzeNode)
		.addNode("expand_query", expandQueryNode)
		.addNode("synthesize", synthesizeNode)
		.addNode("verify", verifyNode);

	// Definir flujo
	workflow
		// Inicio → Retrieval
		.addEdge(START, "retrieve")

		// Retrieval → Analysis
		.addEdge("retrieve", "analyze")

		// Analysis → Decision (necesita más contexto?)
		.addConditionalEdges("analyze", shouldExpandQuery, {
			expand: "expand_query",
			synthesize: "synthesize",
			error: END,
		})

		// Expansión → Retrieval (loop)
		.addEdge("expand_query", "retrieve")

		// Synthesis → Verification
		.addEdge("synthesize", "verify")

		// Verification → End
		.addEdge("verify", END);

	return workflow.compile();
}

/**
 * Crea el grafo con checkpointing (para human-in-the-loop)
 */
export function createQueryGraphWithPersistence() {
	const graph = createQueryGraph();

	// En producción, configurar persistence con Redis/SQLite
	// graph.checkpointer = new SqliteSaver();

	return graph;
}

/**
 * Interfaz simplificada para ejecutar queries
 */
export async function executeQuery(
	query: string,
	projectId: string,
	options: {
		enableVerification?: boolean;
		maxIterations?: number;
	} = {},
): Promise<{
	answer: string;
	confidence: number;
	sources: Array<{ id: string; documentName: string; relevance: number }>;
	reasoningSteps: Array<{ action: string; thought: string; confidence: number }>;
	executionTime: number;
}> {
	const graph = createQueryGraph();
	const initialState = createInitialState(query, projectId);

	const startTime = Date.now();

	try {
		const finalState = await graph.invoke(initialState);

		return {
			answer: finalState.answer,
			confidence: finalState.confidence,
			sources: finalState.sources.map((s) => ({
				id: s.id,
				documentName: s.documentName,
				relevance: s.relevance,
			})),
			reasoningSteps: finalState.reasoningSteps.map((r) => ({
				action: r.action,
				thought: r.thought,
				confidence: r.confidence,
			})),
			executionTime: Date.now() - startTime,
		};
	} catch (error) {
		console.error("[LangGraph] Query execution failed:", error);
		throw error;
	}
}

export { createInitialState };
export type { QueryState };
