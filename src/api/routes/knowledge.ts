/**
 * Knowledge API Routes
 *
 * Endpoints para el sistema de conocimiento e inferencia.
 * Permite realizar queries con inferencia, explorar entidades y relaciones.
 */

import { Hono } from "hono";
import { getLogger } from "../../utils/logger";
import {
	getKnowledgeIntegrationService,
	type KnowledgeQuery,
} from "../../core/knowledge/knowledge-integration";
import { getKnowledgeGraphInferencer } from "../../core/knowledge/knowledge-inferencer";
import { getContentAnalyzer } from "../../core/knowledge/content-analyzer";
import { getDocumentRelationshipSystem } from "../../core/knowledge/document-relationships";

const logger = getLogger().child({ module: "KnowledgeAPI" });
const app = new Hono();

// Initialize services
const knowledgeService = getKnowledgeIntegrationService();
const graphInferencer = getKnowledgeGraphInferencer();
const contentAnalyzer = getContentAnalyzer();
const docRelationshipSystem = getDocumentRelationshipSystem();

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

		logger.info({
			query: query.slice(0, 100),
			duration,
			confidence: result.confidence,
			sources: result.sources.length,
			inferences: result.inferences?.length || 0,
		}, "Knowledge query completed");

		return c.json({
			...result,
			meta: {
				durationMs: duration,
				timestamp: new Date().toISOString(),
			},
		});
	} catch (error) {
		logger.error({ error }, "Knowledge query failed");
		return c.json({
			error: "Knowledge query failed",
			message: error instanceof Error ? error.message : "Unknown error",
		}, 500);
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
		return c.json({
			error: "Inference failed",
			message: error instanceof Error ? error.message : "Unknown error",
		}, 500);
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

		logger.info({ docId: docId || "unknown", contentLength: content.length }, "Analysis request received");

		// Create a simple chunk for analysis
		const chunks = [{
			id: `chunk-${Date.now()}`,
			content,
			metadata: {},
		}];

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
		return c.json({
			error: "Analysis failed",
			message: error instanceof Error ? error.message : "Unknown error",
		}, 500);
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
		return c.json({
			error: "Related documents query failed",
			message: error instanceof Error ? error.message : "Unknown error",
		}, 500);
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

		const results = docRelationshipSystem.navigateFromDocument(
			documentId,
			maxDepth ?? 3,
		);

		return c.json({
			startDocument: documentId,
			paths: results,
			count: results.length,
		});
	} catch (error) {
		logger.error({ error }, "Document navigation failed");
		return c.json({
			error: "Document navigation failed",
			message: error instanceof Error ? error.message : "Unknown error",
		}, 500);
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
		},
		timestamp: new Date().toISOString(),
	});
});

export default app;
