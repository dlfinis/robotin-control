/**
 * Multi-Modal Processing Module
 *
 * Provides functionality for processing documents with both text and images:
 * - PDF image extraction
 * - Vision-based image analysis
 * - Multi-modal chunking
 *
 * @example
 * ```typescript
 * import {
 *   getPDFImageExtractor,
 *   getVisionService,
 *   getMultiModalChunker,
 * } from "@/core/multimodal";
 *
 * // Extract images from PDF
 * const extractor = getPDFImageExtractor();
 * const pageImages = await extractor.convertPagesToImages("doc.pdf");
 *
 * // Analyze images
 * const vision = getVisionService();
 * const analysis = await vision.analyzeImage(pageImages[0]);
 *
 * // Create multi-modal chunks
 * const chunker = getMultiModalChunker();
 * const chunks = chunker.createChunks({
 *   documentId: "doc1",
 *   projectId: "proj1",
 *   text: "document text...",
 *   pageImages,
 *   embeddedImages: [],
 *   imageAnalyses: new Map(),
 * });
 * ```
 *
 * @module Alfrederix/MultiModal
 */

// PDF Image Extractor
export {
	PDFImageExtractor,
	getPDFImageExtractor,
	resetPDFImageExtractor,
	type ExtractedImage,
	type PDFPageImage,
	type ExtractionOptions,
} from "./pdf-image-extractor";

// Vision Service
export {
	VisionService,
	getVisionService,
	resetVisionService,
	type VisionAnalysisResult,
	type BatchAnalysisOptions,
} from "./vision-service";

// Multi-Modal Chunker
export {
	MultiModalChunker,
	getMultiModalChunker,
	resetMultiModalChunker,
	type ImageReference,
	type MultiModalChunk,
	type MultiModalDocument,
	type MultiModalChunkingOptions,
} from "./multimodal-chunk";
