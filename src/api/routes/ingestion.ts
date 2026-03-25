/**
 * Ingestion API Routes for Alfrederix
 * Handles multimedia ingestion from YouTube and audio files
 * @module Alfrederix API
 */

import type { IngestResult } from "@/core/ingestion.service";
import {
	IngestionSourceError,
	createAudioSource,
	createYouTubeSource,
} from "@/core/ingestion/sources";
import { getLogger } from "@/utils/logger";
import { Hono } from "hono";
import { z } from "zod";

const logger = getLogger().child({ module: "IngestionAPI" });

/**
 * In-memory store for tracking ingestion jobs
 * In production, this should be Redis or database
 */
const ingestionJobs = new Map<
	string,
	{
		id: string;
		status: "pending" | "processing" | "completed" | "error";
		progress: number;
		message: string;
		result?: IngestResult;
		error?: string;
		createdAt: Date;
		updatedAt: Date;
	}
>();

/**
 * Validation schemas
 */
const YouTubeIngestSchema = z.object({
	url: z
		.string()
		.url()
		.regex(/^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\//, {
			message: "Invalid YouTube URL",
		}),
	language: z.string().optional(),
	enableDiarization: z.boolean().optional().default(false),
});

const AudioIngestSchema = z.object({
	language: z.string().optional(),
	enableDiarization: z.boolean().optional().default(false),
});

/**
 * Create ingestion job tracker
 */
function createJob(projectId: string, source: string) {
	const id = `${projectId}-${source}-${Date.now()}`;
	const job = {
		id,
		status: "pending" as const,
		progress: 0,
		message: "Starting ingestion...",
		createdAt: new Date(),
		updatedAt: new Date(),
	};
	ingestionJobs.set(id, job);
	return id;
}

/**
 * Update job progress
 */
function updateJob(
	id: string,
	updates: Partial<typeof ingestionJobs extends Map<string, infer V> ? V : never>,
) {
	const job = ingestionJobs.get(id);
	if (job) {
		Object.assign(job, updates, { updatedAt: new Date() });
	}
}

/**
 * Clean up old jobs (older than 24 hours)
 */
function cleanupOldJobs() {
	const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
	for (const [id, job] of ingestionJobs) {
		if (job.createdAt < cutoff) {
			ingestionJobs.delete(id);
		}
	}
}

// Run cleanup every hour
setInterval(cleanupOldJobs, 60 * 60 * 1000);

/**
 * Ingestion router
 */
export const ingestionRouter = new Hono()
	/**
	 * POST /api/ingest/youtube
	 * Ingest a YouTube video
	 */
	.post("/youtube", async (c) => {
		const projectId = c.req.query("projectId");

		if (!projectId) {
			return c.json({ error: "projectId query parameter is required" }, 400);
		}

		// Validate request body
		const body = await c.req.json();
		const validation = YouTubeIngestSchema.safeParse(body);

		if (!validation.success) {
			return c.json(
				{
					error: "Validation failed",
					details: validation.error.errors,
				},
				400,
			);
		}

		const { url, language, enableDiarization } = validation.data;

		// Check for GROQ_API_KEY
		if (!process.env.GROQ_API_KEY) {
			return c.json(
				{
					error: "GROQ_API_KEY not configured",
					message: "Audio transcription requires Groq API key",
				},
				503,
			);
		}

		// Create job
		const jobId = createJob(projectId, "youtube");

		// Start ingestion asynchronously
		const youtubeSource = createYouTubeSource();

		// Update status to processing
		updateJob(jobId, { status: "processing", message: "Starting YouTube ingestion" });

		// Process in background
		youtubeSource
			.ingest(projectId, {
				url,
				audioOptions: {
					language,
					enableDiarization,
				},
				onProgress: (progress) => {
					updateJob(jobId, {
						progress: progress.percent,
						message: progress.message || progress.stage,
					});
				},
			})
			.then((result) => {
				updateJob(jobId, {
					status: "completed",
					progress: 100,
					message: "Ingestion completed",
					result,
				});
				logger.info({ jobId, documentId: result.documentId }, "YouTube ingestion completed");
			})
			.catch((error) => {
				const message = error instanceof Error ? error.message : "Unknown error";
				updateJob(jobId, {
					status: "error",
					message: "Ingestion failed",
					error: message,
				});
				logger.error({ jobId, error }, "YouTube ingestion failed");
			});

		// Return job ID immediately
		return c.json(
			{
				jobId,
				status: "pending",
				message: "YouTube ingestion started",
				url,
				projectId,
			},
			202,
		);
	})

	/**
	 * POST /api/ingest/audio
	 * Ingest an audio file
	 */
	.post("/audio", async (c) => {
		const projectId = c.req.query("projectId");

		if (!projectId) {
			return c.json({ error: "projectId query parameter is required" }, 400);
		}

		// Parse multipart form
		const body = await c.req.parseBody();
		const file = body.file as File;

		if (!file) {
			return c.json({ error: "No file provided" }, 400);
		}

		// Validate file type
		const allowedTypes = [
			"audio/wav",
			"audio/x-wav",
			"audio/mpeg",
			"audio/mp3",
			"audio/ogg",
			"audio/mp4",
			"audio/x-m4a",
			"audio/flac",
			"audio/webm",
		];

		if (!allowedTypes.includes(file.type)) {
			return c.json(
				{
					error: "Invalid file type",
					allowedTypes: ["wav", "mp3", "ogg", "m4a", "flac", "webm"],
				},
				400,
			);
		}

		// Validate file size (max 100MB)
		const maxSize = 100 * 1024 * 1024;
		if (file.size > maxSize) {
			return c.json(
				{
					error: "File too large",
					maxSize: "100MB",
					providedSize: `${(file.size / 1024 / 1024).toFixed(2)}MB`,
				},
				400,
			);
		}

		// Check for GROQ_API_KEY
		if (!process.env.GROQ_API_KEY) {
			return c.json(
				{
					error: "GROQ_API_KEY not configured",
					message: "Audio transcription requires Groq API key",
				},
				503,
			);
		}

		// Create job
		const jobId = createJob(projectId, "audio");

		// Save file to temp location
		const tempDir = `/tmp/alfrederix/${jobId}`;
		await Bun.write(`${tempDir}/${file.name}`, file);

		// Update status
		updateJob(jobId, { status: "processing", message: "Processing audio file" });

		// Process in background
		const audioSource = createAudioSource();

		audioSource
			.ingest(projectId, {
				filePath: `${tempDir}/${file.name}`,
				title: file.name.replace(/\.[^/.]+$/, ""),
				audioOptions: {
					language: body.language as string | undefined,
					enableDiarization: body.enableDiarization === "true",
				},
				onProgress: (progress) => {
					updateJob(jobId, {
						progress: progress.percent,
						message: progress.message || progress.stage,
					});
				},
			})
			.then((result) => {
				updateJob(jobId, {
					status: "completed",
					progress: 100,
					message: "Ingestion completed",
					result,
				});
				logger.info({ jobId, documentId: result.documentId }, "Audio ingestion completed");

				// Cleanup temp file
				try {
					Bun.file(`${tempDir}/${file.name}`).delete?.();
				} catch {
					// Ignore cleanup errors
				}
			})
			.catch((error) => {
				const message = error instanceof Error ? error.message : "Unknown error";
				updateJob(jobId, {
					status: "error",
					message: "Ingestion failed",
					error: message,
				});
				logger.error({ jobId, error }, "Audio ingestion failed");
			});

		// Return job ID immediately
		return c.json(
			{
				jobId,
				status: "pending",
				message: "Audio ingestion started",
				fileName: file.name,
				fileSize: file.size,
				projectId,
			},
			202,
		);
	})

	/**
	 * GET /api/ingest/status/:jobId
	 * Get ingestion job status
	 */
	.get("/status/:jobId", async (c) => {
		const jobId = c.req.param("jobId");
		const job = ingestionJobs.get(jobId);

		if (!job) {
			return c.json({ error: "Job not found" }, 404);
		}

		return c.json({
			id: job.id,
			status: job.status,
			progress: job.progress,
			message: job.message,
			error: job.error,
			result: job.result
				? {
						documentId: job.result.documentId,
						chunkCount: job.result.chunkCount,
						tokenCount: job.result.tokenCount,
						processingTimeMs: job.result.processingTimeMs,
					}
				: undefined,
			createdAt: job.createdAt,
			updatedAt: job.updatedAt,
		});
	})

	/**
	 * GET /api/ingest/jobs
	 * List recent ingestion jobs (for a project)
	 */
	.get("/jobs", async (c) => {
		const projectId = c.req.query("projectId");

		if (!projectId) {
			return c.json({ error: "projectId query parameter is required" }, 400);
		}

		const jobs = Array.from(ingestionJobs.values())
			.filter((job) => job.id.startsWith(projectId))
			.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
			.slice(0, 50); // Limit to 50 most recent

		return c.json({
			projectId,
			count: jobs.length,
			jobs: jobs.map((job) => ({
				id: job.id,
				status: job.status,
				progress: job.progress,
				message: job.message,
				createdAt: job.createdAt,
				updatedAt: job.updatedAt,
			})),
		});
	})

	/**
	 * DELETE /api/ingest/jobs/:jobId
	 * Delete a job (cleanup)
	 */
	.delete("/jobs/:jobId", async (c) => {
		const jobId = c.req.param("jobId");

		if (!ingestionJobs.has(jobId)) {
			return c.json({ error: "Job not found" }, 404);
		}

		ingestionJobs.delete(jobId);

		return c.json({
			success: true,
			message: "Job deleted",
			jobId,
		});
	});

/**
 * Export router
 */
export default ingestionRouter;
