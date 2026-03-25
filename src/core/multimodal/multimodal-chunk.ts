/**
 * Multi-Modal Chunking System
 *
 * Creates chunks that contain both text and image references.
 * Enables retrieval that considers both textual and visual content.
 *
 * @module Alfrederix/MultiModal
 */

import type { DocumentId, ProjectId } from "@/models/types";
import { getLogger } from "@/utils/logger";
import type { ExtractedImage, PDFPageImage } from "./pdf-image-extractor";
import type { VisionAnalysisResult } from "./vision-service";

const logger = getLogger().child({ module: "MultiModalChunker" });

/**
 * Image reference within a chunk
 */
export interface ImageReference {
	/** Image ID */
	id: string;
	/** Source type */
	type: "page" | "embedded";
	/** Page number if from page conversion */
	pageNumber?: number;
	/** Description of image content */
	description: string;
	/** Extracted text from image (OCR) */
	extractedText?: string;
	/** If image is a diagram */
	diagramType?: VisionAnalysisResult["diagramType"];
	/** Position in document (approximate) */
	position: number;
}

/**
 * Multi-modal chunk containing text and image references
 */
export interface MultiModalChunk {
	/** Chunk ID */
	id: string;
	/** Document ID */
	documentId: DocumentId;
	/** Project ID */
	projectId: ProjectId;
	/** Text content */
	content: string;
	/** Image references */
	images: ImageReference[];
	/** Position in document */
	position: {
		start: number;
		end: number;
	};
	/** Metadata */
	metadata: {
		/** Total images in chunk */
		imageCount: number;
		/** Has diagrams */
		hasDiagrams: boolean;
		/** Has extracted text from images */
		hasImageText: boolean;
		/** Chunk type */
		type: "text-only" | "image-only" | "mixed";
		/** Source section/header */
		section?: string;
	};
	/** Combined embedding text (text + image descriptions) */
	embeddingText: string;
}

/**
 * Multi-modal document
 */
export interface MultiModalDocument {
	/** Document ID */
	documentId: DocumentId;
	/** Project ID */
	projectId: ProjectId;
	/** Document text content */
	text: string;
	/** Page images (converted from PDF pages) */
	pageImages: PDFPageImage[];
	/** Embedded images extracted from document */
	embeddedImages: ExtractedImage[];
	/** Vision analysis results for images */
	imageAnalyses: Map<string, VisionAnalysisResult>;
}

/**
 * Chunking options
 */
export interface MultiModalChunkingOptions {
	/** Target chunk size in characters */
	chunkSize?: number;
	/** Chunk overlap */
	overlap?: number;
	/** Include image descriptions in text */
	includeImageDescriptions?: boolean;
	/** Include extracted text from images */
	includeImageText?: boolean;
	/** Maximum images per chunk */
	maxImagesPerChunk?: number;
}

/**
 * Multi-Modal Chunker
 *
 * Creates chunks that combine text and image content for unified retrieval.
 */
export class MultiModalChunker {
	private options: Required<MultiModalChunkingOptions>;

	constructor(options: MultiModalChunkingOptions = {}) {
		this.options = {
			chunkSize: 1000,
			overlap: 200,
			includeImageDescriptions: true,
			includeImageText: true,
			maxImagesPerChunk: 5,
			...options,
		};
	}

	/**
	 * Create multi-modal chunks from document
	 *
	 * @param doc - Multi-modal document
	 * @returns Array of multi-modal chunks
	 */
	createChunks(doc: MultiModalDocument): MultiModalChunk[] {
		const startTime = Date.now();
		logger.info(
			{
				documentId: doc.documentId,
				textLength: doc.text.length,
				pageImages: doc.pageImages.length,
				embeddedImages: doc.embeddedImages.length,
			},
			"Creating multi-modal chunks",
		);

		// Split text into chunks
		const textChunks = this.splitText(doc.text);

		// Associate images with chunks
		const chunks = this.associateImages(textChunks, doc);

		// Build embedding text for each chunk
		for (const chunk of chunks) {
			chunk.embeddingText = this.buildEmbeddingText(chunk);
		}

		const duration = Date.now() - startTime;
		logger.info(
			{
				documentId: doc.documentId,
				chunkCount: chunks.length,
				imagesAssociated: chunks.reduce((sum, c) => sum + c.images.length, 0),
				durationMs: duration,
			},
			"Multi-modal chunks created",
		);

		return chunks;
	}

	/**
	 * Split text into chunks with overlap
	 */
	private splitText(text: string): Array<{ content: string; start: number; end: number }> {
		const chunks: Array<{ content: string; start: number; end: number }> = [];
		const { chunkSize, overlap } = this.options;

		// Split by paragraphs first
		const paragraphs = text.split(/\n\s*\n/);

		let currentChunk = "";
		let currentStart = 0;
		let position = 0;

		for (const paragraph of paragraphs) {
			const trimmedParagraph = paragraph.trim();
			if (!trimmedParagraph) continue;

			// If adding this paragraph exceeds chunk size, save current chunk
			if (currentChunk.length + trimmedParagraph.length > chunkSize && currentChunk.length > 0) {
				chunks.push({
					content: currentChunk.trim(),
					start: currentStart,
					end: position,
				});

				// Start new chunk with overlap
				const overlapStart = Math.max(0, currentChunk.length - overlap);
				currentChunk = `${currentChunk.slice(overlapStart)}\n\n${trimmedParagraph}`;
				currentStart = currentStart + overlapStart;
			} else {
				currentChunk += (currentChunk ? "\n\n" : "") + trimmedParagraph;
			}

			position += trimmedParagraph.length + 2; // +2 for \n\n
		}

		// Don't forget the last chunk
		if (currentChunk.trim()) {
			chunks.push({
				content: currentChunk.trim(),
				start: currentStart,
				end: position,
			});
		}

		return chunks;
	}

	/**
	 * Associate images with text chunks
	 */
	private associateImages(
		textChunks: Array<{ content: string; start: number; end: number }>,
		doc: MultiModalDocument,
	): MultiModalChunk[] {
		const chunks: MultiModalChunk[] = [];

		// Create a map of all images with their approximate positions
		const imagePositions = this.estimateImagePositions(doc);

		for (let i = 0; i < textChunks.length; i++) {
			const textChunk = textChunks[i];
			const chunkId = `${doc.documentId}-chunk-${i}`;

			// Find images associated with this chunk
			const associatedImages = this.findAssociatedImages(
				textChunk.start,
				textChunk.end,
				imagePositions,
			);

			// Limit images per chunk
			const limitedImages = associatedImages.slice(0, this.options.maxImagesPerChunk);

			// Determine chunk type
			let type: MultiModalChunk["metadata"]["type"] = "text-only";
			if (textChunk.content.length < 50 && limitedImages.length > 0) {
				type = "image-only";
			} else if (limitedImages.length > 0) {
				type = "mixed";
			}

			// Check for diagrams
			const hasDiagrams = limitedImages.some((img) => img.diagramType);

			// Check for extracted text from images
			const hasImageText = limitedImages.some((img) => img.extractedText);

			chunks.push({
				id: chunkId,
				documentId: doc.documentId,
				projectId: doc.projectId,
				content: textChunk.content,
				images: limitedImages,
				position: {
					start: textChunk.start,
					end: textChunk.end,
				},
				metadata: {
					imageCount: limitedImages.length,
					hasDiagrams,
					hasImageText,
					type,
				},
				embeddingText: "", // Will be filled later
			});
		}

		return chunks;
	}

	/**
	 * Estimate positions of images in document
	 */
	private estimateImagePositions(
		doc: MultiModalDocument,
	): Array<ImageReference & { estimatedPosition: number }> {
		const positions: Array<ImageReference & { estimatedPosition: number }> = [];

		// Page images are distributed evenly throughout the document
		const docLength = doc.text.length;
		const pagesPerChar = docLength / (doc.pageImages.length || 1);

		for (const pageImage of doc.pageImages) {
			const analysis = doc.imageAnalyses.get(`page-${pageImage.pageNumber}`);

			positions.push({
				id: `page-${pageImage.pageNumber}`,
				type: "page",
				pageNumber: pageImage.pageNumber,
				description: analysis?.description || `Page ${pageImage.pageNumber}`,
				extractedText: analysis?.extractedText,
				diagramType: analysis?.diagramType,
				position: pageImage.pageNumber,
				estimatedPosition: (pageImage.pageNumber - 1) * pagesPerChar,
			});
		}

		// Embedded images - position unknown, distribute evenly
		for (const img of doc.embeddedImages) {
			const analysis = doc.imageAnalyses.get(img.id);

			positions.push({
				id: img.id,
				type: "embedded",
				description: analysis?.description || "Image",
				extractedText: analysis?.extractedText,
				diagramType: analysis?.diagramType,
				position: img.pageNumber || 0,
				estimatedPosition: img.pageNumber
					? (img.pageNumber - 1) * pagesPerChar
					: Math.floor(Math.random() * docLength),
			});
		}

		return positions.sort((a, b) => a.estimatedPosition - b.estimatedPosition);
	}

	/**
	 * Find images associated with a text range
	 */
	private findAssociatedImages(
		start: number,
		end: number,
		imagePositions: Array<ImageReference & { estimatedPosition: number }>,
	): ImageReference[] {
		const associated: ImageReference[] = [];
		const margin = this.options.chunkSize * 0.5; // 50% margin

		for (const img of imagePositions) {
			// Image is associated if it's within the chunk range +/- margin
			if (img.estimatedPosition >= start - margin && img.estimatedPosition <= end + margin) {
				associated.push({
					id: img.id,
					type: img.type,
					pageNumber: img.pageNumber,
					description: img.description,
					extractedText: img.extractedText,
					diagramType: img.diagramType,
					position: img.position,
				});
			}
		}

		return associated;
	}

	/**
	 * Build embedding text (combines text + image descriptions)
	 */
	private buildEmbeddingText(chunk: MultiModalChunk): string {
		const parts: string[] = [chunk.content];

		if (this.options.includeImageDescriptions && chunk.images.length > 0) {
			parts.push("\n\n[Images in this section:]");
			for (const img of chunk.images) {
				parts.push(`- ${img.description}`);

				if (this.options.includeImageText && img.extractedText) {
					parts.push(`  Text: ${img.extractedText.substring(0, 200)}`);
				}

				if (img.diagramType) {
					parts.push(`  Type: ${img.diagramType} diagram`);
				}
			}
		}

		return parts.join("\n");
	}

	/**
	 * Create chunks from images only (no text)
	 */
	createImageOnlyChunks(
		images: Array<PDFPageImage | ExtractedImage>,
		docId: DocumentId,
		projectId: ProjectId,
		analyses: Map<string, VisionAnalysisResult>,
	): MultiModalChunk[] {
		const chunks: MultiModalChunk[] = [];

		for (let i = 0; i < images.length; i++) {
			const image = images[i];
			const imageId = "id" in image ? image.id : `page-${image.pageNumber}`;
			const analysis = analyses.get(imageId);

			const chunk: MultiModalChunk = {
				id: `${docId}-img-chunk-${i}`,
				documentId: docId,
				projectId,
				content: analysis?.description || `Image: ${imageId}`,
				images: [
					{
						id: imageId,
						type: "pageNumber" in image ? "page" : "embedded",
						pageNumber: "pageNumber" in image ? image.pageNumber : undefined,
						description: analysis?.description || "",
						extractedText: analysis?.extractedText,
						diagramType: analysis?.diagramType,
						position: "pageNumber" in image ? image.pageNumber : 0,
					},
				],
				position: {
					start: i,
					end: i + 1,
				},
				metadata: {
					imageCount: 1,
					hasDiagrams: !!analysis?.diagramType,
					hasImageText: !!analysis?.extractedText,
					type: "image-only",
				},
				embeddingText: this.buildImageOnlyEmbeddingText(imageId, analysis),
			};

			chunks.push(chunk);
		}

		return chunks;
	}

	/**
	 * Build embedding text for image-only chunk
	 */
	private buildImageOnlyEmbeddingText(imageId: string, analysis?: VisionAnalysisResult): string {
		const parts: string[] = [];

		if (analysis) {
			parts.push(analysis.description);

			if (analysis.extractedText) {
				parts.push("\nText content:", analysis.extractedText);
			}

			if (analysis.diagramType) {
				parts.push(`\nDiagram type: ${analysis.diagramType}`);
			}

			if (analysis.elements && analysis.elements.length > 0) {
				parts.push("\nElements:", ...analysis.elements.map((e) => `- ${e}`));
			}
		} else {
			parts.push(`Image: ${imageId}`);
		}

		return parts.join("\n");
	}

	/**
	 * Update options
	 */
	updateOptions(options: Partial<MultiModalChunkingOptions>): void {
		this.options = { ...this.options, ...options };
	}
}

// Singleton instance
let chunkerInstance: MultiModalChunker | null = null;

/**
 * Get multi-modal chunker singleton
 */
export function getMultiModalChunker(options?: MultiModalChunkingOptions): MultiModalChunker {
	if (!chunkerInstance) {
		chunkerInstance = new MultiModalChunker(options);
	}
	return chunkerInstance;
}

/**
 * Reset multi-modal chunker singleton
 */
export function resetMultiModalChunker(): void {
	chunkerInstance = null;
}
