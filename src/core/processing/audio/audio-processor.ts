/**
 * Audio Processor for Alfrederix
 * Handles audio transcription and diarization
 * @module Alfrederix Audio Processing
 */

import { getLogger } from "@/utils/logger";
import { GroqTranscriptionClient, GroqTranscriptionError } from "./groq-transcription";
import type {
	AudioMetadata,
	AudioProcessingOptions,
	AudioProcessingResult,
	AudioProcessorConfig,
	ProcessingProgress,
	ProgressCallback,
} from "./types";

const logger = getLogger().child({ module: "AudioProcessor" });

/**
 * Audio processing error
 */
export class AudioProcessingError extends Error {
	/** Stage where error occurred */
	stage: string;
	/** Original error if any */
	cause?: Error;

	constructor(message: string, stage: string, cause?: Error) {
		super(message);
		this.name = "AudioProcessingError";
		this.stage = stage;
		this.cause = cause;
	}
}

/**
 * Process audio files for transcription and analysis
 *
 * Features:
 * - Transcription using Groq Whisper API
 * - Speaker diarization (planned for Phase 2)
 * - Progress tracking
 * - Error handling with detailed logging
 *
 * @example
 * ```typescript
 * const processor = new AudioProcessor({ apiKey: 'groq-key' });
 * const result = await processor.process('/path/to/audio.wav', {
 *   language: 'es',
 *   enableDiarization: true,
 * });
 * ```
 */
export class AudioProcessor {
	private config: Required<AudioProcessorConfig>;
	private groqClient: GroqTranscriptionClient;

	constructor(config: AudioProcessorConfig) {
		this.config = {
			apiKey: config.apiKey,
			timeoutMs: config.timeoutMs || 300000,
			maxFileSizeBytes: config.maxFileSizeBytes || 26214400, // 25MB
			tempDir: config.tempDir || "/tmp",
			debug: config.debug || false,
		};

		this.groqClient = new GroqTranscriptionClient({
			apiKey: this.config.apiKey,
			timeoutMs: this.config.timeoutMs,
		});

		logger.info(
			{
				maxFileSizeMB: this.config.maxFileSizeBytes / 1024 / 1024,
				timeoutMinutes: this.config.timeoutMs / 60000,
			},
			"AudioProcessor initialized",
		);
	}

	/**
	 * Process an audio file
	 *
	 * @param audioPath - Path to audio file
	 * @param options - Processing options
	 * @param onProgress - Optional progress callback
	 * @returns Processing result with transcript and metadata
	 * @throws AudioProcessingError if processing fails
	 */
	async process(
		audioPath: string,
		options: AudioProcessingOptions = {},
		onProgress?: ProgressCallback,
	): Promise<AudioProcessingResult> {
		const startTime = Date.now();

		logger.info(
			{
				audioPath,
				language: options.language,
				enableDiarization: options.enableDiarization,
			},
			"Starting audio processing",
		);

		try {
			// Step 1: Validate file
			await this.reportProgress(onProgress, {
				stage: "downloading",
				percent: 10,
				message: "Validating audio file...",
			});

			await this.validateFile(audioPath);

			// Step 2: Extract metadata
			const audioMetadata = await this.extractMetadata(audioPath);

			logger.debug(
				{
					audioMetadata,
					estimatedCost: this.groqClient.estimateCost(audioMetadata.duration),
				},
				"Audio metadata extracted",
			);

			// Step 3: Transcribe
			await this.reportProgress(onProgress, {
				stage: "transcribing",
				percent: 30,
				message: `Transcribing ${audioMetadata.duration.toFixed(1)}s of audio...`,
			});

			const transcript = await this.transcribe(audioPath, options);

			// Step 4: Process results
			await this.reportProgress(onProgress, {
				stage: "processing",
				percent: 80,
				message: "Processing transcript...",
			});

			const result: AudioProcessingResult = {
				transcript,
				audioMetadata,
			};

			// Step 5: Diarization (if enabled) - Phase 2
			if (options.enableDiarization) {
				logger.warn("Speaker diarization not yet implemented (planned for Phase 2)");
				// result.speakers = await this.diarize(audioPath, transcript);
			}

			const totalTime = Date.now() - startTime;

			await this.reportProgress(onProgress, {
				stage: "completed",
				percent: 100,
				message: `Completed in ${(totalTime / 1000).toFixed(1)}s`,
			});

			logger.info(
				{
					duration: audioMetadata.duration,
					totalTimeMs: totalTime,
					segments: transcript.segments.length,
					language: transcript.language,
				},
				"Audio processing completed",
			);

			return result;
		} catch (error) {
			const processingError = this.wrapError(error);

			await this.reportProgress(onProgress, {
				stage: "error",
				percent: 0,
				message: processingError.message,
				error: processingError.message,
			});

			logger.error(
				{
					error: processingError,
					stage: processingError.stage,
					audioPath,
				},
				"Audio processing failed",
			);

			throw processingError;
		}
	}

	/**
	 * Transcribe audio using Groq Whisper
	 */
	private async transcribe(audioPath: string, options: AudioProcessingOptions) {
		try {
			return await this.groqClient.transcribe(audioPath, {
				language: options.language,
				model: options.model,
				prompt: options.prompt,
				temperature: options.temperature,
				responseFormat: "verbose_json",
				wordTimestamps: options.wordTimestamps,
			});
		} catch (error) {
			if (error instanceof GroqTranscriptionError) {
				throw new AudioProcessingError(
					`Transcription failed: ${error.message}`,
					"transcribing",
					error,
				);
			}
			throw error;
		}
	}

	/**
	 * Validate audio file before processing
	 */
	private async validateFile(audioPath: string): Promise<void> {
		try {
			await this.groqClient.validateAudioFile(audioPath, this.config.maxFileSizeBytes);
		} catch (error) {
			throw new AudioProcessingError(
				`File validation failed: ${error instanceof Error ? error.message : "Unknown error"}`,
				"downloading",
				error instanceof Error ? error : undefined,
			);
		}
	}

	/**
	 * Extract metadata from audio file
	 */
	private async extractMetadata(audioPath: string): Promise<AudioMetadata> {
		try {
			// Use ffprobe to extract metadata
			const { execa } = await import("execa");

			const { stdout } = await execa("ffprobe", [
				"-v",
				"error",
				"-show_entries",
				"format=duration,size",
				"-show_entries",
				"stream=sample_rate,channels",
				"-of",
				"json",
				audioPath,
			]);

			const probeData = JSON.parse(stdout);
			const format = probeData.format || {};
			const stream = probeData.streams?.[0] || {};

			return {
				duration: Number.parseFloat(format.duration) || 0,
				sampleRate: Number.parseInt(stream.sample_rate) || 0,
				channels: Number.parseInt(stream.channels) || 0,
				fileSize: Number.parseInt(format.size) || 0,
			};
		} catch (error) {
			logger.warn({ error, audioPath }, "Failed to extract detailed metadata, using basic");

			// Fallback to basic file stats
			const fs = await import("node:fs");
			const stats = fs.statSync(audioPath);

			return {
				duration: 0, // Unknown
				sampleRate: 0, // Unknown
				channels: 0, // Unknown
				fileSize: stats.size,
			};
		}
	}

	/**
	 * Report progress if callback provided
	 */
	private async reportProgress(
		callback: ProgressCallback | undefined,
		progress: ProcessingProgress,
	): Promise<void> {
		if (callback) {
			try {
				await callback(progress);
			} catch (error) {
				logger.warn({ error }, "Progress callback failed");
			}
		}
	}

	/**
	 * Wrap unknown errors in AudioProcessingError
	 */
	private wrapError(error: unknown): AudioProcessingError {
		if (error instanceof AudioProcessingError) {
			return error;
		}

		const message = error instanceof Error ? error.message : "Unknown error";
		return new AudioProcessingError(
			message,
			"processing",
			error instanceof Error ? error : undefined,
		);
	}

	/**
	 * Check if audio file is supported
	 *
	 * @param filePath - Path to file
	 * @returns True if supported
	 */
	static isSupportedFormat(filePath: string): boolean {
		const supported = [".wav", ".mp3", ".ogg", ".m4a", ".flac", ".webm", ".mp4", ".mpeg", ".mpga"];
		const ext = filePath.toLowerCase().slice(filePath.lastIndexOf("."));
		return supported.includes(ext);
	}

	/**
	 * Get list of supported formats
	 */
	static getSupportedFormats(): string[] {
		return ["wav", "mp3", "ogg", "m4a", "flac", "webm", "mp4", "mpeg"];
	}
}

/**
 * Factory function to create AudioProcessor
 */
export function createAudioProcessor(config: AudioProcessorConfig): AudioProcessor {
	return new AudioProcessor(config);
}
