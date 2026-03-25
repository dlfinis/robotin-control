/**
 * Base interface for all ingestion sources
 * @module Alfrederix Ingestion
 */

import type { IngestResult } from "@/core/ingestion.service";
import type { ProjectId } from "@/models/types";

/**
 * Base interface that all ingestion sources must implement
 */
export interface IngestionSource {
	/**
	 * Unique identifier for the source type
	 */
	readonly type: string;

	/**
	 * Human-readable name of the source
	 */
	readonly name: string;

	/**
	 * Ingest content from this source into a project
	 *
	 * @param projectId - Target project ID
	 * @param params - Source-specific parameters
	 * @returns Ingestion result with document info
	 * @throws Error if ingestion fails
	 */
	ingest(projectId: ProjectId, params: SourceParams): Promise<IngestResult>;

	/**
	 * Validate source parameters before ingestion
	 *
	 * @param params - Parameters to validate
	 * @returns True if valid, throws error otherwise
	 */
	validateParams(params: SourceParams): boolean;
}

/**
 * Base parameters for all sources
 */
export interface SourceParams {
	/** Optional callback for progress updates */
	onProgress?: (progress: SourceProgress) => void | Promise<void>;
}

/**
 * Progress information during ingestion
 */
export interface SourceProgress {
	/** Current stage */
	stage:
		| "validating"
		| "downloading"
		| "processing"
		| "chunking"
		| "embedding"
		| "completed"
		| "error";
	/** Progress percentage (0-100) */
	percent: number;
	/** Human-readable message */
	message?: string;
	/** Error message if stage is 'error' */
	error?: string;
	/** Additional metadata */
	metadata?: Record<string, unknown>;
}

/**
 * Metadata extracted from multimedia sources
 */
export interface MultimediaMetadata {
	/** Original URL if applicable */
	sourceUrl?: string;
	/** Title of the content */
	title?: string;
	/** Description */
	description?: string;
	/** Author/Creator */
	author?: string;
	/** Duration in seconds */
	duration?: number;
	/** Thumbnail URL or path */
	thumbnail?: string;
	/** Publication date */
	publishedAt?: Date;
	/** Tags/Categories */
	tags?: string[];
	/** Language code */
	language?: string;
}

/**
 * Options for audio processing during ingestion
 */
export interface AudioIngestOptions {
	/** Target language (auto-detect if not specified) */
	language?: string;
	/** Enable speaker diarization (future) */
	enableDiarization?: boolean;
	/** Expected number of speakers */
	numSpeakers?: number;
	/** Model to use for transcription */
	model?: "whisper-large-v3-turbo" | "whisper-large-v3";
	/** Context prompt for transcription */
	prompt?: string;
}

/**
 * Result of multimedia extraction before processing
 */
export interface ExtractionResult {
	/** Path to extracted audio file */
	audioPath: string;
	/** Metadata extracted */
	metadata: MultimediaMetadata;
	/** Temporary files to clean up */
	tempFiles: string[];
}

/**
 * Error thrown by ingestion sources
 */
export class IngestionSourceError extends Error {
	/** Source type that threw the error */
	sourceType: string;
	/** Stage where error occurred */
	stage: string;
	/** Original error if any */
	cause?: Error;

	constructor(message: string, sourceType: string, stage: string, cause?: Error) {
		super(message);
		this.name = "IngestionSourceError";
		this.sourceType = sourceType;
		this.stage = stage;
		this.cause = cause;
	}
}

/**
 * Utility function to report progress safely
 */
export async function reportProgress(
	callback: SourceProgress["onProgress"],
	progress: SourceProgress,
): Promise<void> {
	if (callback) {
		try {
			await callback(progress);
		} catch {
			// Ignore progress callback errors
		}
	}
}
