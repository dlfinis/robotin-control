/**
 * Knowledge API Routes
 *
 * Endpoints para el sistema de conocimiento e inferencia.
 * Permite realizar queries con inferencia, explorar entidades y relaciones.
 */

import { Hono } from "hono";
import { getContentAnalyzer } from "../../core/knowledge/content-analyzer";
import { getDocumentRelationshipSystem } from "../../core/knowledge/document-relationships";
import { getKnowledgeGraphInferencer } from "../../core/knowledge/knowledge-inferencer";
import {
	type KnowledgeQuery,
	getKnowledgeIntegrationService,
} from "../../core/knowledge/knowledge-integration";
import { getKnowledgePersistenceService } from "../../core/knowledge/knowledge-persistence";
import { getLogger } from "../../utils/logger";

const logger = getLogger().child({ module: "KnowledgeAPI" });
const app = new Hono();

// Initialize services
const knowledgeService = getKnowledgeIntegrationService();
const graphInferencer = getKnowledgeGraphInferencer();
const contentAnalyzer = getContentAnalyzer();
const docRelationshipSystem = getDocumentRelationshipSystem();
const persistenceService = getKnowledgePersistenceService();

/**
 * POST /api/knowledge/query
 * Realiza una query con inferencia de conocimiento
 */
app.post("/query", async (c) => {
	const startTime = Date.now();

	try {
		const body = await c.req.json();
		const { query, context, options } = body as KnowledgeQuery & { context?: string };

		if (!query) {
			return c.json({ error: "Query is required" }, 400);
		}

		logger.info({ query: query.slice(0, 100), hasContext: !!context }, "Knowledge query received");

		const result = await knowledgeService.query({
			query,
			context,
			options: {
				enableInference: options?.enableInference ?? true,
				enableSynthesis: options?.enableSynthesis ?? true,
				enableReasoning: options?.enableReasoning ?? false,
				maxHops: options?.maxHops ?? 2,
				minConfidence: options?.minConfidence ?? 0.6,
				includeExplanations: options?.includeExplanations ?? true,
			},
		});

		const duration = Date.now() - startTime;

		logger.info(
			{
				query: query.slice(0, 100),
				duration,
				confidence: result.confidence,
				sources: result.sources.length,
				inferences: result.inferences?.length || 0,
			},
			"Knowledge query completed",
		);

		return c.json({
			...result,
			meta: {
				durationMs: duration,
				timestamp: new Date().toISOString(),
			},
		});
	} catch (error) {
		logger.error({ error }, "Knowledge query failed");
		return c.json(
			{
				error: "Knowledge query failed",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

/**
 * POST /api/knowledge/infer
 * Inferir conexiones para una entidad específica
 */
app.post("/infer", async (c) => {
	try {
		const body = await c.req.json();
		const { entity, maxDepth, minConfidence, maxPaths } = body;

		if (!entity) {
			return c.json({ error: "Entity is required" }, 400);
		}

		logger.info({ entity, maxDepth }, "Inference request received");

		const connections = await graphInferencer.inferConnections(entity, {
			maxDepth: maxDepth ?? 2,
			minConfidence: minConfidence ?? 0.5,
			maxPaths: maxPaths ?? 10,
		});

		return c.json({
			entity,
			connections,
			count: connections.length,
		});
	} catch (error) {
		logger.error({ error }, "Inference failed");
		return c.json(
			{
				error: "Inference failed",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

/**
 * POST /api/knowledge/analyze
 * Analizar contenido para extraer entidades y relaciones
 */
app.post("/analyze", async (c) => {
	try {
		const body = await c.req.json();
		const { content, docId } = body;

		if (!content) {
			return c.json({ error: "Content is required" }, 400);
		}

		logger.info(
			{ docId: docId || "unknown", contentLength: content.length },
			"Analysis request received",
		);

		// Create a simple chunk for analysis
		const chunks = [
			{
				id: `chunk-${Date.now()}`,
				content,
				metadata: {},
			},
		];

		const analysis = await contentAnalyzer.analyzeDocumentStructure(
			chunks,
			docId || `doc-${Date.now()}`,
		);

		return c.json({
			docId: docId || "unknown",
			entities: analysis.entities,
			relationships: analysis.relationships,
			topics: analysis.topics,
			gaps: analysis.gaps,
			summary: analysis.summary,
		});
	} catch (error) {
		logger.error({ error }, "Analysis failed");
		return c.json(
			{
				error: "Analysis failed",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

/**
 * POST /api/knowledge/documents/related
 * Encontrar documentos relacionados
 */
app.post("/documents/related", async (c) => {
	try {
		const body = await c.req.json();
		const { documentId, minStrength, limit, relationTypes } = body;

		if (!documentId) {
			return c.json({ error: "Document ID is required" }, 400);
		}

		logger.info({ documentId }, "Related documents request received");

		const related = docRelationshipSystem.findRelatedDocuments(documentId, {
			minStrength: minStrength ?? 0.5,
			limit: limit ?? 10,
			relationTypes,
		});

		return c.json({
			documentId,
			related: related.map((r) => ({
				docId: r.docId,
				relationType: r.relation.type,
				strength: r.relation.strength,
				evidence: r.relation.evidence,
			})),
			count: related.length,
		});
	} catch (error) {
		logger.error({ error }, "Related documents query failed");
		return c.json(
			{
				error: "Related documents query failed",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

/**
 * POST /api/knowledge/documents/navigate
 * Navegar desde un documento siguiendo relaciones
 */
app.post("/documents/navigate", async (c) => {
	try {
		const body = await c.req.json();
		const { documentId, maxDepth } = body;

		if (!documentId) {
			return c.json({ error: "Document ID is required" }, 400);
		}

		logger.info({ documentId, maxDepth }, "Document navigation request received");

		const results = docRelationshipSystem.navigateFromDocument(documentId, maxDepth ?? 3);

		return c.json({
			startDocument: documentId,
			paths: results,
			count: results.length,
		});
	} catch (error) {
		logger.error({ error }, "Document navigation failed");
		return c.json(
			{
				error: "Document navigation failed",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

/**
 * GET /api/knowledge/health
 * Health check del sistema de conocimiento
 */
app.get("/health", (c) => {
	return c.json({
		status: "healthy",
		services: {
			knowledgeIntegration: !!knowledgeService,
			graphInferencer: !!graphInferencer,
			contentAnalyzer: !!contentAnalyzer,
			docRelationshipSystem: !!docRelationshipSystem,
			persistenceService: !!persistenceService,
		},
		timestamp: new Date().toISOString(),
	});
});

// ==================== Persistence Endpoints ====================

/**
 * GET /api/knowledge/projects/:projectId/graph
 * Get knowledge graph for a project
 */
app.get("/projects/:projectId/graph", async (c) => {
	try {
		const projectId = c.req.param("projectId");

		logger.info({ projectId }, "Loading knowledge graph");

		const { entities, relations, inferences } =
			await persistenceService.loadKnowledgeGraph(projectId);

		return c.json({
			projectId,
			entities,
			relations,
			inferences,
			stats: {
				entityCount: entities.length,
				relationCount: relations.length,
				inferenceCount: inferences.length,
			},
		});
	} catch (error) {
		logger.error({ error }, "Failed to load knowledge graph");
		return c.json(
			{
				error: "Failed to load knowledge graph",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

/**
 * POST /api/knowledge/projects/:projectId/graph
 * Save knowledge graph for a project
 */
app.post("/projects/:projectId/graph", async (c) => {
	try {
		const projectId = c.req.param("projectId");
		const body = await c.req.json();
		const { entities, relations, inferences, options } = body;

		logger.info(
			{ projectId, entities: entities?.length, relations: relations?.length },
			"Saving knowledge graph",
		);

		const result = await persistenceService.persistKnowledgeGraph(
			projectId,
			entities || [],
			relations || [],
			inferences || [],
			options,
		);

		return c.json({
			projectId,
			...result,
		});
	} catch (error) {
		logger.error({ error }, "Failed to save knowledge graph");
		return c.json(
			{
				error: "Failed to save knowledge graph",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

/**
 * DELETE /api/knowledge/projects/:projectId/graph
 * Clear knowledge graph for a project
 */
app.delete("/projects/:projectId/graph", async (c) => {
	try {
		const projectId = c.req.param("projectId");

		logger.info({ projectId }, "Clearing knowledge graph");

		await persistenceService.clearKnowledgeGraph(projectId);

		return c.json({
			projectId,
			cleared: true,
		});
	} catch (error) {
		logger.error({ error }, "Failed to clear knowledge graph");
		return c.json(
			{
				error: "Failed to clear knowledge graph",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

/**
 * GET /api/knowledge/projects/:projectId/stats
 * Get knowledge graph statistics
 */
app.get("/projects/:projectId/stats", (c) => {
	try {
		const projectId = c.req.param("projectId");

		const stats = persistenceService.getStatistics(projectId);

		return c.json({
			projectId,
			...stats,
		});
	} catch (error) {
		logger.error({ error }, "Failed to get statistics");
		return c.json(
			{
				error: "Failed to get statistics",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

/**
 * GET /api/knowledge/projects/:projectId/entities
 * Get all entities for a project
 */
app.get("/projects/:projectId/entities", (c) => {
	try {
		const projectId = c.req.param("projectId");
		const type = c.req.query("type");

		const { getKnowledgeRepository } = require("../../core/repositories/knowledge-repository");
		const repository = getKnowledgeRepository();

		const entities = repository.getEntitiesByProject(projectId, type as any);

		return c.json({
			projectId,
			type: type || "all",
			entities,
			count: entities.length,
		});
	} catch (error) {
		logger.error({ error }, "Failed to get entities");
		return c.json(
			{
				error: "Failed to get entities",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

/**
 * GET /api/knowledge/projects/:projectId/relations
 * Get all relations for a project
 */
app.get("/projects/:projectId/relations", (c) => {
	try {
		const projectId = c.req.param("projectId");

		const { getKnowledgeRepository } = require("../../core/repositories/knowledge-repository");
		const repository = getKnowledgeRepository();

		const relations = repository.getRelationsByProject(projectId);

		return c.json({
			projectId,
			relations,
			count: relations.length,
		});
	} catch (error) {
		logger.error({ error }, "Failed to get relations");
		return c.json(
			{
				error: "Failed to get relations",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

/**
 * GET /api/knowledge/entities/:entityId
 * Get entity by ID with related entities
 */
app.get("/entities/:entityId", (c) => {
	try {
		const entityId = c.req.param("entityId");

		const { getKnowledgeRepository } = require("../../core/repositories/knowledge-repository");
		const repository = getKnowledgeRepository();

		const entity = repository.getEntityById(entityId);

		if (!entity) {
			return c.json({ error: "Entity not found" }, 404);
		}

		// Get related entities
		const related = persistenceService.getRelatedEntities(entityId);

		return c.json({
			entity,
			related,
		});
	} catch (error) {
		logger.error({ error }, "Failed to get entity");
		return c.json(
			{
				error: "Failed to get entity",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

/**
 * POST /api/knowledge/projects/:projectId/export
 * Export knowledge graph to JSON
 */
app.post("/projects/:projectId/export", async (c) => {
	try {
		const projectId = c.req.param("projectId");

		logger.info({ projectId }, "Exporting knowledge graph");

		const data = await persistenceService.exportToJSON(projectId);

		return c.json(data);
	} catch (error) {
		logger.error({ error }, "Failed to export knowledge graph");
		return c.json(
			{
				error: "Failed to export knowledge graph",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

/**
 * POST /api/knowledge/projects/:projectId/import
 * Import knowledge graph from JSON
 */
app.post("/projects/:projectId/import", async (c) => {
	try {
		const projectId = c.req.param("projectId");
		const body = await c.req.json();
		const { data, clearExisting } = body;

		if (!data || !data.entities || !data.relations) {
			return c.json(
				{ error: "Invalid data format. Expected { entities, relations, inferences? }" },
				400,
			);
		}

		logger.info({ projectId, clearExisting }, "Importing knowledge graph");

		const result = await persistenceService.importFromJSON(projectId, data, { clearExisting });

		return c.json({
			projectId,
			...result,
		});
	} catch (error) {
		logger.error({ error }, "Failed to import knowledge graph");
		return c.json(
			{
				error: "Failed to import knowledge graph",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

// ==================== Feedback Endpoints ====================

/**
 * POST /api/knowledge/feedback
 * Submit feedback for an inference
 */
app.post("/feedback", async (c) => {
	try {
		const body = await c.req.json();
		const { projectId, query, inference, type, userId, comment } = body;

		if (!projectId || !query || !inference || !type) {
			return c.json({ error: "Missing required fields: projectId, query, inference, type" }, 400);
		}

		const { getKnowledgeFeedbackService } = await import("../../core/knowledge/knowledge-feedback");
		const feedbackService = getKnowledgeFeedbackService();

		const result = await feedbackService.submitFeedback(projectId, query, inference, type, {
			userId,
			comment,
		});

		return c.json({
			success: result.success,
			newConfidence: result.newConfidence,
		});
	} catch (error) {
		logger.error({ error }, "Failed to submit feedback");
		return c.json(
			{
				error: "Failed to submit feedback",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

/**
 * GET /api/knowledge/projects/:projectId/feedback
 * Get feedback statistics for a project
 */
app.get("/projects/:projectId/feedback", (c) => {
	try {
		const projectId = c.req.param("projectId");

		const { getKnowledgeFeedbackService } = require("../../core/knowledge/knowledge-feedback");
		const feedbackService = getKnowledgeFeedbackService();

		const stats = feedbackService.getFeedbackStats(projectId);

		return c.json({
			projectId,
			...stats,
		});
	} catch (error) {
		logger.error({ error }, "Failed to get feedback stats");
		return c.json(
			{
				error: "Failed to get feedback stats",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

/**
 * GET /api/knowledge/projects/:projectId/feedback/recommendations
 * Get improvement recommendations
 */
app.get("/projects/:projectId/feedback/recommendations", (c) => {
	try {
		const projectId = c.req.param("projectId");

		const { getKnowledgeFeedbackService } = require("../../core/knowledge/knowledge-feedback");
		const feedbackService = getKnowledgeFeedbackService();

		const recommendations = feedbackService.getImprovementRecommendations(projectId);

		return c.json({
			projectId,
			recommendations,
		});
	} catch (error) {
		logger.error({ error }, "Failed to get recommendations");
		return c.json(
			{
				error: "Failed to get recommendations",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

// ==================== Cache Endpoints ====================

/**
 * GET /api/knowledge/cache/stats
 * Get cache statistics
 */
app.get("/cache/stats", (c) => {
	try {
		const { getKnowledgeCache } = require("../../core/knowledge/knowledge-cache");
		const cache = getKnowledgeCache();

		const stats = cache.getStats();

		return c.json({
			...stats,
			timestamp: new Date().toISOString(),
		});
	} catch (error) {
		logger.error({ error }, "Failed to get cache stats");
		return c.json(
			{
				error: "Failed to get cache stats",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

/**
 * POST /api/knowledge/cache/clear
 * Clear all caches
 */
app.post("/cache/clear", (c) => {
	try {
		const { getKnowledgeCache } = require("../../core/knowledge/knowledge-cache");
		const cache = getKnowledgeCache();

		cache.clearAll();

		return c.json({
			cleared: true,
			timestamp: new Date().toISOString(),
		});
	} catch (error) {
		logger.error({ error }, "Failed to clear cache");
		return c.json(
			{
				error: "Failed to clear cache",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

/**
 * POST /api/knowledge/projects/:projectId/cache/invalidate
 * Invalidate project cache
 */
app.post("/projects/:projectId/cache/invalidate", (c) => {
	try {
		const projectId = c.req.param("projectId");

		const { getKnowledgeCache } = require("../../core/knowledge/knowledge-cache");
		const cache = getKnowledgeCache();

		cache.invalidateProject(projectId);

		return c.json({
			projectId,
			invalidated: true,
			timestamp: new Date().toISOString(),
		});
	} catch (error) {
		logger.error({ error }, "Failed to invalidate cache");
		return c.json(
			{
				error: "Failed to invalidate cache",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			500,
		);
	}
});

export default app;
