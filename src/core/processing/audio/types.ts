/**
 * Types for audio processing module
 * @module Alfrederix Audio Processing
 */

/**
 * Supported audio formats
 */
export type AudioFormat = "wav" | "mp3" | "ogg" | "m4a" | "flac" | "webm";

/**
 * Audio file metadata
 */
export interface AudioMetadata {
	/** Duration in seconds */
	duration: number;
	/** Sample rate in Hz */
	sampleRate: number;
	/** Number of channels */
	channels: number;
	/** Bit depth */
	bitDepth?: number;
	/** File size in bytes */
	fileSize: number;
	/** Detected or specified language */
	language?: string;
}

/**
 * Single word with timing information
 */
export interface TranscriptWord {
	/** The word */
	word: string;
	/** Start time in seconds */
	start: number;
	/** End time in seconds */
	end: number;
	/** Confidence score (0-1) */
	confidence?: number;
}

/**
 * Segment of transcript (sentence/phrase)
 */
export interface TranscriptSegment {
	/** Segment ID */
	id: number;
	/** Segment text */
	text: string;
	/** Start time in seconds */
	start: number;
	/** End time in seconds */
	end: number;
	/** Words in this segment */
	words?: TranscriptWord[];
	/** Speaker ID (if diarization enabled) */
	speaker?: string;
}

/**
 * Complete audio transcript
 */
export interface AudioTranscript {
	/** Full transcribed text */
	text: string;
	/** Segments with timing */
	segments: TranscriptSegment[];
	/** Detected language (ISO 639-1) */
	language: string;
	/** Audio duration in seconds */
	duration: number;
	/** Processing metadata */
	metadata: {
		/** Model used for transcription */
		model: string;
		/** Processing time in ms */
		processingTimeMs: number;
		/** API provider used */
		provider: string;
	};
}

/**
 * Speaker information from diarization
 */
export interface Speaker {
	/** Speaker ID */
	id: string;
	/** Estimated gender (if available) */
	gender?: "male" | "female";
	/** Total speaking time in seconds */
	totalTimeSeconds: number;
	/** Number of segments */
	segmentCount: number;
}

/**
 * Result of audio processing including transcript and speakers
 */
export interface AudioProcessingResult {
	/** Transcript data */
	transcript: AudioTranscript;
	/** Detected speakers (if diarization enabled) */
	speakers?: Speaker[];
	/** Number of speakers detected */
	speakerCount?: number;
	/** Original audio metadata */
	audioMetadata: AudioMetadata;
}

/**
 * Options for audio processing
 */
export interface AudioProcessingOptions {
	/** Target language (auto-detect if not specified) */
	language?: string;
	/** Enable speaker diarization */
	enableDiarization?: boolean;
	/** Expected number of speakers (helps diarization) */
	numSpeakers?: number;
	/**
	 * Model to use for transcription
	 * @default 'whisper-large-v3-turbo'
	 */
	model?: "whisper-large-v3-turbo" | "whisper-large-v3";
	/**
	 * Prompt to guide transcription (e.g., specific terminology)
	 * Max 224 tokens
	 */
	prompt?: string;
	/**
	 * Temperature for transcription (0-1)
	 * @default 0
	 */
	temperature?: number;
	/**
	 * Response format
	 * @default 'verbose_json'
	 */
	responseFormat?: "json" | "verbose_json" | "text";
	/**
	 * Include word-level timestamps
	 * @default true
	 */
	wordTimestamps?: boolean;
}

/**
 * Configuration for audio processor
 */
export interface AudioProcessorConfig {
	/** Groq API key */
	apiKey: string;
	/**
	 * Timeout for API calls in ms
	 * @default 300000 (5 minutes)
	 */
	timeoutMs?: number;
	/**
	 * Maximum file size in bytes
	 * @default 26214400 (25MB)
	 */
	maxFileSizeBytes?: number;
	/**
	 * Temporary directory for processing
	 * @default system temp
	 */
	tempDir?: string;
	/**
	 * Enable debug logging
	 * @default false
	 */
	debug?: boolean;
}

/**
 * Progress callback for long operations
 */
export interface ProcessingProgress {
	/** Current stage */
	stage: "downloading" | "transcribing" | "processing" | "completed" | "error";
	/** Progress percentage (0-100) */
	percent: number;
	/** Optional message */
	message?: string;
	/** Error if stage is 'error' */
	error?: string;
}

export type ProgressCallback = (progress: ProcessingProgress) => void | Promise<void>;
