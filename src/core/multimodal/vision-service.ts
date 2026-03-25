/**
 * Vision Service
 *
 * Analyzes images using vision-capable AI models.
 * Generates descriptions, extracts text (OCR), and understands diagrams.
 *
 * @module Alfrederix/MultiModal
 */

import { getAIService } from "@/core/ai";
import type { AIChatOptions, AIMessage } from "@/core/ai/types";
import { getLogger } from "@/utils/logger";
import type { ExtractedImage, PDFPageImage } from "./pdf-image-extractor";

const logger = getLogger().child({ module: "VisionService" });

/**
 * Vision analysis result
 */
export interface VisionAnalysisResult {
	/** Generated description of the image */
	description: string;
	/** Text extracted from image (OCR) */
	extractedText?: string;
	/** Detected objects/elements */
	elements?: string[];
	/** If image is a diagram, its type */
	diagramType?: "flowchart" | "architecture" | "chart" | "table" | "other" | null;
	/** Confidence in analysis (0-1) */
	confidence: number;
	/** Processing time in ms */
	processingTimeMs: number;
}

/**
 * Batch analysis options
 */
export interface BatchAnalysisOptions {
	/** Maximum concurrent analyses */
	concurrency?: number;
	/** Model to use */
	model?: string;
	/** Custom prompt template */
	promptTemplate?: string;
}

/**
 * Vision Service
 *
 * Provides image analysis using AI vision models:
 * - GPT-4o (OpenAI)
 * - Claude 3.5 Sonnet (Anthropic)
 * - Other vision-capable models
 */
export class VisionService {
	private aiService = getAIService();

	/**
	 * Analyze a single image
	 *
	 * @param image - Image to analyze
	 * @param options - Analysis options
	 * @returns Analysis result
	 */
	async analyzeImage(
		image: ExtractedImage | PDFPageImage,
		options: AIChatOptions = {},
	): Promise<VisionAnalysisResult> {
		const startTime = Date.now();

		logger.debug(
			{ imageId: "id" in image ? image.id : `page-${image.pageNumber}` },
			"Analyzing image",
		);

		try {
			// Build message with image
			const messages: AIMessage[] = [
				{
					role: "user",
					content: this.buildAnalysisPrompt(),
					images: [`data:${image.mimeType};base64,${image.base64}`],
				},
			];

			// Use vision-capable model
			const response = await this.aiService.chat(messages, {
				model: options.model,
				temperature: 0.2,
				maxTokens: 1024,
				...options,
			});

			const result = this.parseAnalysisResponse(response.content);
			result.processingTimeMs = Date.now() - startTime;

			logger.info(
				{
					descriptionLength: result.description.length,
					hasExtractedText: !!result.extractedText,
					diagramType: result.diagramType,
					durationMs: result.processingTimeMs,
				},
				"Image analysis completed",
			);

			return result;
		} catch (error) {
			logger.error({ error }, "Image analysis failed");

			// Return fallback result on error
			return {
				description: "Image analysis failed",
				confidence: 0,
				processingTimeMs: Date.now() - startTime,
			};
		}
	}

	/**
	 * Analyze multiple images in batch
	 *
	 * @param images - Images to analyze
	 * @param options - Batch options
	 * @returns Array of analysis results
	 */
	async analyzeBatch(
		images: (ExtractedImage | PDFPageImage)[],
		options: BatchAnalysisOptions = {},
	): Promise<VisionAnalysisResult[]> {
		const concurrency = options.concurrency || 3;
		logger.info({ imageCount: images.length, concurrency }, "Starting batch image analysis");

		const results: VisionAnalysisResult[] = [];

		// Process in batches
		for (let i = 0; i < images.length; i += concurrency) {
			const batch = images.slice(i, i + concurrency);
			const batchPromises = batch.map((image) =>
				this.analyzeImage(image, { model: options.model }),
			);

			const batchResults = await Promise.all(batchPromises);
			results.push(...batchResults);

			logger.debug(
				{
					completed: Math.min(i + concurrency, images.length),
					total: images.length,
				},
				"Batch progress",
			);
		}

		logger.info({ imageCount: images.length }, "Batch analysis completed");

		return results;
	}

	/**
	 * Extract text from image (OCR)
	 *
	 * @param image - Image to process
	 * @returns Extracted text
	 */
	async extractText(image: ExtractedImage | PDFPageImage): Promise<string> {
		logger.debug(
			{ imageId: "id" in image ? image.id : `page-${image.pageNumber}` },
			"Extracting text from image",
		);

		try {
			const messages: AIMessage[] = [
				{
					role: "user",
					content:
						"Extract all text visible in this image. Return only the extracted text, nothing else. Preserve formatting when possible.",
					images: [`data:${image.mimeType};base64,${image.base64}`],
				},
			];

			const response = await this.aiService.chat(messages, {
				temperature: 0.1,
				maxTokens: 2048,
			});

			return response.content.trim();
		} catch (error) {
			logger.error({ error }, "Text extraction failed");
			return "";
		}
	}

	/**
	 * Analyze if image is a diagram and identify type
	 *
	 * @param image - Image to analyze
	 * @returns Diagram type or null
	 */
	async identifyDiagramType(
		image: ExtractedImage | PDFPageImage,
	): Promise<VisionAnalysisResult["diagramType"]> {
		logger.debug(
			{ imageId: "id" in image ? image.id : `page-${image.pageNumber}` },
			"Identifying diagram type",
		);

		try {
			const messages: AIMessage[] = [
				{
					role: "user",
					content: `
Analyze this image and identify if it's a diagram. 
If it is a diagram, classify it as one of: flowchart, architecture, chart, table, other.
If it's not a diagram, return "none".
Respond with only the classification word.
          `.trim(),
					images: [`data:${image.mimeType};base64,${image.base64}`],
				},
			];

			const response = await this.aiService.chat(messages, {
				temperature: 0.1,
				maxTokens: 50,
			});

			const type = response.content.trim().toLowerCase();

			const validTypes: VisionAnalysisResult["diagramType"][] = [
				"flowchart",
				"architecture",
				"chart",
				"table",
				"other",
				null,
			];

			return validTypes.find((t) => t === type) || null;
		} catch (error) {
			logger.error({ error }, "Diagram identification failed");
			return null;
		}
	}

	/**
	 * Generate structured description of diagram
	 *
	 * @param image - Diagram image
	 * @returns Structured description
	 */
	async describeDiagram(image: ExtractedImage | PDFPageImage): Promise<{
		type: string;
		description: string;
		elements: string[];
		relationships: string[];
	}> {
		logger.debug(
			{ imageId: "id" in image ? image.id : `page-${image.pageNumber}` },
			"Describing diagram",
		);

		try {
			const messages: AIMessage[] = [
				{
					role: "user",
					content: `
Analyze this diagram and provide a structured description in this format:

TYPE: [type of diagram]
DESCRIPTION: [brief description of what the diagram shows]
ELEMENTS:
- [element 1]
- [element 2]
...
RELATIONSHIPS:
- [relationship 1]
- [relationship 2]
...

Be concise but comprehensive.
          `.trim(),
					images: [`data:${image.mimeType};base64,${image.base64}`],
				},
			];

			const response = await this.aiService.chat(messages, {
				temperature: 0.2,
				maxTokens: 1024,
			});

			return this.parseDiagramDescription(response.content);
		} catch (error) {
			logger.error({ error }, "Diagram description failed");
			return {
				type: "unknown",
				description: "Failed to analyze diagram",
				elements: [],
				relationships: [],
			};
		}
	}

	/**
	 * Build default analysis prompt
	 */
	private buildAnalysisPrompt(): string {
		return `
Analyze this image in detail and provide:
1. A comprehensive description of what the image contains
2. Any text visible in the image (OCR)
3. If it's a diagram, identify its type and key elements

Format your response as:

DESCRIPTION:
[your description here]

TEXT:
[extracted text, or "none" if no text]

DIAGRAM_TYPE:
[flowchart|architecture|chart|table|other|none]

ELEMENTS:
- [element 1]
- [element 2]
    `.trim();
	}

	/**
	 * Parse analysis response
	 */
	private parseAnalysisResponse(content: string): VisionAnalysisResult {
		const lines = content.split("\n");
		let description = "";
		let extractedText = "";
		let diagramType: VisionAnalysisResult["diagramType"] = null;
		const elements: string[] = [];

		let currentSection: "description" | "text" | "diagram" | "elements" | null = null;

		for (const line of lines) {
			const trimmed = line.trim();

			if (trimmed.startsWith("DESCRIPTION:")) {
				currentSection = "description";
				description = trimmed.replace("DESCRIPTION:", "").trim();
			} else if (trimmed.startsWith("TEXT:")) {
				currentSection = "text";
				extractedText = trimmed.replace("TEXT:", "").trim();
			} else if (trimmed.startsWith("DIAGRAM_TYPE:")) {
				currentSection = "diagram";
				const type = trimmed.replace("DIAGRAM_TYPE:", "").trim().toLowerCase();
				const validTypes: VisionAnalysisResult["diagramType"][] = [
					"flowchart",
					"architecture",
					"chart",
					"table",
					"other",
				];
				diagramType = validTypes.find((t) => t === type) || null;
			} else if (trimmed.startsWith("ELEMENTS:")) {
				currentSection = "elements";
			} else if (trimmed.startsWith("-") && currentSection === "elements") {
				elements.push(trimmed.substring(1).trim());
			} else if (currentSection === "description" && trimmed) {
				description += ` ${trimmed}`;
			} else if (currentSection === "text" && trimmed && extractedText === "none") {
				extractedText = trimmed;
			}
		}

		// Clean up extracted text
		if (extractedText === "none" || extractedText === "null") {
			extractedText = undefined;
		}

		return {
			description: description.trim(),
			extractedText,
			diagramType,
			elements: elements.length > 0 ? elements : undefined,
			confidence: description.length > 20 ? 0.8 : 0.5,
			processingTimeMs: 0, // Will be set by caller
		};
	}

	/**
	 * Parse diagram description
	 */
	private parseDiagramDescription(content: string): {
		type: string;
		description: string;
		elements: string[];
		relationships: string[];
	} {
		const lines = content.split("\n");
		let type = "unknown";
		let description = "";
		const elements: string[] = [];
		const relationships: string[] = [];

		let currentSection: "type" | "description" | "elements" | "relationships" | null = null;

		for (const line of lines) {
			const trimmed = line.trim();

			if (trimmed.startsWith("TYPE:")) {
				currentSection = "type";
				type = trimmed.replace("TYPE:", "").trim();
			} else if (trimmed.startsWith("DESCRIPTION:")) {
				currentSection = "description";
				description = trimmed.replace("DESCRIPTION:", "").trim();
			} else if (trimmed.startsWith("ELEMENTS:")) {
				currentSection = "elements";
			} else if (trimmed.startsWith("RELATIONSHIPS:")) {
				currentSection = "relationships";
			} else if (trimmed.startsWith("-") && currentSection === "elements") {
				elements.push(trimmed.substring(1).trim());
			} else if (trimmed.startsWith("-") && currentSection === "relationships") {
				relationships.push(trimmed.substring(1).trim());
			} else if (currentSection === "description" && trimmed) {
				description += ` ${trimmed}`;
			}
		}

		return {
			type,
			description: description.trim(),
			elements,
			relationships,
		};
	}

	/**
	 * Check if vision service is available
	 */
	async isAvailable(): Promise<boolean> {
		const providers = await this.aiService.getAvailableProviders();
		// Check if any vision-capable provider is available
		return providers.length > 0;
	}
}

// Singleton instance
let visionServiceInstance: VisionService | null = null;

/**
 * Get vision service singleton
 */
export function getVisionService(): VisionService {
	if (!visionServiceInstance) {
		visionServiceInstance = new VisionService();
	}
	return visionServiceInstance;
}

/**
 * Reset vision service singleton
 */
export function resetVisionService(): void {
	visionServiceInstance = null;
}
