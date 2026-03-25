/**
 * Groq Whisper API client for audio transcription
 * @module Alfrederix Audio Processing
 */

import { createReadStream } from "node:fs";
import type {
	AudioMetadata,
	AudioProcessingOptions,
	AudioTranscript,
	TranscriptSegment,
	TranscriptWord,
} from "./types";

/**
 * Groq API response for transcription
 */
interface GroqTranscriptionResponse {
	text: string;
	task?: string;
	language?: string;
	duration?: number;
	segments?: Array<{
		id: number;
		seek: number;
		start: number;
		end: number;
		text: string;
		tokens?: number[];
		temperature?: number;
		avg_logprob?: number;
		compression_ratio?: number;
		no_speech_prob?: number;
		words?: Array<{
			word: string;
			start: number;
			end: number;
		}>;
	}>;
	words?: Array<{
		word: string;
		start: number;
		end: number;
	}>;
}

/**
 * Configuration for Groq transcription client
 */
export interface GroqTranscriptionConfig {
	/** Groq API key */
	apiKey: string;
	/**
	 * Model to use
	 * @default 'whisper-large-v3-turbo'
	 */
	model?: string;
	/** Base URL for Groq API */
	baseURL?: string;
	/** Timeout in ms */
	timeoutMs?: number;
}

/**
 * Client for Groq Whisper API transcription
 *
 * Pricing (as of March 2026):
 * - whisper-large-v3-turbo: $0.04/hour
 * - whisper-large-v3: $0.111/hour
 */
export class GroqTranscriptionClient {
	private apiKey: string;
	private model: string;
	private baseURL: string;
	private timeoutMs: number;

	constructor(config: GroqTranscriptionConfig) {
		this.apiKey = config.apiKey;
		this.model = config.model || "whisper-large-v3-turbo";
		this.baseURL = config.baseURL || "https://api.groq.com/openai/v1";
		this.timeoutMs = config.timeoutMs || 300000; // 5 minutes
	}

	/**
	 * Transcribe audio file using Groq Whisper API
	 *
	 * @param audioPath - Path to audio file
	 * @param options - Transcription options
	 * @returns Audio transcript with segments and timing
	 * @throws Error if transcription fails
	 */
	async transcribe(
		audioPath: string,
		options: AudioProcessingOptions = {},
	): Promise<AudioTranscript> {
		const startTime = Date.now();

		// Build form data for API request
		const formData = this.buildFormData(audioPath, options);

		try {
			// Make API request
			const response = await fetch(`${this.baseURL}/audio/transcriptions`, {
				method: "POST",
				headers: {
					Authorization: `Bearer ${this.apiKey}`,
				},
				body: formData,
			});

			if (!response.ok) {
				const errorBody = await response.text();
				throw new GroqTranscriptionError(
					`Groq API error: ${response.status} ${response.statusText}`,
					response.status,
					errorBody,
				);
			}

			const result: GroqTranscriptionResponse = await response.json();

			// Transform Groq response to our format
			return this.transformResponse(result, startTime);
		} catch (error) {
			if (error instanceof GroqTranscriptionError) {
				throw error;
			}

			// Network or other errors
			throw new GroqTranscriptionError(
				`Failed to transcribe audio: ${error instanceof Error ? error.message : "Unknown error"}`,
				0,
				String(error),
			);
		}
	}

	/**
	 * Build FormData for API request
	 */
	private buildFormData(audioPath: string, options: AudioProcessingOptions): FormData {
		const formData = new FormData();

		// Add audio file
		const fileStream = createReadStream(audioPath);
		// @ts-ignore - Bun's FormData accepts ReadStream
		formData.append("file", fileStream);

		// Add model
		formData.append("model", options.model || this.model);

		// Add optional parameters
		if (options.language) {
			formData.append("language", options.language);
		}

		if (options.prompt) {
			formData.append("prompt", options.prompt);
		}

		if (options.temperature !== undefined) {
			formData.append("temperature", options.temperature.toString());
		}

		// Always request verbose_json for timestamps
		formData.append("response_format", "verbose_json");

		// Request word-level timestamps if enabled
		if (options.wordTimestamps !== false) {
			formData.append("timestamp_granularities[]", "word");
			formData.append("timestamp_granularities[]", "segment");
		}

		return formData;
	}

	/**
	 * Transform Groq API response to AudioTranscript format
	 */
	private transformResponse(
		response: GroqTranscriptionResponse,
		startTime: number,
	): AudioTranscript {
		const processingTimeMs = Date.now() - startTime;

		// Transform segments
		const segments: TranscriptSegment[] = (response.segments || []).map((seg) => {
			const words: TranscriptWord[] | undefined = seg.words?.map((w) => ({
				word: w.word,
				start: w.start,
				end: w.end,
			}));

			return {
				id: seg.id,
				text: seg.text.trim(),
				start: seg.start,
				end: seg.end,
				words: words?.length ? words : undefined,
			};
		});

		return {
			text: response.text.trim(),
			segments,
			language: response.language || "unknown",
			duration: response.duration || 0,
			metadata: {
				model: this.model,
				processingTimeMs,
				provider: "groq",
			},
		};
	}

	/**
	 * Get estimated cost for transcription
	 *
	 * @param durationSeconds - Audio duration in seconds
	 * @returns Estimated cost in USD
	 */
	estimateCost(durationSeconds: number): number {
		const hours = durationSeconds / 3600;

		// Pricing per hour
		const pricing: Record<string, number> = {
			"whisper-large-v3-turbo": 0.04,
			"whisper-large-v3": 0.111,
		};

		const rate = pricing[this.model] || 0.04;
		return hours * rate;
	}

	/**
	 * Validate audio file before transcription
	 *
	 * @param audioPath - Path to audio file
	 * @param maxSizeBytes - Maximum file size
	 * @throws Error if file is invalid
	 */
	async validateAudioFile(audioPath: string, maxSizeBytes = 26214400): Promise<void> {
		const fs = await import("node:fs");
		const path = await import("node:path");

		// Check file exists
		if (!fs.existsSync(audioPath)) {
			throw new Error(`Audio file not found: ${audioPath}`);
		}

		// Check file size
		const stats = fs.statSync(audioPath);
		if (stats.size > maxSizeBytes) {
			throw new Error(
				`Audio file too large: ${(stats.size / 1024 / 1024).toFixed(2)}MB. ` +
					`Maximum allowed: ${(maxSizeBytes / 1024 / 1024).toFixed(2)}MB`,
			);
		}

		// Check supported formats
		const ext = path.extname(audioPath).toLowerCase();
		const supportedFormats = [
			".wav",
			".mp3",
			".ogg",
			".m4a",
			".flac",
			".webm",
			".mp4",
			".mpeg",
			".mpga",
		];

		if (!supportedFormats.includes(ext)) {
			throw new Error(
				`Unsupported audio format: ${ext}. ` + `Supported: ${supportedFormats.join(", ")}`,
			);
		}
	}
}

/**
 * Custom error class for Groq transcription errors
 */
export class GroqTranscriptionError extends Error {
	/** HTTP status code */
	statusCode: number;
	/** Error response body */
	responseBody: string;

	constructor(message: string, statusCode: number, responseBody: string) {
		super(message);
		this.name = "GroqTranscriptionError";
		this.statusCode = statusCode;
		this.responseBody = responseBody;
	}
}
