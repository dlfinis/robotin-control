/**
 * YouTube ingestion source for Alfrederix
 * Downloads audio and metadata from YouTube videos using yt-dlp
 * @module Alfrederix Ingestion
 */

import { randomUUID } from "node:crypto";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import type { IngestResult } from "@/core/ingestion.service";
import { getIngestionService } from "@/core/ingestion.service";
import { createAudioProcessor } from "@/core/processing/audio";
import type { ProjectId } from "@/models/types";
import { getLogger } from "@/utils/logger";
import youtubeDl from "youtube-dl-exec";
import type {
	AudioIngestOptions,
	ExtractionResult,
	MultimediaMetadata,
	SourceParams,
	SourceProgress,
} from "./base.source";
import { type IngestionSource, IngestionSourceError, reportProgress } from "./base.source";

const logger = getLogger().child({ module: "YouTubeSource" });

/**
 * Parameters for YouTube ingestion
 */
export interface YouTubeIngestParams extends SourceParams {
	/** YouTube video URL */
	url: string;
	/** Audio processing options */
	audioOptions?: AudioIngestOptions;
	/** Output directory for downloads */
	outputDir?: string;
}

/**
 * Raw metadata from yt-dlp
 */
interface YtDlpMetadata {
	id: string;
	title: string;
	description?: string;
	uploader?: string;
	duration?: number;
	thumbnail?: string;
	upload_date?: string;
	webpage_url?: string;
	original_url?: string;
	language?: string;
	tags?: string[];
	categories?: string[];
	channel?: string;
	channel_url?: string;
}

/**
 * YouTube video ingestion source
 *
 * Features:
 * - Downloads best quality audio (local, no API key needed)
 * - Extracts metadata (title, description, author, etc.)
 * - Transcribes audio using Groq Whisper
 * - Integrates with existing IngestionService
 */
export class YouTubeSource implements IngestionSource {
	readonly type = "youtube";
	readonly name = "YouTube Video";

	private tempDir: string;
	private audioProcessor = createAudioProcessor({
		apiKey: process.env.GROQ_API_KEY || "",
	});
	private ingestionService = getIngestionService();

	constructor(tempDir?: string) {
		this.tempDir = tempDir || join(process.cwd(), "tmp", "youtube");
	}

	/**
	 * Ingest a YouTube video into the system
	 *
	 * Process:
	 * 1. Validate YouTube URL
	 * 2. Download audio with yt-dlp (local)
	 * 3. Extract metadata
	 * 4. Transcribe audio with Groq Whisper
	 * 5. Create document with transcript
	 * 6. Run through standard ingestion pipeline
	 *
	 * @param projectId - Target project ID
	 * @param params - YouTube URL and options
	 * @returns Ingestion result
	 */
	async ingest(projectId: ProjectId, params: YouTubeIngestParams): Promise<IngestResult> {
		const startTime = Date.now();

		logger.info({ url: params.url, projectId }, "Starting YouTube ingestion");

		try {
			// Validate params
			this.validateParams(params);

			// Step 1: Download and extract
			await reportProgress(params.onProgress, {
				stage: "downloading",
				percent: 10,
				message: "Downloading audio from YouTube...",
			});

			const extraction = await this.extractAudio(params);

			logger.info(
				{
					videoId: extraction.metadata.sourceUrl,
					title: extraction.metadata.title,
					duration: extraction.metadata.duration,
				},
				"YouTube audio extracted",
			);

			// Step 2: Transcribe audio
			await reportProgress(params.onProgress, {
				stage: "processing",
				percent: 40,
				message: "Transcribing audio...",
			});

			const audioResult = await this.audioProcessor.process(
				extraction.audioPath,
				{
					language: params.audioOptions?.language,
					model: params.audioOptions?.model,
					prompt: params.audioOptions?.prompt,
					enableDiarization: false, // Future: add diarization
				},
				async (progress) => {
					// Map audio progress to source progress
					const percent = 40 + Math.floor(progress.percent * 0.4);
					await reportProgress(params.onProgress, {
						stage: "processing",
						percent,
						message: progress.message,
					});
				},
			);

			logger.info(
				{
					transcriptLength: audioResult.transcript.text.length,
					language: audioResult.transcript.language,
					segments: audioResult.transcript.segments.length,
				},
				"Audio transcribed",
			);

			// Step 3: Create document content
			const documentContent = this.formatDocumentContent(
				extraction.metadata,
				audioResult.transcript,
			);

			// Step 4: Ingest through standard pipeline
			await reportProgress(params.onProgress, {
				stage: "chunking",
				percent: 80,
				message: "Processing document...",
			});

			const fileName = `${this.sanitizeFileName(extraction.metadata.title || "youtube-video")}.md`;

			const result = await this.ingestionService.ingestDocument(
				projectId,
				fileName,
				Buffer.from(documentContent),
				{
					chunkSize: 512,
					chunkOverlap: 50,
					preserveCodeBlocks: false,
				},
			);

			// Cleanup temp files
			await this.cleanup(extraction);

			const totalTime = Date.now() - startTime;

			await reportProgress(params.onProgress, {
				stage: "completed",
				percent: 100,
				message: `Completed in ${(totalTime / 1000).toFixed(1)}s`,
				metadata: {
					title: extraction.metadata.title,
					duration: extraction.metadata.duration,
					language: audioResult.transcript.language,
				},
			});

			logger.info(
				{
					documentId: result.documentId,
					chunkCount: result.chunkCount,
					totalTimeMs: totalTime,
				},
				"YouTube ingestion completed",
			);

			return result;
		} catch (error) {
			await reportProgress(params.onProgress, {
				stage: "error",
				percent: 0,
				message: error instanceof Error ? error.message : "Unknown error occurred",
				error: error instanceof Error ? error.message : "Unknown error",
			});

			throw this.wrapError(error);
		}
	}

	/**
	 * Validate YouTube URL format
	 */
	validateParams(params: YouTubeIngestParams): boolean {
		if (!params.url || typeof params.url !== "string") {
			throw new IngestionSourceError("YouTube URL is required", this.type, "validating");
		}

		// Basic YouTube URL validation
		const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\/.+/;
		if (!youtubeRegex.test(params.url)) {
			throw new IngestionSourceError(`Invalid YouTube URL: ${params.url}`, this.type, "validating");
		}

		return true;
	}

	/**
	 * Extract audio and metadata from YouTube
	 */
	private async extractAudio(params: YouTubeIngestParams): Promise<ExtractionResult> {
		const videoId = randomUUID();
		const outputDir = params.outputDir || join(this.tempDir, videoId);

		// Ensure output directory exists
		await mkdir(outputDir, { recursive: true });

		try {
			// Download with yt-dlp via youtube-dl-exec
			const result = await youtubeDl(params.url, {
				extractAudio: true,
				audioFormat: "wav",
				audioQuality: 0, // Best quality
				output: join(outputDir, "%(id)s.%(ext)s"),
				writeInfoJson: true,
				writeThumbnail: true,
				noWarnings: true,
				preferFreeFormats: true,
				// Add cookies if needed for age-restricted videos
				...(process.env.YOUTUBE_COOKIES && {
					cookies: process.env.YOUTUBE_COOKIES,
				}),
			});

			// Parse metadata from info json
			const infoPath = join(outputDir, "*.info.json");
			const metadata = await this.parseMetadata(outputDir, params.url);

			// Find downloaded audio file
			const audioPath = join(outputDir, `${metadata.id}.wav`);

			return {
				audioPath,
				metadata,
				tempFiles: [outputDir],
			};
		} catch (error) {
			// Cleanup on error
			await this.cleanupDir(outputDir);
			throw error;
		}
	}

	/**
	 * Parse metadata from yt-dlp output
	 */
	private async parseMetadata(outputDir: string, originalUrl: string): Promise<MultimediaMetadata> {
		try {
			const fs = await import("node:fs");
			const path = await import("node:path");

			// Find info json file
			const files = fs.readdirSync(outputDir);
			const infoFile = files.find((f) => f.endsWith(".info.json"));

			if (!infoFile) {
				throw new Error("Metadata file not found");
			}

			const info: YtDlpMetadata = JSON.parse(
				fs.readFileSync(path.join(outputDir, infoFile), "utf-8"),
			);

			// Parse upload date
			let publishedAt: Date | undefined;
			if (info.upload_date) {
				// Format: YYYYMMDD
				publishedAt = new Date(
					`${info.upload_date.slice(0, 4)}-${info.upload_date.slice(4, 6)}-${info.upload_date.slice(6, 8)}`,
				);
			}

			// Find thumbnail
			const thumbnailFile = files.find((f) => f.match(/\.(jpg|jpeg|png|webp)$/));

			return {
				id: info.id,
				sourceUrl: originalUrl,
				title: info.title,
				description: info.description,
				author: info.uploader || info.channel,
				duration: info.duration,
				thumbnail: thumbnailFile ? path.join(outputDir, thumbnailFile) : undefined,
				publishedAt,
				tags: info.tags || info.categories,
				language: info.language,
			};
		} catch (error) {
			logger.warn({ error }, "Failed to parse full metadata, using basic");

			// Fallback to basic metadata
			return {
				sourceUrl: originalUrl,
				title: "YouTube Video",
			};
		}
	}

	/**
	 * Format transcript and metadata into document content
	 */
	private formatDocumentContent(
		metadata: MultimediaMetadata,
		transcript: {
			text: string;
			segments: Array<{ start: number; end: number; text: string }>;
		},
	): string {
		const lines: string[] = [];

		// Header with metadata
		lines.push(`# ${metadata.title || "YouTube Video Transcript"}`);
		lines.push("");

		if (metadata.author) {
			lines.push(`**Author:** ${metadata.author}`);
		}

		if (metadata.sourceUrl) {
			lines.push(`**Source:** ${metadata.sourceUrl}`);
		}

		if (metadata.duration) {
			const minutes = Math.floor(metadata.duration / 60);
			const seconds = metadata.duration % 60;
			lines.push(`**Duration:** ${minutes}:${seconds.toString().padStart(2, "0")}`);
		}

		if (metadata.publishedAt) {
			lines.push(`**Published:** ${metadata.publishedAt.toDateString()}`);
		}

		if (metadata.language) {
			lines.push(`**Language:** ${metadata.language}`);
		}

		if (metadata.tags && metadata.tags.length > 0) {
			lines.push(`**Tags:** ${metadata.tags.join(", ")}`);
		}

		lines.push("");
		lines.push("---");
		lines.push("");

		// Description
		if (metadata.description) {
			lines.push("## Description");
			lines.push("");
			lines.push(metadata.description);
			lines.push("");
			lines.push("---");
			lines.push("");
		}

		// Transcript with timestamps
		lines.push("## Transcript");
		lines.push("");

		for (const segment of transcript.segments) {
			const timestamp = this.formatTimestamp(segment.start);
			lines.push(`**[${timestamp}]** ${segment.text.trim()}`);
			lines.push("");
		}

		return lines.join("\n");
	}

	/**
	 * Format seconds to MM:SS timestamp
	 */
	private formatTimestamp(seconds: number): string {
		const mins = Math.floor(seconds / 60);
		const secs = Math.floor(seconds % 60);
		return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
	}

	/**
	 * Sanitize filename for filesystem
	 */
	private sanitizeFileName(name: string): string {
		return name
			.replace(/[^a-zA-Z0-9\s-]/g, "")
			.replace(/\s+/g, "-")
			.substring(0, 100);
	}

	/**
	 * Cleanup temporary files
	 */
	private async cleanup(extraction: ExtractionResult): Promise<void> {
		for (const file of extraction.tempFiles) {
			await this.cleanupDir(file);
		}
	}

	/**
	 * Remove directory recursively
	 */
	private async cleanupDir(dir: string): Promise<void> {
		try {
			await rm(dir, { recursive: true, force: true });
		} catch (error) {
			logger.warn({ error, dir }, "Failed to cleanup temp directory");
		}
	}

	/**
	 * Wrap errors in IngestionSourceError
	 */
	private wrapError(error: unknown): IngestionSourceError {
		if (error instanceof IngestionSourceError) {
			return error;
		}

		const message = error instanceof Error ? error.message : "Unknown error";

		// Detect common YouTube errors
		if (message.includes("unavailable")) {
			return new IngestionSourceError(
				"Video is unavailable or private",
				this.type,
				"downloading",
				error instanceof Error ? error : undefined,
			);
		}

		if (message.includes("age")) {
			return new IngestionSourceError(
				"Video is age-restricted",
				this.type,
				"downloading",
				error instanceof Error ? error : undefined,
			);
		}

		return new IngestionSourceError(
			`YouTube ingestion failed: ${message}`,
			this.type,
			"processing",
			error instanceof Error ? error : undefined,
		);
	}
}

/**
 * Factory function to create YouTubeSource
 */
export function createYouTubeSource(tempDir?: string): YouTubeSource {
	return new YouTubeSource(tempDir);
}
