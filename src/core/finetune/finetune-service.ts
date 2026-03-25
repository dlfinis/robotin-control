/**
 * Fine-tuning Service
 *
 * Manages fine-tuning jobs with different providers.
 *
 * @module Alfrederix/FineTune
 */

import { getConfig } from "@/config";
import { getLogger } from "@/utils/logger";
import type {
	DatasetExport,
	DeployedModel,
	FineTuneJob,
	FineTuneJobStatus,
	ModelEvaluation,
} from "./types";

const logger = getLogger().child({ module: "FineTuneService" });

/**
 * Fine-tuning Service
 */
export class FineTuneService {
	private jobs = new Map<string, FineTuneJob>();
	private deployedModels = new Map<string, DeployedModel>();

	/**
	 * Create a fine-tuning job with OpenAI
	 */
	async createOpenAIJob(params: {
		datasetExport: DatasetExport;
		baseModel: string;
		suffix?: string;
		nEpochs?: number;
		batchSize?: number;
	}): Promise<FineTuneJob> {
		logger.info({ params }, "Creating OpenAI fine-tuning job");

		const config = getConfig();
		const apiKey = process.env.OPENAI_API_KEY;

		if (!apiKey) {
			throw new Error("OpenAI API key not configured");
		}

		try {
			// Step 1: Upload dataset to OpenAI
			const fileId = await this.uploadFileToOpenAI(params.datasetExport, apiKey);

			// Step 2: Create fine-tuning job
			const response = await fetch("https://api.openai.com/v1/fine_tuning/jobs", {
				method: "POST",
				headers: {
					Authorization: `Bearer ${apiKey}`,
					"Content-Type": "application/json",
				},
				body: JSON.stringify({
					training_file: fileId,
					model: params.baseModel,
					suffix: params.suffix || "alfrederix",
					hyperparameters: {
						n_epochs: params.nEpochs || 3,
						batch_size: params.batchSize,
					},
				}),
			});

			if (!response.ok) {
				const error = await response.text();
				throw new Error(`OpenAI API error: ${error}`);
			}

			const result = await response.json();

			const job: FineTuneJob = {
				id: result.id,
				provider: "openai",
				baseModel: params.baseModel,
				status: result.status as FineTuneJobStatus,
				datasetId: params.datasetExport.id,
				hyperparameters: {
					nEpochs: params.nEpochs || 3,
					batchSize: params.batchSize,
				},
				createdAt: new Date(),
			};

			this.jobs.set(job.id, job);

			// Start polling for status
			this.pollJobStatus(job.id, apiKey);

			logger.info({ jobId: job.id }, "Fine-tuning job created");

			return job;
		} catch (error) {
			logger.error({ error }, "Failed to create fine-tuning job");
			throw error;
		}
	}

	/**
	 * Upload dataset file to OpenAI
	 */
	private async uploadFileToOpenAI(datasetExport: DatasetExport, apiKey: string): Promise<string> {
		// In production, read from storage (S3, etc.)
		// For now, read from temp file
		const fs = await import("node:fs/promises");
		const path = await import("node:path");
		const os = await import("node:os");

		const filePath = path.join(os.tmpdir(), `alfrederix-dataset-${datasetExport.id}.jsonl`);
		const fileContent = await fs.readFile(filePath);

		const formData = new FormData();
		const blob = new Blob([fileContent], { type: "application/json" });
		formData.append("file", blob, "training.jsonl");
		formData.append("purpose", "fine-tune");

		const response = await fetch("https://api.openai.com/v1/files", {
			method: "POST",
			headers: {
				Authorization: `Bearer ${apiKey}`,
			},
			body: formData,
		});

		if (!response.ok) {
			const error = await response.text();
			throw new Error(`Failed to upload file: ${error}`);
		}

		const result = await response.json();
		return result.id;
	}

	/**
	 * Poll job status
	 */
	private async pollJobStatus(jobId: string, apiKey: string): Promise<void> {
		const pollInterval = 30000; // 30 seconds

		const intervalId = setInterval(async () => {
			try {
				const response = await fetch(`https://api.openai.com/v1/fine_tuning/jobs/${jobId}`, {
					headers: {
						Authorization: `Bearer ${apiKey}`,
					},
				});

				if (!response.ok) {
					throw new Error("Failed to fetch job status");
				}

				const result = await response.json();
				const job = this.jobs.get(jobId);

				if (!job) {
					clearInterval(intervalId);
					return;
				}

				// Update job status
				job.status = result.status as FineTuneJobStatus;

				if (result.fine_tuned_model) {
					job.fineTunedModel = result.fine_tuned_model;
				}

				if (result.started_at) {
					job.startedAt = new Date(result.started_at * 1000);
				}

				if (result.completed_at) {
					job.completedAt = new Date(result.completed_at * 1000);
				}

				// Parse metrics if available
				if (result.result_files && result.result_files.length > 0) {
					// Could fetch and parse metrics from result file
					job.metrics = {
						trainedTokens: result.trained_tokens,
					};
				}

				this.jobs.set(jobId, job);

				logger.debug({ jobId, status: job.status }, "Job status updated");

				// Stop polling if job is complete
				if (["succeeded", "failed", "cancelled"].includes(job.status)) {
					clearInterval(intervalId);

					if (job.status === "succeeded") {
						// Auto-deploy the model
						await this.deployModel(job);
					}
				}
			} catch (error) {
				logger.error({ error, jobId }, "Failed to poll job status");
			}
		}, pollInterval);
	}

	/**
	 * Deploy fine-tuned model
	 */
	private async deployModel(job: FineTuneJob): Promise<DeployedModel> {
		if (!job.fineTunedModel) {
			throw new Error("No fine-tuned model ID available");
		}

		const deployedModel: DeployedModel = {
			id: `model-${Date.now()}`,
			name: `Alfrederix ${job.baseModel}`,
			provider: job.provider,
			fineTunedModelId: job.fineTunedModel,
			baseModel: job.baseModel,
			jobId: job.id,
			isActive: true,
			performance: {
				latencyMs: 0, // Will be measured
				costPer1K: this.estimateCost(job.provider, job.baseModel),
				successRate: 100,
			},
			createdAt: new Date(),
		};

		this.deployedModels.set(deployedModel.id, deployedModel);

		// Add to AI service model registry
		// This would integrate with the AIService to make the model available

		logger.info(
			{ modelId: deployedModel.id, fineTunedModel: job.fineTunedModel },
			"Model deployed",
		);

		return deployedModel;
	}

	/**
	 * Estimate cost per 1K tokens
	 */
	private estimateCost(provider: string, baseModel: string): number {
		// Fine-tuned models typically cost 2-3x the base model
		const baseCosts: Record<string, number> = {
			"gpt-4o": 0.005,
			"gpt-4o-mini": 0.0006,
			"gpt-3.5-turbo": 0.003,
		};

		const baseCost = baseCosts[baseModel] || 0.005;
		return baseCost * 2.5; // Fine-tuned multiplier
	}

	/**
	 * Get job by ID
	 */
	getJob(jobId: string): FineTuneJob | undefined {
		return this.jobs.get(jobId);
	}

	/**
	 * Get all jobs
	 */
	getAllJobs(): FineTuneJob[] {
		return Array.from(this.jobs.values()).sort(
			(a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
		);
	}

	/**
	 * Get deployed model by ID
	 */
	getDeployedModel(modelId: string): DeployedModel | undefined {
		return this.deployedModels.get(modelId);
	}

	/**
	 * Get all deployed models
	 */
	getAllDeployedModels(): DeployedModel[] {
		return Array.from(this.deployedModels.values());
	}

	/**
	 * Deactivate a deployed model
	 */
	deactivateModel(modelId: string): boolean {
		const model = this.deployedModels.get(modelId);
		if (model) {
			model.isActive = false;
			this.deployedModels.set(modelId, model);
			return true;
		}
		return false;
	}

	/**
	 * Evaluate fine-tuned model against baseline
	 */
	async evaluateModel(params: {
		jobId: string;
		testDataset: string[];
	}): Promise<ModelEvaluation> {
		const job = this.jobs.get(params.jobId);
		if (!job || !job.fineTunedModel) {
			throw new Error("Job not found or not completed");
		}

		logger.info({ jobId: params.jobId }, "Starting model evaluation");

		// This would run the fine-tuned model and baseline on test dataset
		// and compare results

		// Placeholder implementation
		const evaluation: ModelEvaluation = {
			jobId: params.jobId,
			testDatasetSize: params.testDataset.length,
			accuracy: 0.85,
			perplexity: 1.2,
			sampleComparisons: [],
		};

		return evaluation;
	}

	/**
	 * Cancel a running job
	 */
	async cancelJob(jobId: string): Promise<boolean> {
		const job = this.jobs.get(jobId);
		if (!job) return false;

		if (!["queued", "running", "validating"].includes(job.status)) {
			return false;
		}

		try {
			const config = getConfig();
			const apiKey = process.env.OPENAI_API_KEY;

			if (!apiKey) return false;

			const response = await fetch(`https://api.openai.com/v1/fine_tuning/jobs/${jobId}/cancel`, {
				method: "POST",
				headers: {
					Authorization: `Bearer ${apiKey}`,
				},
			});

			if (response.ok) {
				job.status = "cancelled";
				this.jobs.set(jobId, job);
				return true;
			}
		} catch (error) {
			logger.error({ error, jobId }, "Failed to cancel job");
		}

		return false;
	}
}

// Singleton instance
let serviceInstance: FineTuneService | null = null;

export function getFineTuneService(): FineTuneService {
	if (!serviceInstance) {
		serviceInstance = new FineTuneService();
	}
	return serviceInstance;
}

export function resetFineTuneService(): void {
	serviceInstance = null;
}
