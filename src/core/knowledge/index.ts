/**
 * Knowledge System - Main Export
 *
 * Sistema de conocimiento avanzado para RoboRAG.
 * Proporciona inferencia, análisis de contenido, generación de conocimiento
 * y razonamiento sobre el knowledge graph.
 *
 * Este módulo integra todas las capacidades de conocimiento:
 * - KnowledgeGraphInferencer: Inferencia multi-hop sobre el grafo
 * - ContentAnalyzer: Análisis profundo de contenido
 * - KnowledgeGenerator: Generación de nuevo conocimiento
 * - ReasoningEngine: Motor de razonamiento avanzado
 * - DocumentRelationshipSystem: Relaciones entre documentos
 */

// Core inference
export {
	KnowledgeGraphInferencer,
	getKnowledgeGraphInferencer,
	resetKnowledgeGraphInferencer,
} from "./knowledge-inferencer";
export type {
	Entity,
	Relation,
	Inference,
	InferenceOptions,
	InferredConnection,
} from "./knowledge-inferencer";

// Content analysis
export {
	ContentAnalyzer,
	getContentAnalyzer,
	resetContentAnalyzer,
} from "./content-analyzer";
export type {
	AnalysisResult,
	ExtractedEntity,
	SemanticRelationship,
	TopicCluster,
	KnowledgeGap,
	DocumentSummary,
} from "./content-analyzer";

// Knowledge generation
export {
	KnowledgeGenerator,
	getKnowledgeGenerator,
	resetKnowledgeGenerator,
} from "./knowledge-generator";
export type {
	SynthesizedKnowledge,
	Analogy,
	Hypothesis,
} from "./knowledge-generator";

// Reasoning engine
export {
	ReasoningEngine,
	getReasoningEngine,
	resetReasoningEngine,
} from "./reasoning-engine";
export type {
	ReasoningResult,
	ReasoningStep,
	ReasoningQuery,
	ReasoningConfig,
} from "./reasoning-engine";

// Document relationships
export {
	DocumentRelationshipSystem,
	getDocumentRelationshipSystem,
	resetDocumentRelationshipSystem,
} from "./document-relationships";
export type {
	DocumentRelationship,
	DocumentCluster,
	InfluenceAnalysis,
	DocumentRelationType,
	RelationshipConfig,
} from "./document-relationships";

// Integration service
export {
	KnowledgeIntegrationService,
	getKnowledgeIntegrationService,
	resetKnowledgeIntegrationService,
} from "./knowledge-integration";
export type {
	KnowledgeQuery,
	KnowledgeResponse,
	KnowledgeContext,
	KnowledgePipeline,
} from "./knowledge-integration";

// Persistence
export {
	KnowledgePersistenceService,
	getKnowledgePersistenceService,
	resetKnowledgePersistenceService,
} from "./knowledge-persistence";
export type { PersistenceOptions } from "./knowledge-persistence";

// Cache
export { KnowledgeCache, getKnowledgeCache, resetKnowledgeCache } from "./knowledge-cache";
export type { CacheConfig } from "./knowledge-cache";

// Feedback
export {
	KnowledgeFeedbackService,
	getKnowledgeFeedbackService,
	resetKnowledgeFeedbackService,
} from "./knowledge-feedback";
export type {
	FeedbackType,
	InferenceFeedback,
	FeedbackStats,
	FeedbackConfig,
} from "./knowledge-feedback";

// Repository (for advanced use cases)
export {
	getKnowledgeRepository,
	resetKnowledgeRepository,
	type KnowledgeRepository,
	type EntityRecord,
	type RelationRecord,
	type InferenceRecord,
} from "../repositories/knowledge-repository";
