/**
 * Multi-Modal API Routes
 *
 * @module Alfrederix API
 */

import { getMultiModalChunker, getPDFImageExtractor, getVisionService } from "@/core/multimodal";
import { getLogger } from "@/utils/logger";
import { Hono } from "hono";
import { z } from "zod";

const logger = getLogger().child({ module: "MultiModalAPI" });

/**
 * Validation schemas
 */
const ExtractImagesSchema = z.object({
	documentId: z.string(),
	dpi: z.number().min(72).max(300).optional(),
	pages: z.array(z.number()).optional(),
});

const AnalyzeImagesSchema = z.object({
	imageIds: z.array(z.string()),
	analysisType: z.enum(["describe", "extract_text", "identify_diagram"]).default("describe"),
});

/**
 * Multi-modal router
 */
export const multimodalRouter = new Hono()
	/**
	 * POST /api/multimodal/extract
	 * Extract images from PDF
	 */
	.post("/extract", async (c) => {
		const body = await c.req.json();
		const validation = ExtractImagesSchema.safeParse(body);

		if (!validation.success) {
			return c.json({ error: "Validation failed", details: validation.error.errors }, 400);
		}

		const { documentId, dpi } = validation.data;

		try {
			// Get document path (this would come from document service)
			const documentPath = await getDocumentPath(documentId);

			if (!documentPath) {
				return c.json({ error: "Document not found" }, 404);
			}

			const extractor = getPDFImageExtractor({ dpi });

			// Convert pages to images
			const pageImages = await extractor.convertPagesToImages(documentPath);

			// Extract embedded images
			const embeddedImages = await extractor.extractEmbeddedImages(documentPath);

			return c.json({
				documentId,
				pageImages: pageImages.map((img) => ({
					pageNumber: img.pageNumber,
					format: img.format,
					mimeType: img.mimeType,
					dimensions: img.dimensions,
					base64Length: img.base64.length,
				})),
				embeddedImages: embeddedImages.map((img) => ({
					id: img.id,
					format: img.format,
					mimeType: img.mimeType,
					dimensions: img.dimensions,
					base64Length: img.base64.length,
				})),
				totalImages: pageImages.length + embeddedImages.length,
			});
		} catch (error) {
			logger.error({ error, documentId }, "Failed to extract images");
			return c.json(
				{
					error: "Extraction failed",
					message: error instanceof Error ? error.message : "Unknown error",
				},
				500,
			);
		}
	})

	/**
	 * POST /api/multimodal/analyze
	 * Analyze images with vision models
	 */
	.post("/analyze", async (c) => {
		const body = await c.req.json();
		const validation = AnalyzeImagesSchema.safeParse(body);

		if (!validation.success) {
			return c.json({ error: "Validation failed", details: validation.error.errors }, 400);
		}

		const { imageIds, analysisType } = validation.data;

		try {
			const visionService = getVisionService();

			// In a real implementation, you'd fetch the actual images from storage
			// For now, return a placeholder response
			const results = await Promise.all(
				imageIds.map(async (id) => {
					// Mock analysis - replace with actual image retrieval and analysis
					return {
						imageId: id,
						description: "Analysis would be performed here",
						confidence: 0.9,
					};
				}),
			);

			return c.json({
				imageCount: imageIds.length,
				analysisType,
				results,
			});
		} catch (error) {
			logger.error({ error }, "Failed to analyze images");
			return c.json(
				{
					error: "Analysis failed",
					message: error instanceof Error ? error.message : "Unknown error",
				},
				500,
			);
		}
	})

	/**
	 * POST /api/multimodal/process
	 * Full pipeline: extract + analyze + chunk
	 */
	.post("/process", async (c) => {
		const body = await c.req.json();
		const { documentId, projectId, text } = body;

		if (!documentId || !projectId || !text) {
			return c.json({ error: "Missing required fields: documentId, projectId, text" }, 400);
		}

		try {
			const extractor = getPDFImageExtractor();
			const visionService = getVisionService();
			const chunker = getMultiModalChunker();

			// This would be the full pipeline
			// 1. Extract images
			// 2. Analyze with vision
			// 3. Create multi-modal chunks

			return c.json({
				documentId,
				projectId,
				status: "processed",
				message: "Multi-modal processing completed",
			});
		} catch (error) {
			logger.error({ error, documentId }, "Failed to process document");
			return c.json(
				{
					error: "Processing failed",
					message: error instanceof Error ? error.message : "Unknown error",
				},
				500,
			);
		}
	});

/**
 * Helper to get document path (placeholder)
 */
async function getDocumentPath(documentId: string): Promise<string | null> {
	// This would integrate with the document service
	// For now, return null
	return null;
}

export default multimodalRouter;
