/**
 * Retrieve Node - Nodo de recuperación de documentos
 *
 * Este nodo busca chunks relevantes basados en la query.
 * Integra con el sistema de retrieval existente.
 */

import { hybridChunkSearch } from "@/core/embeddings/chunk-embedder";
import type { QueryState, Source } from "../state";

export interface RetrieveInput {
	query: string;
	projectId: string;
}

export interface RetrieveOutput {
	sources: Source[];
	retrievedChunks: string[];
	needsMoreContext: boolean;
}

/**
 * Nodo de retrieval para LangGraph
 */
export async function retrieveNode(state: QueryState): Promise<Partial<QueryState>> {
	const { query, projectId } = state;

	console.log(`[LangGraph] Retrieving for query: ${query}`);

	try {
		// Usar el sistema existente de embeddings
		const results = await hybridChunkSearch(query, projectId, {
			topK: 10,
			minEmbeddingSimilarity: 0.25,
			keywordWeight: 0.2,
			embeddingWeight: 0.8,
		});

		// Convertir a formato de sources
		const sources: Source[] = results.map((result, index) => ({
			id: result.id || `chunk-${index}`,
			content: result.content,
			documentId: result.docId || "unknown",
			documentName: result.docName || "Unknown Document",
			relevance: result.relevance,
		}));

		const retrievedChunks = sources.map((s) => s.content);

		// Determinar si necesitamos más contexto
		const needsMoreContext =
			sources.length < 3 || Math.max(...sources.map((s) => s.relevance)) < 0.5;

		console.log(`[LangGraph] Retrieved ${sources.length} sources`);

		return {
			sources,
			retrievedChunks,
			needsMoreContext,
		};
	} catch (error) {
		console.error("[LangGraph] Retrieval error:", error);
		return {
			sources: [],
			retrievedChunks: [],
			needsMoreContext: true,
			error: error instanceof Error ? error.message : "Retrieval failed",
		};
	}
}
