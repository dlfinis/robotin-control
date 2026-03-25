/**
 * Audio Processing Module for Alfrederix
 *
 * Provides audio transcription using Groq Whisper API
 * with support for speaker diarization (future)
 *
 * @example
 * ```typescript
 * import { createAudioProcessor } from '@/core/processing/audio';
 *
 * const processor = createAudioProcessor({
 *   apiKey: process.env.GROQ_API_KEY!,
 * });
 *
 * const result = await processor.process('/path/to/audio.wav', {
 *   language: 'es',
 *   enableDiarization: false,
 * });
 *
 * console.log(result.transcript.text);
 * ```
 */

// Core processor
export { AudioProcessor, createAudioProcessor, AudioProcessingError } from "./audio-processor";

// Groq client
export {
	GroqTranscriptionClient,
	GroqTranscriptionError,
	type GroqTranscriptionConfig,
} from "./groq-transcription";

// Types
export type {
	AudioFormat,
	AudioMetadata,
	AudioProcessingOptions,
	AudioProcessingResult,
	AudioProcessorConfig,
	AudioTranscript,
	ProcessingProgress,
	ProgressCallback,
	Speaker,
	TranscriptSegment,
	TranscriptWord,
} from "./types";
