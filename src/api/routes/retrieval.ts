/**
 * Retrieval API Routes for Alfrederix
 * Provides hybrid search capabilities (BM25 + Vector)
 * @module Alfrederix API
 */

import { getCohereReranker } from "@/core/reranking/cohere-reranker";
import {
	type HybridRetrievalOptions,
	getHybridRetrievalService,
} from "@/core/retrieval/hybrid-retrieval.service";
import { DocumentType } from "@/models/types";
import { getLogger } from "@/utils/logger";
import { Hono } from "hono";
import { z } from "zod";

const logger = getLogger().child({ module: "RetrievalAPI" });

/**
 * Validation schemas
 */
const HybridSearchSchema = z.object({
	query: z.string().min(1),
	projectId: z.string().optional(),
	documentTypes: z.array(z.nativeEnum(DocumentType)).optional(),
	limit: z.number().min(1).max(100).optional().default(10),
	threshold: z.number().min(0).max(1).optional().default(0.01),
	useReranking: z.boolean().optional().default(false),
	rrfK: z.number().optional().default(60),
	methodWeights: z
		.object({
			vector: z.number().optional(),
			bm25: z.number().optional(),
		})
		.optional(),
});

const KeywordSearchSchema = z.object({
	query: z.string().min(1),
	projectId: z.string().optional(),
	limit: z.number().min(1).max(100).optional().default(10),
});

const SemanticSearchSchema = z.object({
	query: z.string().min(1),
	projectId: z.string().optional(),
	limit: z.number().min(1).max(100).optional().default(10),
});

/**
 * Retrieval router
 */
export const retrievalRouter = new Hono()
	/**
	 * POST /api/retrieve/hybrid
	 * Hybrid search (BM25 + Vector with RRF fusion)
	 */
	.post("/hybrid", async (c) => {
		const body = await c.req.json();
		const validation = HybridSearchSchema.safeParse(body);

		if (!validation.success) {
			return c.json(
				{
					error: "Validation failed",
					details: validation.error.errors,
				},
				400,
			);
		}

		const { query, projectId, documentTypes, limit, threshold, useReranking, rrfK, methodWeights } =
			validation.data;

		try {
			const startTime = Date.now();
			const retrievalService = getHybridRetrievalService();

			// Build options
			const options: HybridRetrievalOptions = {
				projectId,
				documentTypes,
				limit: useReranking ? Math.max(limit * 2, 20) : limit, // Get more for re-ranking
				threshold,
				rrfK,
				methodWeights,
			};

			// Perform hybrid retrieval
			let results = await retrievalService.retrieve(query, options);

			// Apply Cohere re-ranking if requested
			if (useReranking) {
				const reranker = getCohereReranker();
				const rerankStart = Date.now();

				const rerankResults = await reranker.rerank(
					query,
					results.map((r) => ({
						id: r.chunkId,
						content: r.content,
						metadata: {
							documentId: r.documentId,
							projectId: r.projectId,
							documentType: r.metadata.documentType,
						},
					})),
					{ topN: limit },
				);

				// Map re-ranked results back
				const rerankedMap = new Map(rerankResults.map((r) => [r.id, r]));

				results = results
					.filter((r) => rerankedMap.has(r.chunkId))
					.map((r) => {
						const reranked = rerankedMap.get(r.chunkId)!;
						return {
							...r,
							fusedScore: reranked.relevanceScore,
						};
					})
					.sort((a, b) => b.fusedScore - a.fusedScore)
					.slice(0, limit);

				const rerankTime = Date.now() - rerankStart;
				logger.info({ query, rerankTimeMs: rerankTime }, "Re-ranking completed");
			}

			const duration = Date.now() - startTime;

			return c.json({
				query,
				results,
				meta: {
					totalResults: results.length,
					durationMs: duration,
					usedReranking: useReranking,
					projectId,
				},
			});
		} catch (error) {
			logger.error({ error, query }, "Hybrid retrieval failed");
			return c.json(
				{
					error: "Retrieval failed",
					message: error instanceof Error ? error.message : "Unknown error",
				},
				500,
			);
		}
	})

	/**
	 * POST /api/retrieve/keyword
	 * Keyword search (BM25 only)
	 */
	.post("/keyword", async (c) => {
		const body = await c.req.json();
		const validation = KeywordSearchSchema.safeParse(body);

		if (!validation.success) {
			return c.json(
				{
					error: "Validation failed",
					details: validation.error.errors,
				},
				400,
			);
		}

		const { query, projectId, limit } = validation.data;

		try {
			const startTime = Date.now();
			const retrievalService = getHybridRetrievalService();

			const results = await retrievalService.keywordSearch(query, projectId, limit);
			const duration = Date.now() - startTime;

			return c.json({
				query,
				results,
				meta: {
					totalResults: results.length,
					durationMs: duration,
					method: "bm25",
					projectId,
				},
			});
		} catch (error) {
			logger.error({ error, query }, "Keyword retrieval failed");
			return c.json(
				{
					error: "Retrieval failed",
					message: error instanceof Error ? error.message : "Unknown error",
				},
				500,
			);
		}
	})

	/**
	 * POST /api/retrieve/semantic
	 * Semantic search (Vector only)
	 */
	.post("/semantic", async (c) => {
		const body = await c.req.json();
		const validation = SemanticSearchSchema.safeParse(body);

		if (!validation.success) {
			return c.json(
				{
					error: "Validation failed",
					details: validation.error.errors,
				},
				400,
			);
		}

		const { query, projectId, limit } = validation.data;

		try {
			const startTime = Date.now();
			const retrievalService = getHybridRetrievalService();

			const results = await retrievalService.semanticSearch(query, projectId, limit);
			const duration = Date.now() - startTime;

			return c.json({
				query,
				results,
				meta: {
					totalResults: results.length,
					durationMs: duration,
					method: "vector",
					projectId,
				},
			});
		} catch (error) {
			logger.error({ error, query }, "Semantic retrieval failed");
			return c.json(
				{
					error: "Retrieval failed",
					message: error instanceof Error ? error.message : "Unknown error",
				},
				500,
			);
		}
	})

	/**
	 * POST /api/retrieve/compare
	 * Compare retrieval methods (for evaluation)
	 */
	.post("/compare", async (c) => {
		const body = await c.req.json();
		const validation = KeywordSearchSchema.safeParse(body);

		if (!validation.success) {
			return c.json(
				{
					error: "Validation failed",
					details: validation.error.errors,
				},
				400,
			);
		}

		const { query, projectId, limit = 10 } = validation.data;

		try {
			const retrievalService = getHybridRetrievalService();

			// Run all three methods
			const [hybridResults, keywordResults, semanticResults] = await Promise.all([
				retrievalService.retrieve(query, { projectId, limit }),
				retrievalService.keywordSearch(query, projectId, limit),
				retrievalService.semanticSearch(query, projectId, limit),
			]);

			return c.json({
				query,
				comparison: {
					hybrid: {
						results: hybridResults,
						count: hybridResults.length,
					},
					keyword: {
						results: keywordResults,
						count: keywordResults.length,
					},
					semantic: {
						results: semanticResults,
						count: semanticResults.length,
					},
				},
				meta: {
					projectId,
				},
			});
		} catch (error) {
			logger.error({ error, query }, "Comparison retrieval failed");
			return c.json(
				{
					error: "Retrieval failed",
					message: error instanceof Error ? error.message : "Unknown error",
				},
				500,
			);
		}
	})

	/**
	 * POST /api/retrieve/cache/invalidate
	 * Invalidate BM25 cache
	 */
	.post("/cache/invalidate", async (c) => {
		const body = await c.req.json();
		const projectId = body.projectId as string | undefined;

		try {
			const retrievalService = getHybridRetrievalService();
			retrievalService.invalidateCache(projectId);

			return c.json({
				success: true,
				message: projectId ? `Cache invalidated for project ${projectId}` : "All cache invalidated",
				projectId,
			});
		} catch (error) {
			logger.error({ error }, "Cache invalidation failed");
			return c.json(
				{
					error: "Cache invalidation failed",
					message: error instanceof Error ? error.message : "Unknown error",
				},
				500,
			);
		}
	})

	/**
	 * GET /api/retrieve/cache/stats
	 * Get BM25 cache statistics
	 */
	.get("/cache/stats", async (c) => {
		try {
			const retrievalService = getHybridRetrievalService();
			const stats = retrievalService.getCacheStats();

			return c.json({
				stats,
				totalCachedProjects: stats.length,
			});
		} catch (error) {
			logger.error({ error }, "Cache stats failed");
			return c.json(
				{
					error: "Cache stats failed",
					message: error instanceof Error ? error.message : "Unknown error",
				},
				500,
			);
		}
	});

/**
 * Export router
 */
export default retrievalRouter;
