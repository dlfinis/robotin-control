/**
 * Fine-tuning Types
 *
 * Type definitions for model fine-tuning pipeline.
 *
 * @module Alfrederix/FineTune
 */

/**
 * Supported fine-tuning formats
 */
export type FineTuneFormat = "openai-jsonl" | "openai-csv" | "anthropic-json" | "json" | "csv";

/**
 * OpenAI fine-tuning format
 * https://platform.openai.com/docs/guides/fine-tuning
 */
export interface OpenAITrainingExample {
	messages: Array<{
		role: "system" | "user" | "assistant";
		content: string;
	}>;
}

/**
 * Anthropic fine-tuning format
 */
export interface AnthropicTrainingExample {
	prompt: string;
	completion: string;
}

/**
 * Generic training entry from our feedback system
 */
export interface TrainingEntry {
	id: string;
	query: string;
	response: string;
	context?: string;
	sources?: string[];
	systemPrompt?: string;
	metadata: {
		projectId?: string;
		model: string;
		rating: "positive" | "negative";
		timestamp: Date;
		confidence?: number;
	};
}

/**
 * Dataset configuration
 */
export interface DatasetConfig {
	name: string;
	description?: string;
	projectId?: string;
	minRating: "positive" | "any";
	dateRange?: {
		start: Date;
		end: Date;
	};
	minConfidence?: number;
	format: FineTuneFormat;
	includeContext: boolean;
	includeSources: boolean;
	maxExamples?: number;
}

/**
 * Export result
 */
export interface DatasetExport {
	id: string;
	config: DatasetConfig;
	format: FineTuneFormat;
	recordCount: number;
	fileSize: number;
	downloadUrl: string;
	expiresAt: Date;
	checksum: string;
}

/**
 * Fine-tuning job status
 */
export type FineTuneJobStatus =
	| "validating"
	| "queued"
	| "running"
	| "succeeded"
	| "failed"
	| "cancelled";

/**
 * Fine-tuning job
 */
export interface FineTuneJob {
	id: string;
	provider: "openai" | "anthropic" | "deepseek";
	baseModel: string;
	fineTunedModel?: string;
	status: FineTuneJobStatus;
	datasetId: string;
	hyperparameters?: {
		nEpochs?: number;
		batchSize?: number;
		learningRateMultiplier?: number;
	};
	createdAt: Date;
	startedAt?: Date;
	completedAt?: Date;
	error?: string;
	metrics?: {
		trainingLoss?: number[];
		validationLoss?: number[];
		trainedTokens?: number;
	};
}

/**
 * Model evaluation result
 */
export interface ModelEvaluation {
	jobId: string;
	testDatasetSize: number;
	accuracy: number;
	perplexity: number;
	bleuScore?: number;
	rougeScore?: number;
	sampleComparisons: Array<{
		query: string;
		baselineResponse: string;
		fineTunedResponse: string;
		improvement: number;
	}>;
}

/**
 * Deployed model configuration
 */
export interface DeployedModel {
	id: string;
	name: string;
	provider: string;
	fineTunedModelId: string;
	baseModel: string;
	jobId: string;
	isActive: boolean;
	performance: {
		latencyMs: number;
		costPer1K: number;
		successRate: number;
	};
	createdAt: Date;
	lastUsedAt?: Date;
}
