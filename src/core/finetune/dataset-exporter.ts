/**
 * Dataset Exporter
 *
 * Exports feedback data to fine-tuning formats.
 *
 * @module Alfrederix/FineTune
 */

import { createHash } from "node:crypto";
import { getFeedbackService } from "@/core/feedback";
import { getLogger } from "@/utils/logger";
import type {
	AnthropicTrainingExample,
	DatasetConfig,
	DatasetExport,
	FineTuneFormat,
	OpenAITrainingExample,
	TrainingEntry,
} from "./types";

const logger = getLogger().child({ module: "DatasetExporter" });

/**
 * Dataset Exporter Service
 */
export class DatasetExporter {
	private feedbackService = getFeedbackService();

	/**
	 * Export feedback data to training dataset
	 */
	async exportDataset(config: DatasetConfig): Promise<DatasetExport> {
		logger.info({ config }, "Starting dataset export");

		const startTime = Date.now();

		try {
			// 1. Fetch feedback entries
			const entries = await this.fetchTrainingEntries(config);

			if (entries.length === 0) {
				throw new Error("No training entries found matching criteria");
			}

			// 2. Convert to target format
			const formatted = this.formatEntries(entries, config.format);

			// 3. Generate file content
			const content = this.serializeToFormat(formatted, config.format);

			// 4. Create export record
			const exportRecord: DatasetExport = {
				id: this.generateId(),
				config,
				format: config.format,
				recordCount: entries.length,
				fileSize: Buffer.byteLength(content, "utf8"),
				downloadUrl: "", // Would be populated by storage service
				expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
				checksum: this.calculateChecksum(content),
			};

			// 5. Store file (in real implementation, upload to S3/local storage)
			await this.storeDataset(exportRecord.id, content);

			logger.info(
				{
					exportId: exportRecord.id,
					recordCount: entries.length,
					durationMs: Date.now() - startTime,
				},
				"Dataset export completed",
			);

			return exportRecord;
		} catch (error) {
			logger.error({ error, config }, "Dataset export failed");
			throw error;
		}
	}

	/**
	 * Fetch training entries from feedback
	 */
	private async fetchTrainingEntries(config: DatasetConfig): Promise<TrainingEntry[]> {
		const feedbackEntries = await this.feedbackService.getFeedbackEntries({
			projectId: config.projectId,
			rating: config.minRating === "positive" ? "positive" : undefined,
			dateRange: config.dateRange,
			limit: config.maxExamples || 10000,
		});

		// Convert to training entries
		return feedbackEntries
			.filter((entry) => entry.rating === "positive") // Only positive feedback
			.map((entry) => ({
				id: entry.id,
				query: entry.query,
				response: entry.response,
				context: entry.context,
				systemPrompt: entry.systemPrompt,
				metadata: {
					projectId: entry.projectId,
					model: entry.model || "unknown",
					rating: entry.rating,
					timestamp: entry.timestamp,
					confidence: entry.confidence,
				},
			}));
	}

	/**
	 * Format entries to target format
	 */
	private formatEntries(
		entries: TrainingEntry[],
		format: FineTuneFormat,
	): Array<OpenAITrainingExample | AnthropicTrainingExample | TrainingEntry> {
		switch (format) {
			case "openai-jsonl":
			case "openai-csv":
				return entries.map((entry) => this.toOpenAIFormat(entry));

			case "anthropic-json":
				return entries.map((entry) => this.toAnthropicFormat(entry));

			case "json":
			case "csv":
				return entries;

			default:
				throw new Error(`Unsupported format: ${format}`);
		}
	}

	/**
	 * Convert to OpenAI format
	 * {
	 *   "messages": [
	 *     {"role": "system", "content": "..."},
	 *     {"role": "user", "content": "..."},
	 *     {"role": "assistant", "content": "..."}
	 *   ]
	 * }
	 */
	private toOpenAIFormat(entry: TrainingEntry): OpenAITrainingExample {
		const messages: OpenAITrainingExample["messages"] = [];

		// System message with context
		const systemContent = this.buildSystemPrompt(entry);
		if (systemContent) {
			messages.push({
				role: "system",
				content: systemContent,
			});
		}

		// User query with context
		let userContent = entry.query;
		if (entry.context) {
			userContent = `Context: ${entry.context}\n\nQuestion: ${entry.query}`;
		}
		messages.push({
			role: "user",
			content: userContent,
		});

		// Assistant response
		messages.push({
			role: "assistant",
			content: entry.response,
		});

		return { messages };
	}

	/**
	 * Convert to Anthropic format
	 */
	private toAnthropicFormat(entry: TrainingEntry): AnthropicTrainingExample {
		const systemPrompt = this.buildSystemPrompt(entry);

		const prompt = systemPrompt
			? `${systemPrompt}\n\nHuman: ${entry.query}`
			: `Human: ${entry.query}`;

		return {
			prompt: `${prompt}\n\nAssistant:`,
			completion: ` ${entry.response}`,
		};
	}

	/**
	 * Build system prompt with context
	 */
	private buildSystemPrompt(entry: TrainingEntry): string {
		const parts: string[] = [];

		// Base system prompt
		parts.push(
			"You are a helpful AI assistant specialized in answering questions based on the provided knowledge base.",
		);

		// Add sources if available and configured
		if (entry.sources && entry.sources.length > 0) {
			parts.push("\nRelevant sources:");
			entry.sources.forEach((source, i) => {
				parts.push(`[${i + 1}] ${source}`);
			});
		}

		// Custom system prompt from entry
		if (entry.systemPrompt) {
			parts.push(`\n${entry.systemPrompt}`);
		}

		return parts.join("\n");
	}

	/**
	 * Serialize to target format
	 */
	private serializeToFormat(
		entries: Array<OpenAITrainingExample | AnthropicTrainingExample | TrainingEntry>,
		format: FineTuneFormat,
	): string {
		switch (format) {
			case "openai-jsonl":
				return entries.map((e) => JSON.stringify(e)).join("\n");

			case "openai-csv":
			case "csv":
				return this.toCSV(entries);

			case "json":
				return JSON.stringify(entries, null, 2);

			case "anthropic-json":
				return JSON.stringify(entries, null, 2);

			default:
				throw new Error(`Unsupported format: ${format}`);
		}
	}

	/**
	 * Convert to CSV format
	 */
	private toCSV(entries: unknown[]): string {
		if (entries.length === 0) return "";

		const first = entries[0] as Record<string, unknown>;
		const headers = Object.keys(first);
		const rows = entries.map((entry) => {
			const e = entry as Record<string, unknown>;
			return headers
				.map((h) => {
					const val = e[h];
					if (typeof val === "object") {
						return JSON.stringify(val).replace(/"/g, '""');
					}
					return String(val).replace(/"/g, '""');
				})
				.join(",");
		});

		return [headers.join(","), ...rows].join("\n");
	}

	/**
	 * Store dataset file
	 */
	private async storeDataset(id: string, content: string): Promise<void> {
		// In production: Upload to S3, GCS, or local file system
		// For now, we'll store in memory or local file
		const fs = await import("node:fs/promises");
		const path = await import("node:path");
		const os = await import("node:os");

		const tempDir = os.tmpdir();
		const filePath = path.join(tempDir, `alfrederix-dataset-${id}.jsonl`);

		await fs.writeFile(filePath, content, "utf8");

		logger.debug({ filePath, id }, "Dataset stored");
	}

	/**
	 * Generate unique ID
	 */
	private generateId(): string {
		return `ds-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
	}

	/**
	 * Calculate MD5 checksum
	 */
	private calculateChecksum(content: string): string {
		return createHash("md5").update(content).digest("hex");
	}

	/**
	 * Validate dataset quality
	 */
	async validateDataset(datasetId: string): Promise<{
		isValid: boolean;
		issues: string[];
		stats: {
			totalExamples: number;
			avgQueryLength: number;
			avgResponseLength: number;
			estimatedTokens: number;
		};
	}> {
		// Load dataset
		const fs = await import("node:fs/promises");
		const path = await import("node:path");
		const os = await import("node:os");

		const filePath = path.join(os.tmpdir(), `alfrederix-dataset-${datasetId}.jsonl`);
		const content = await fs.readFile(filePath, "utf8");

		const lines = content.split("\n").filter((l) => l.trim());
		const issues: string[] = [];

		// Parse examples
		const examples: OpenAITrainingExample[] = [];
		for (let i = 0; i < lines.length; i++) {
			try {
				const example = JSON.parse(lines[i]) as OpenAITrainingExample;
				examples.push(example);

				// Validate structure
				if (!example.messages || !Array.isArray(example.messages)) {
					issues.push(`Line ${i + 1}: Missing messages array`);
				}
			} catch {
				issues.push(`Line ${i + 1}: Invalid JSON`);
			}
		}

		// Calculate stats
		const totalQueryLength = examples.reduce((sum, ex) => {
			const userMsg = ex.messages.find((m) => m.role === "user");
			return sum + (userMsg?.content.length || 0);
		}, 0);

		const totalResponseLength = examples.reduce((sum, ex) => {
			const assistantMsg = ex.messages.find((m) => m.role === "assistant");
			return sum + (assistantMsg?.content.length || 0);
		}, 0);

		const avgQueryLength = totalQueryLength / examples.length;
		const avgResponseLength = totalResponseLength / examples.length;

		// Rough token estimation (1 token ≈ 4 chars)
		const estimatedTokens = (totalQueryLength + totalResponseLength) / 4;

		// Quality checks
		if (examples.length < 10) {
			issues.push("Dataset too small (min 10 examples recommended)");
		}

		if (avgQueryLength < 10) {
			issues.push("Queries too short on average");
		}

		if (avgResponseLength < 20) {
			issues.push("Responses too short on average");
		}

		return {
			isValid: issues.length === 0,
			issues,
			stats: {
				totalExamples: examples.length,
				avgQueryLength,
				avgResponseLength,
				estimatedTokens,
			},
		};
	}
}

// Singleton instance
let exporterInstance: DatasetExporter | null = null;

export function getDatasetExporter(): DatasetExporter {
	if (!exporterInstance) {
		exporterInstance = new DatasetExporter();
	}
	return exporterInstance;
}

export function resetDatasetExporter(): void {
	exporterInstance = null;
}
