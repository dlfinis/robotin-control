/**
 * Retrieval Tool for Agent
 *
 * Retrieves relevant documents and chunks based on queries.
 *
 * @module Alfrederix/Agent
 */

import type { HybridRetrievalResult } from "@/core/retrieval/hybrid-retrieval.service";
import { getHybridRetrievalService } from "@/core/retrieval/hybrid-retrieval.service";
import type { AgentTool, ToolContext, ToolResult } from "../types";

/**
 * Retrieval tool for searching documents
 */
export const retrievalTool: AgentTool = {
	name: "retrieve",
	description:
		"Search and retrieve relevant documents and information from the knowledge base. Use this when you need to find specific information, documents, or context to answer a question.",
	schema: {
		name: "retrieve",
		description: "Retrieve relevant documents and information",
		parameters: {
			type: "object",
			properties: {
				query: {
					type: "string",
					description: "The search query to find relevant information",
				},
				limit: {
					type: "number",
					description: "Maximum number of results to return (default: 5)",
					default: 5,
				},
				useHybridSearch: {
					type: "boolean",
					description: "Whether to use hybrid search (BM25 + Vector). Default: true",
					default: true,
				},
			},
			required: ["query"],
		},
	},

	async execute(args: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
		const query = args.query as string;
		const limit = (args.limit as number) || 5;
		const useHybrid = (args.useHybridSearch as boolean) ?? true;

		try {
			const retrievalService = getHybridRetrievalService();

			let results: HybridRetrievalResult[];
			if (useHybrid) {
				results = await retrievalService.retrieve(query, {
					projectId: context.projectId,
					limit,
				});
			} else {
				results = await retrievalService.semanticSearch(query, context.projectId, limit);
			}

			return {
				success: true,
				data: {
					query,
					results: results.map((r) => ({
						content: r.content,
						score: r.fusedScore,
						documentId: r.documentId,
						chunkId: r.chunkId,
						metadata: r.metadata,
					})),
					totalResults: results.length,
				},
				metadata: {
					method: useHybrid ? "hybrid" : "semantic",
					projectId: context.projectId,
				},
			};
		} catch (error) {
			return {
				success: false,
				error: `Retrieval failed: ${error instanceof Error ? error.message : "Unknown error"}`,
			};
		}
	},
};
