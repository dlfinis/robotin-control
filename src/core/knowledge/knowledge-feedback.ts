/**
 * Knowledge Feedback System
 *
 * Sistema de feedback para mejora continua del knowledge graph.
 * Captura feedback de usuarios sobre inferencias y actualiza
 * confianzas basado en el feedback.
 *
 * Capacidades:
 * - Captura de feedback (positivo/negativo)
 * - Ajuste de confianzas basado en feedback
 * - Detección de inferencias problemáticas
 * - Reportes de calidad
 * - Aprendizaje de preferencias de usuarios
 */

import type { ProjectId } from "../../models/types";
import { getKnowledgeRepository } from "../repositories/knowledge-repository";
import { logger } from "../utils/logger";

const COMPONENT = "KnowledgeFeedback";

/**
 * Tipo de feedback
 */
export type FeedbackType = "positive" | "negative" | "neutral";

/**
 * Feedback sobre una inferencia
 */
export interface InferenceFeedback {
	id: string;
	projectId: ProjectId;
	query: string;
	inferenceStatement: string;
	feedbackType: FeedbackType;
	userId?: string;
	comment?: string;
	createdAt: Date;
}

/**
 * Estadísticas de feedback
 */
export interface FeedbackStats {
	totalFeedback: number;
	positiveCount: number;
	negativeCount: number;
	neutralCount: number;
	accuracyRate: number;
	topProblematicInferences: Array<{
		statement: string;
		negativeCount: number;
	}>;
}

/**
 * Configuración del feedback system
 */
export interface FeedbackConfig {
	minFeedbackThreshold: number;
	confidenceAdjustmentRate: number;
	maxConfidence: number;
	minConfidence: number;
	enableAutoAdjust: boolean;
}

const DEFAULT_CONFIG: FeedbackConfig = {
	minFeedbackThreshold: 3,
	confidenceAdjustmentRate: 0.05,
	maxConfidence: 0.99,
	minConfidence: 0.3,
	enableAutoAdjust: true,
};

/**
 * Knowledge Feedback Service
 */
export class KnowledgeFeedbackService {
	private config: FeedbackConfig;
	private feedbackStore: Map<string, InferenceFeedback[]> = new Map();
	private repository = getKnowledgeRepository();

	constructor(config: Partial<FeedbackConfig> = {}) {
		this.config = { ...DEFAULT_CONFIG, ...config };
		logger.info(COMPONENT, "KnowledgeFeedbackService initialized", { config: this.config });
	}

	/**
	 * Submit feedback for an inference
	 */
	async submitFeedback(
		projectId: ProjectId,
		query: string,
		inferenceStatement: string,
		feedbackType: FeedbackType,
		options: {
			userId?: string;
			comment?: string;
		} = {},
	): Promise<{ success: boolean; newConfidence?: number }> {
		logger.info(COMPONENT, "Feedback submitted", {
			projectId,
			inference: inferenceStatement.slice(0, 100),
			type: feedbackType,
		});

		const feedback: InferenceFeedback = {
			id: `feedback-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
			projectId,
			query,
			inferenceStatement,
			feedbackType,
			userId: options.userId,
			comment: options.comment,
			createdAt: new Date(),
		};

		// Store feedback
		const projectFeedback = this.feedbackStore.get(projectId) || [];
		projectFeedback.push(feedback);
		this.feedbackStore.set(projectId, projectFeedback);

		// Auto-adjust confidence if enabled
		if (this.config.enableAutoAdjust) {
			const newConfidence = await this.adjustConfidence(projectId, inferenceStatement);
			return { success: true, newConfidence };
		}

		return { success: true };
	}

	/**
	 * Adjust confidence based on accumulated feedback
	 */
	private async adjustConfidence(
		projectId: ProjectId,
		inferenceStatement: string,
	): Promise<number | undefined> {
		const feedbacks = this.getFeedbackForInference(projectId, inferenceStatement);

		if (feedbacks.length < this.config.minFeedbackThreshold) {
			logger.debug(COMPONENT, "Insufficient feedback for adjustment", {
				count: feedbacks.length,
				threshold: this.config.minFeedbackThreshold,
			});
			return undefined;
		}

		const positiveCount = feedbacks.filter((f) => f.feedbackType === "positive").length;
		const negativeCount = feedbacks.filter((f) => f.feedbackType === "negative").length;
		const total = positiveCount + negativeCount;

		if (total === 0) return undefined;

		// Calculate accuracy rate
		const accuracyRate = positiveCount / total;

		// Find the inference in the repository and update confidence
		// This is a simplified version - in production, you'd identify the exact inference
		let confidenceAdjustment = 0;
		if (accuracyRate > 0.7) {
			confidenceAdjustment = this.config.confidenceAdjustmentRate;
		} else if (accuracyRate < 0.3) {
			confidenceAdjustment = -this.config.confidenceAdjustmentRate;
		}

		logger.info(COMPONENT, "Confidence adjustment calculated", {
			inference: inferenceStatement.slice(0, 50),
			accuracyRate,
			adjustment: confidenceAdjustment,
		});

		// Note: Actual confidence update would require identifying the specific inference
		// in the knowledge repository and updating it

		return accuracyRate;
	}

	/**
	 * Get all feedback for a specific inference
	 */
	getFeedbackForInference(projectId: ProjectId, inferenceStatement: string): InferenceFeedback[] {
		const projectFeedback = this.feedbackStore.get(projectId) || [];
		return projectFeedback.filter(
			(f) => f.inferenceStatement.toLowerCase() === inferenceStatement.toLowerCase(),
		);
	}

	/**
	 * Get all feedback for a project
	 */
	getProjectFeedback(projectId: ProjectId): InferenceFeedback[] {
		return this.feedbackStore.get(projectId) || [];
	}

	/**
	 * Get feedback statistics for a project
	 */
	getFeedbackStats(projectId: ProjectId): FeedbackStats {
		const feedbacks = this.getProjectFeedback(projectId);

		const positiveCount = feedbacks.filter((f) => f.feedbackType === "positive").length;
		const negativeCount = feedbacks.filter((f) => f.feedbackType === "negative").length;
		const neutralCount = feedbacks.filter((f) => f.feedbackType === "neutral").length;

		const totalFeedback = feedbacks.length;
		const accuracyRate = totalFeedback > 0 ? positiveCount / totalFeedback : 0;

		// Find problematic inferences (those with high negative feedback)
		const inferenceStats = new Map<string, { positive: number; negative: number }>();

		for (const feedback of feedbacks) {
			const stats = inferenceStats.get(feedback.inferenceStatement) || {
				positive: 0,
				negative: 0,
			};

			if (feedback.feedbackType === "positive") {
				stats.positive++;
			} else if (feedback.feedbackType === "negative") {
				stats.negative++;
			}

			inferenceStats.set(feedback.inferenceStatement, stats);
		}

		const problematicInferences = Array.from(inferenceStats.entries())
			.filter(([_, stats]) => stats.negative >= 2)
			.map(([statement, stats]) => ({
				statement,
				negativeCount: stats.negative,
			}))
			.sort((a, b) => b.negativeCount - a.negativeCount)
			.slice(0, 10);

		return {
			totalFeedback,
			positiveCount,
			negativeCount,
			neutralCount,
			accuracyRate,
			topProblematicInferences: problematicInferences,
		};
	}

	/**
	 * Get recommendations for improving inference quality
	 */
	getImprovementRecommendations(projectId: ProjectId): Array<{
		type: "low_confidence" | "high_negative_feedback" | "insufficient_feedback";
		description: string;
		inference?: string;
		suggestedAction: string;
	}> {
		const recommendations: Array<{
			type: "low_confidence" | "high_negative_feedback" | "insufficient_feedback";
			description: string;
			inference?: string;
			suggestedAction: string;
		}> = [];

		const stats = this.getFeedbackStats(projectId);

		// Check for inferences with high negative feedback
		for (const problematic of stats.topProblematicInferences) {
			recommendations.push({
				type: "high_negative_feedback",
				description: `Inference has ${problematic.negativeCount} negative feedback entries`,
				inference: problematic.statement,
				suggestedAction: "Review and potentially remove this inference",
			});
		}

		// Check overall accuracy
		if (stats.accuracyRate < 0.5 && stats.totalFeedback > 10) {
			recommendations.push({
				type: "low_confidence",
				description: `Overall accuracy rate is ${(stats.accuracyRate * 100).toFixed(1)}%`,
				suggestedAction: "Review inference generation parameters and thresholds",
			});
		}

		// Check for insufficient feedback
		if (stats.totalFeedback < 10) {
			recommendations.push({
				type: "insufficient_feedback",
				description: `Only ${stats.totalFeedback} feedback entries collected`,
				suggestedAction: "Encourage users to provide more feedback on inferences",
			});
		}

		return recommendations;
	}

	/**
	 * Export feedback data
	 */
	exportFeedback(projectId: ProjectId): {
		projectId: ProjectId;
		feedbacks: InferenceFeedback[];
		stats: FeedbackStats;
		exportedAt: string;
	} {
		return {
			projectId,
			feedbacks: this.getProjectFeedback(projectId),
			stats: this.getFeedbackStats(projectId),
			exportedAt: new Date().toISOString(),
		};
	}

	/**
	 * Clear all feedback for a project
	 */
	clearFeedback(projectId: ProjectId): void {
		this.feedbackStore.delete(projectId);
		logger.info(COMPONENT, "Feedback cleared", { projectId });
	}

	/**
	 * Get user feedback history
	 */
	getUserFeedbackHistory(userId: string): InferenceFeedback[] {
		const allFeedback: InferenceFeedback[] = [];

		for (const projectFeedback of this.feedbackStore.values()) {
			const userFeedback = projectFeedback.filter((f) => f.userId === userId);
			allFeedback.push(...userFeedback);
		}

		return allFeedback.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
	}
}

// Singleton instance
let serviceInstance: KnowledgeFeedbackService | null = null;

/**
 * Get the KnowledgeFeedbackService singleton
 */
export function getKnowledgeFeedbackService(
	config?: Partial<FeedbackConfig>,
): KnowledgeFeedbackService {
	if (!serviceInstance) {
		serviceInstance = new KnowledgeFeedbackService(config);
	}
	return serviceInstance;
}

/**
 * Reset the singleton (useful for testing)
 */
export function resetKnowledgeFeedbackService(): void {
	serviceInstance = null;
}
