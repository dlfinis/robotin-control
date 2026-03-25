/**
 * Audio file ingestion source for Alfrederix
 * Processes local audio files (WAV, MP3, OGG, M4A, etc.)
 * @module Alfrederix Ingestion
 */

import { basename, extname } from "node:path";
import type { IngestResult } from "@/core/ingestion.service";
import { getIngestionService } from "@/core/ingestion.service";
import { createAudioProcessor } from "@/core/processing/audio";
import type { ProjectId } from "@/models/types";
import { getLogger } from "@/utils/logger";
import type { AudioIngestOptions, MultimediaMetadata, SourceParams } from "./base.source";
import { type IngestionSource, IngestionSourceError, reportProgress } from "./base.source";

const logger = getLogger().child({ module: "AudioSource" });

/**
 * Parameters for audio file ingestion
 */
export interface AudioIngestParams extends SourceParams {
	/** Path to local audio file */
	filePath: string;
	/** Optional title override */
	title?: string;
	/** Optional description */
	description?: string;
	/** Audio processing options */
	audioOptions?: AudioIngestOptions;
}

/**
 * Local audio file ingestion source
 *
 * Supported formats:
 * - WAV
 * - MP3
 * - OGG/Vorbis
 * - M4A/AAC
 * - FLAC
 * - WebM
 */
export class AudioSource implements IngestionSource {
	readonly type = "audio";
	readonly name = "Audio File";

	private audioProcessor = createAudioProcessor({
		apiKey: process.env.GROQ_API_KEY || "",
	});
	private ingestionService = getIngestionService();

	/**
	 * Ingest a local audio file into the system
	 *
	 * Process:
	 * 1. Validate file exists and format
	 * 2. Transcribe audio with Groq Whisper
	 * 3. Create document with transcript
	 * 4. Run through standard ingestion pipeline
	 *
	 * @param projectId - Target project ID
	 * @param params - File path and options
	 * @returns Ingestion result
	 */
	async ingest(projectId: ProjectId, params: AudioIngestParams): Promise<IngestResult> {
		const startTime = Date.now();

		logger.info({ filePath: params.filePath, projectId }, "Starting audio file ingestion");

		try {
			// Validate
			this.validateParams(params);

			// Extract metadata from file
			const metadata = await this.extractMetadata(params);

			// Process audio
			await reportProgress(params.onProgress, {
				stage: "processing",
				percent: 20,
				message: "Transcribing audio...",
			});

			const audioResult = await this.audioProcessor.process(
				params.filePath,
				{
					language: params.audioOptions?.language,
					model: params.audioOptions?.model,
					prompt: params.audioOptions?.prompt,
					enableDiarization: params.audioOptions?.enableDiarization,
					numSpeakers: params.audioOptions?.numSpeakers,
				},
				async (progress) => {
					const percent = 20 + Math.floor(progress.percent * 0.6);
					await reportProgress(params.onProgress, {
						stage: progress.stage as SourceParams["onProgress"],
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

			// Create document
			const documentContent = this.formatDocumentContent(metadata, audioResult.transcript);

			// Ingest through standard pipeline
			await reportProgress(params.onProgress, {
				stage: "chunking",
				percent: 80,
				message: "Processing document...",
			});

			const fileName = `${this.sanitizeFileName(metadata.title)}.md`;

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

			const totalTime = Date.now() - startTime;

			await reportProgress(params.onProgress, {
				stage: "completed",
				percent: 100,
				message: `Completed in ${(totalTime / 1000).toFixed(1)}s`,
			});

			logger.info(
				{
					documentId: result.documentId,
					chunkCount: result.chunkCount,
					totalTimeMs: totalTime,
				},
				"Audio file ingestion completed",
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
	 * Validate audio file path and format
	 */
	validateParams(params: AudioIngestParams): boolean {
		if (!params.filePath || typeof params.filePath !== "string") {
			throw new IngestionSourceError("File path is required", this.type, "validating");
		}

		// Validate format
		const ext = extname(params.filePath).toLowerCase();
		const supportedFormats = [".wav", ".mp3", ".ogg", ".m4a", ".flac", ".webm"];

		if (!supportedFormats.includes(ext)) {
			throw new IngestionSourceError(
				`Unsupported audio format: ${ext}. Supported: ${supportedFormats.join(", ")}`,
				this.type,
				"validating",
			);
		}

		return true;
	}

	/**
	 * Extract metadata from file
	 */
	private async extractMetadata(params: AudioIngestParams): Promise<MultimediaMetadata> {
		try {
			const fs = await import("node:fs");
			const stats = fs.statSync(params.filePath);

			// Extract title from filename or use provided
			const fileName = basename(params.filePath, extname(params.filePath));
			const title = params.title || fileName;

			return {
				title,
				description: params.description,
				fileSize: stats.size,
			};
		} catch (error) {
			logger.warn({ error }, "Failed to extract file metadata");

			return {
				title: params.title || basename(params.filePath),
				description: params.description,
			};
		}
	}

	/**
	 * Format transcript into document content
	 */
	private formatDocumentContent(
		metadata: MultimediaMetadata,
		transcript: {
			text: string;
			segments: Array<{ start: number; end: number; text: string }>;
			language: string;
		},
	): string {
		const lines: string[] = [];

		// Header
		lines.push(`# ${metadata.title || "Audio Transcript"}`);
		lines.push("");

		if (metadata.description) {
			lines.push(`**Description:** ${metadata.description}`);
		}

		if (metadata.fileSize) {
			const sizeMB = (metadata.fileSize / 1024 / 1024).toFixed(2);
			lines.push(`**File Size:** ${sizeMB} MB`);
		}

		lines.push(`**Language:** ${transcript.language}`);
		lines.push("");
		lines.push("---");
		lines.push("");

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
	 * Sanitize filename
	 */
	private sanitizeFileName(name: string): string {
		return name
			.replace(/[^a-zA-Z0-9\s-]/g, "")
			.replace(/\s+/g, "-")
			.substring(0, 100);
	}

	/**
	 * Wrap errors in IngestionSourceError
	 */
	private wrapError(error: unknown): IngestionSourceError {
		if (error instanceof IngestionSourceError) {
			return error;
		}

		const message = error instanceof Error ? error.message : "Unknown error";

		return new IngestionSourceError(
			`Audio ingestion failed: ${message}`,
			this.type,
			"processing",
			error instanceof Error ? error : undefined,
		);
	}
}

/**
 * Factory function to create AudioSource
 */
export function createAudioSource(): AudioSource {
	return new AudioSource();
}
