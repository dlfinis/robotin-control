/**
 * Ingestion Sources for Alfrederix
 *
 * Provides various sources for content ingestion:
 * - YouTube: Download and transcribe YouTube videos
 * - Audio: Process local audio files
 */

// Base interfaces and types
export {
	type IngestionSource,
	type SourceParams,
	type SourceProgress,
	type MultimediaMetadata,
	type AudioIngestOptions,
	type ExtractionResult,
	IngestionSourceError,
	reportProgress,
} from "./base.source";

// YouTube source
export {
	YouTubeSource,
	createYouTubeSource,
	type YouTubeIngestParams,
} from "./youtube.source";

// Audio file source
export {
	AudioSource,
	createAudioSource,
	type AudioIngestParams,
} from "./audio.source";
