/**
 * Fine-tuning API Routes
 *
 * @module Alfrederix/API
 */

import { getDatasetExporter, getFineTuneService } from "@/core/finetune";
import type { FineTuneFormat } from "@/core/finetune/types";
import { getLogger } from "@/utils/logger";
import { Hono } from "hono";
import { z } from "zod";

const logger = getLogger().child({ module: "FineTuneAPI" });

// Validation schemas
const exportDatasetSchema = z.object({
	name: z.string().min(1),
	description: z.string().optional(),
	projectId: z.string().optional(),
	minRating: z.enum(["positive", "any"]).default("positive"),
	dateRange: z
		.object({
			start: z.string().datetime(),
			end: z.string().datetime(),
		})
		.optional(),
	format: z.enum(["openai-jsonl", "openai-csv", "json", "csv"]).default("openai-jsonl"),
	includeContext: z.boolean().default(true),
	includeSources: z.boolean().default(true),
	maxExamples: z.number().min(10).max(10000).optional(),
});

const createJobSchema = z.object({
	datasetId: z.string(),
	provider: z.enum(["openai"]).default("openai"),
	baseModel: z.string().default("gpt-4o-mini-2024-07-18"),
	suffix: z.string().max(18).optional(),
	nEpochs: z.number().min(1).max(10).optional(),
	batchSize: z.number().min(1).max(256).optional(),
});

const finetuneRouter = new Hono();

/**
 * POST /api/finetune/datasets/export
 * Export feedback data to training dataset
 */
finetuneRouter.post("/datasets/export", async (c) => {
	try {
		const body = await c.req.json();
		const validated = exportDatasetSchema.parse(body);

		const exporter = getDatasetExporter();

		const export_ = await exporter.exportDataset({
			name: validated.name,
			description: validated.description,
			projectId: validated.projectId,
			minRating: validated.minRating,
			dateRange: validated.dateRange
				? {
						start: new Date(validated.dateRange.start),
						end: new Date(validated.dateRange.end),
					}
				: undefined,
			format: validated.format as FineTuneFormat,
			includeContext: validated.includeContext,
			includeSources: validated.includeSources,
			maxExamples: validated.maxExamples,
		});

		// Return validation info
		const validation = await exporter.validateDataset(export_.id);

		return c.json({
			success: true,
			data: {
				...export_,
				validation,
			},
		});
	} catch (error) {
		logger.error({ error }, "Failed to export dataset");

		if (error instanceof z.ZodError) {
			return c.json(
				{
					success: false,
					error: "Validation error",
					details: error.errors,
				},
				400,
			);
		}

		return c.json(
			{
				success: false,
				error: error instanceof Error ? error.message : "Export failed",
			},
			500,
		);
	}
});

/**
 * GET /api/finetune/datasets/:id/validate
 * Validate dataset quality
 */
finetuneRouter.get("/datasets/:id/validate", async (c) => {
	try {
		const id = c.req.param("id");
		const exporter = getDatasetExporter();

		const validation = await exporter.validateDataset(id);

		return c.json({
			success: true,
			data: validation,
		});
	} catch (error) {
		logger.error({ error }, "Failed to validate dataset");
		return c.json(
			{
				success: false,
				error: error instanceof Error ? error.message : "Validation failed",
			},
			500,
		);
	}
});

/**
 * GET /api/finetune/datasets/:id/download
 * Download dataset file
 */
finetuneRouter.get("/datasets/:id/download", async (c) => {
	try {
		const id = c.req.param("id");

		// In production: Stream from S3 or local storage
		// For now, return placeholder
		return c.json({
			success: true,
			message: "Download endpoint - implement based on storage solution",
			datasetId: id,
		});
	} catch (error) {
		logger.error({ error }, "Failed to download dataset");
		return c.json(
			{
				success: false,
				error: error instanceof Error ? error.message : "Download failed",
			},
			500,
		);
	}
});

/**
 * POST /api/finetune/jobs
 * Create fine-tuning job
 */
finetuneRouter.post("/jobs", async (c) => {
	try {
		const body = await c.req.json();
		const validated = createJobSchema.parse(body);

		// In production: Get dataset export info from storage
		// For now, create placeholder
		const datasetExport = {
			id: validated.datasetId,
			config: {
				name: "Training Dataset",
				minRating: "positive",
				format: "openai-jsonl",
				includeContext: true,
				includeSources: true,
			},
			format: "openai-jsonl" as FineTuneFormat,
			recordCount: 100,
			fileSize: 50000,
			downloadUrl: "",
			expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
			checksum: "",
		};

		const service = getFineTuneService();

		if (validated.provider === "openai") {
			const job = await service.createOpenAIJob({
				datasetExport,
				baseModel: validated.baseModel,
				suffix: validated.suffix,
				nEpochs: validated.nEpochs,
				batchSize: validated.batchSize,
			});

			return c.json({
				success: true,
				data: job,
			});
		}

		return c.json(
			{
				success: false,
				error: "Provider not supported",
			},
			400,
		);
	} catch (error) {
		logger.error({ error }, "Failed to create fine-tuning job");

		if (error instanceof z.ZodError) {
			return c.json(
				{
					success: false,
					error: "Validation error",
					details: error.errors,
				},
				400,
			);
		}

		return c.json(
			{
				success: false,
				error: error instanceof Error ? error.message : "Failed to create job",
			},
			500,
		);
	}
});

/**
 * GET /api/finetune/jobs
 * List all fine-tuning jobs
 */
finetuneRouter.get("/jobs", async (c) => {
	try {
		const service = getFineTuneService();
		const jobs = service.getAllJobs();

		return c.json({
			success: true,
			data: jobs,
		});
	} catch (error) {
		logger.error({ error }, "Failed to list jobs");
		return c.json(
			{
				success: false,
				error: "Failed to list jobs",
			},
			500,
		);
	}
});

/**
 * GET /api/finetune/jobs/:id
 * Get job details
 */
finetuneRouter.get("/jobs/:id", async (c) => {
	try {
		const id = c.req.param("id");
		const service = getFineTuneService();
		const job = service.getJob(id);

		if (!job) {
			return c.json(
				{
					success: false,
					error: "Job not found",
				},
				404,
			);
		}

		return c.json({
			success: true,
			data: job,
		});
	} catch (error) {
		logger.error({ error }, "Failed to get job");
		return c.json(
			{
				success: false,
				error: "Failed to get job",
			},
			500,
		);
	}
});

/**
 * POST /api/finetune/jobs/:id/cancel
 * Cancel a running job
 */
finetuneRouter.post("/jobs/:id/cancel", async (c) => {
	try {
		const id = c.req.param("id");
		const service = getFineTuneService();
		const success = await service.cancelJob(id);

		if (!success) {
			return c.json(
				{
					success: false,
					error: "Job cannot be cancelled or not found",
				},
				400,
			);
		}

		return c.json({
			success: true,
			message: "Job cancelled",
		});
	} catch (error) {
		logger.error({ error }, "Failed to cancel job");
		return c.json(
			{
				success: false,
				error: "Failed to cancel job",
			},
			500,
		);
	}
});

/**
 * GET /api/finetune/models
 * List deployed models
 */
finetuneRouter.get("/models", async (c) => {
	try {
		const service = getFineTuneService();
		const models = service.getAllDeployedModels();

		return c.json({
			success: true,
			data: models,
		});
	} catch (error) {
		logger.error({ error }, "Failed to list models");
		return c.json(
			{
				success: false,
				error: "Failed to list models",
			},
			500,
		);
	}
});

/**
 * POST /api/finetune/models/:id/deactivate
 * Deactivate a deployed model
 */
finetuneRouter.post("/models/:id/deactivate", async (c) => {
	try {
		const id = c.req.param("id");
		const service = getFineTuneService();
		const success = service.deactivateModel(id);

		if (!success) {
			return c.json(
				{
					success: false,
					error: "Model not found",
				},
				404,
			);
		}

		return c.json({
			success: true,
			message: "Model deactivated",
		});
	} catch (error) {
		logger.error({ error }, "Failed to deactivate model");
		return c.json(
			{
				success: false,
				error: "Failed to deactivate model",
			},
			500,
		);
	}
});

export default finetuneRouter;
