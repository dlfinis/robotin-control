/**
 * PDF Image Extractor
 *
 * Extracts images and pages from PDF documents for multi-modal processing.
 * Converts PDF pages to images for vision model analysis.
 *
 * @module Alfrederix/MultiModal
 */

import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getLogger } from "@/utils/logger";

const logger = getLogger().child({ module: "PDFImageExtractor" });

/**
 * Extracted image from PDF
 */
export interface ExtractedImage {
	/** Unique image ID */
	id: string;
	/** Page number (1-based) */
	pageNumber: number;
	/** Image format */
	format: "png" | "jpg";
	/** Base64 encoded image data */
	base64: string;
	/** Image dimensions */
	dimensions: {
		width: number;
		height: number;
	};
	/** MIME type */
	mimeType: string;
	/** Optional description extracted from surrounding text */
	context?: string;
}

/**
 * PDF page as image
 */
export interface PDFPageImage {
	/** Page number (1-based) */
	pageNumber: number;
	/** Base64 encoded image */
	base64: string;
	/** Format */
	format: "png";
	/** MIME type */
	mimeType: string;
	/** Dimensions */
	dimensions: {
		width: number;
		height: number;
	};
}

/**
 * Options for image extraction
 */
export interface ExtractionOptions {
	/** DPI for page rendering (default: 150) */
	dpi?: number;
	/** Image format (default: png) */
	format?: "png" | "jpg";
	/** Page range to extract (default: all) */
	pageRange?: {
		start: number;
		end: number;
	};
	/** Maximum dimension in pixels (default: 2048) */
	maxDimension?: number;
}

/**
 * PDF Image Extractor
 *
 * Provides functionality to:
 * 1. Convert PDF pages to images
 * 2. Extract embedded images from PDFs
 * 3. Generate previews/thumbnails
 */
export class PDFImageExtractor {
	private options: Required<ExtractionOptions>;

	constructor(options: ExtractionOptions = {}) {
		this.options = {
			dpi: 150,
			format: "png",
			maxDimension: 2048,
			...options,
		};
	}

	/**
	 * Convert PDF pages to images
	 *
	 * @param pdfPath - Path to PDF file
	 * @returns Array of page images
	 */
	async convertPagesToImages(pdfPath: string): Promise<PDFPageImage[]> {
		const startTime = Date.now();
		logger.info({ pdfPath }, "Converting PDF pages to images");

		try {
			// Check if pdftoppm is available
			const hasPdftoppm = await this.checkCommand("pdftoppm");

			if (!hasPdftoppm) {
				logger.warn("pdftoppm not available, using fallback method");
				return this.fallbackPageExtraction(pdfPath);
			}

			const pages = await this.extractWithPdftoppm(pdfPath);

			const duration = Date.now() - startTime;
			logger.info(
				{ pdfPath, pageCount: pages.length, durationMs: duration },
				"PDF pages converted to images",
			);

			return pages;
		} catch (error) {
			logger.error({ error, pdfPath }, "Failed to convert PDF pages");
			throw error;
		}
	}

	/**
	 * Extract embedded images from PDF
	 *
	 * @param pdfPath - Path to PDF file
	 * @returns Array of extracted images
	 */
	async extractEmbeddedImages(pdfPath: string): Promise<ExtractedImage[]> {
		logger.info({ pdfPath }, "Extracting embedded images from PDF");

		try {
			// Check if pdfimages is available
			const hasPdfimages = await this.checkCommand("pdfimages");

			if (!hasPdfimages) {
				logger.warn("pdfimages not available, skipping embedded image extraction");
				return [];
			}

			return this.extractWithPdfimages(pdfPath);
		} catch (error) {
			logger.error({ error, pdfPath }, "Failed to extract embedded images");
			return []; // Return empty on error, don't fail the whole process
		}
	}

	/**
	 * Extract pages using pdftoppm (poppler-utils)
	 */
	private async extractWithPdftoppm(pdfPath: string): Promise<PDFPageImage[]> {
		const tempDir = await this.createTempDir();
		const pages: PDFPageImage[] = [];

		try {
			// Build pdftoppm command
			const outputPrefix = join(tempDir, "page");
			const dpi = this.options.dpi;
			const format = this.options.format;

			// Execute pdftoppm
			const command = ["pdftoppm", `-${format}`, "-r", dpi.toString(), pdfPath, outputPrefix];

			const proc = Bun.spawn(command, {
				stdout: "pipe",
				stderr: "pipe",
			});

			const exitCode = await proc.exited;

			if (exitCode !== 0) {
				const stderr = await new Response(proc.stderr).text();
				throw new Error(`pdftoppm failed: ${stderr}`);
			}

			// Read generated images
			const files = await fs.readdir(tempDir);
			const imageFiles = files
				.filter((f) => f.startsWith("page") && f.endsWith(`.${format}`))
				.sort();

			for (let i = 0; i < imageFiles.length; i++) {
				const filePath = join(tempDir, imageFiles[i]);
				const imageData = await fs.readFile(filePath);

				// Get dimensions (simplified - in production use sharp or similar)
				const dimensions = await this.getImageDimensions(imageData);

				pages.push({
					pageNumber: i + 1,
					base64: imageData.toString("base64"),
					format: "png",
					mimeType: `image/${format}`,
					dimensions,
				});
			}

			return pages;
		} finally {
			// Cleanup temp directory
			await this.cleanupTempDir(tempDir);
		}
	}

	/**
	 * Extract embedded images using pdfimages
	 */
	private async extractWithPdfimages(pdfPath: string): Promise<ExtractedImage[]> {
		const tempDir = await this.createTempDir();
		const images: ExtractedImage[] = [];

		try {
			const outputPrefix = join(tempDir, "img");

			// Execute pdfimages
			const command = ["pdfimages", "-all", pdfPath, outputPrefix];

			const proc = Bun.spawn(command, {
				stdout: "pipe",
				stderr: "pipe",
			});

			const exitCode = await proc.exited;

			if (exitCode !== 0) {
				const stderr = await new Response(proc.stderr).text();
				throw new Error(`pdfimages failed: ${stderr}`);
			}

			// Read extracted images
			const files = await fs.readdir(tempDir);
			const imageFiles = files.filter((f) => f.startsWith("img") && !f.endsWith(".txt"));

			for (let i = 0; i < imageFiles.length; i++) {
				const filePath = join(tempDir, imageFiles[i]);
				const imageData = await fs.readFile(filePath);

				// Detect format from file extension
				const ext = filePath.split(".").pop()?.toLowerCase() || "png";
				const format = ext === "jpg" || ext === "jpeg" ? "jpg" : "png";

				const dimensions = await this.getImageDimensions(imageData);

				images.push({
					id: `pdf-img-${i + 1}`,
					pageNumber: 0, // Unknown page for embedded images
					format,
					base64: imageData.toString("base64"),
					dimensions,
					mimeType: `image/${format}`,
				});
			}

			return images;
		} finally {
			await this.cleanupTempDir(tempDir);
		}
	}

	/**
	 * Fallback method when poppler tools are not available
	 * Returns empty array with warning
	 */
	private async fallbackPageExtraction(pdfPath: string): Promise<PDFPageImage[]> {
		logger.warn(
			{ pdfPath },
			"Poppler tools not available. Install poppler-utils for PDF image extraction.",
		);

		// In a production environment, you could:
		// 1. Use a cloud service API
		// 2. Use pdf.js with canvas
		// 3. Use a WASM-based solution

		return [];
	}

	/**
	 * Check if a command is available
	 */
	private async checkCommand(command: string): Promise<boolean> {
		try {
			const proc = Bun.spawn(["which", command], {
				stdout: "pipe",
				stderr: "pipe",
			});

			const exitCode = await proc.exited;
			return exitCode === 0;
		} catch {
			return false;
		}
	}

	/**
	 * Create temporary directory
	 */
	private async createTempDir(): Promise<string> {
		const tempDir = join(
			tmpdir(),
			`pdf-extract-${Date.now()}-${Math.random().toString(36).slice(2)}`,
		);
		await fs.mkdir(tempDir, { recursive: true });
		return tempDir;
	}

	/**
	 * Cleanup temporary directory
	 */
	private async cleanupTempDir(tempDir: string): Promise<void> {
		try {
			const files = await fs.readdir(tempDir);
			for (const file of files) {
				await fs.unlink(join(tempDir, file));
			}
			await fs.rmdir(tempDir);
		} catch (error) {
			logger.warn({ error, tempDir }, "Failed to cleanup temp directory");
		}
	}

	/**
	 * Get image dimensions from buffer
	 * Simple implementation - in production use sharp or similar
	 */
	private async getImageDimensions(buffer: Buffer): Promise<{ width: number; height: number }> {
		// Check for PNG signature
		if (buffer[0] === 0x89 && buffer[1] === 0x50) {
			// PNG dimensions are at bytes 16-24
			const width = buffer.readUInt32BE(16);
			const height = buffer.readUInt32BE(20);
			return { width, height };
		}

		// Check for JPEG (SOF0 marker)
		if (buffer[0] === 0xff && buffer[1] === 0xd8) {
			// Simple JPEG dimension extraction
			for (let i = 0; i < buffer.length - 10; i++) {
				if (buffer[i] === 0xff && (buffer[i + 1] === 0xc0 || buffer[i + 1] === 0xc2)) {
					const height = buffer.readUInt16BE(i + 5);
					const width = buffer.readUInt16BE(i + 7);
					return { width, height };
				}
			}
		}

		// Default dimensions if we can't detect
		return { width: 0, height: 0 };
	}

	/**
	 * Check if PDF image extraction is available
	 */
	async isAvailable(): Promise<boolean> {
		return await this.checkCommand("pdftoppm");
	}

	/**
	 * Get extraction capabilities
	 */
	getCapabilities(): {
		canConvertPages: boolean;
		canExtractImages: boolean;
		toolsAvailable: string[];
	} {
		return {
			canConvertPages: true, // Always can try
			canExtractImages: true,
			toolsAvailable: ["pdftoppm", "pdfimages"],
		};
	}
}

// Singleton instance
let extractorInstance: PDFImageExtractor | null = null;

/**
 * Get PDF image extractor singleton
 */
export function getPDFImageExtractor(options?: ExtractionOptions): PDFImageExtractor {
	if (!extractorInstance) {
		extractorInstance = new PDFImageExtractor(options);
	}
	return extractorInstance;
}

/**
 * Reset PDF image extractor singleton
 */
export function resetPDFImageExtractor(): void {
	extractorInstance = null;
}
