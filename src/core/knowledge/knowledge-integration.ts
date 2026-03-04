/**
 * Knowledge Integration Service
 *
 * Servicio de integración que conecta todos los componentes del sistema de conocimiento.
 * Proporciona una interfaz unificada para consultas de conocimiento avanzadas.
 *
 * Capacidades:
 * 1. Pipeline de procesamiento de conocimiento
 * 2. Integración con RetrievalService existente
 * 3. Enriquecimiento de respuestas con inferencia
 * 4. Contexto de conocimiento para prompts
 * 5. Feedback loop para mejora continua
 *
 * Arquitectura:
 * - Query Analysis → Retrieval → Inference → Synthesis → Response
 */

import type { Chunk } from "../chunking/llamaindex-chunker";
import type { RetrievedChunk } from "../retrieval/context-window-retrieval";
import { getSettings } from "../settings/index";
import { logger } from "../utils/logger";

import { type ContentAnalyzer, getContentAnalyzer } from "./content-analyzer";
import {
	type DocumentRelationshipSystem,
	getDocumentRelationshipSystem,
} from "./document-relationships";
import { type KnowledgeCache, getKnowledgeCache } from "./knowledge-cache";
import { type KnowledgeGenerator, getKnowledgeGenerator } from "./knowledge-generator";
import { type KnowledgeGraphInferencer, getKnowledgeGraphInferencer } from "./knowledge-inferencer";
import { type ReasoningEngine, type ReasoningQuery, getReasoningEngine } from "./reasoning-engine";

const COMPONENT = "KnowledgeIntegration";

/**
 * Consulta de conocimiento
 */
export interface KnowledgeQuery {
	query: string;
	context?: string;
	options?: {
		enableInference?: boolean;
		enableSynthesis?: boolean;
		enableReasoning?: boolean;
		maxHops?: number;
		minConfidence?: number;
		includeExplanations?: boolean;
	};
}

/**
 * Respuesta de conocimiento
 */
export interface KnowledgeResponse {
	answer: string;
	confidence: number;
	sources: Array<{
		docId: string;
		chunkId: string;
		relevance: number;
		excerpt: string;
	}>;
	inferences?: Array<{
		statement: string;
		confidence: number;
		evidence: string[];
	}>;
	reasoningPath?: Array<{
		step: number;
		operation: string;
		result: string;
	}>;
	relatedDocuments?: string[];
	explanation?: string;
}

/**
 * Contexto de conocimiento para prompts
 */
export interface KnowledgeContext {
	directKnowledge: string;
	inferredKnowledge?: string;
	relatedContext?: string;
	reasoningChain?: string;
	confidence: number;
}

/**
 * Pipeline de conocimiento
 */
export interface KnowledgePipeline {
	stage: "analysis" | "retrieval" | "inference" | "synthesis" | "response";
	progress: number;
	results?: Partial<KnowledgeResponse>;
}

/**
 * Knowledge Integration Service
 */
export class KnowledgeIntegrationService {
	private inferencer: KnowledgeGraphInferencer;
	private analyzer: ContentAnalyzer;
	private generator: KnowledgeGenerator;
	private reasoningEngine: ReasoningEngine;
	private relationshipSystem: DocumentRelationshipSystem;
	private cache: KnowledgeCache;

	private llmCallFn?: (prompt: string) => Promise<string>;
	private similarityFn?: (a: number[], b: number[]) => number;
	private embeddingFn?: (text: string) => Promise<number[]>;

	constructor(
		options: {
			llmCallFn?: (prompt: string) => Promise<string>;
			similarityFn?: (a: number[], b: number[]) => number;
			embeddingFn?: (text: string) => Promise<number[]>;
			cacheConfig?: { enabled?: boolean; maxSize?: number; defaultTTL?: number };
		} = {},
	) {
		this.llmCallFn = options.llmCallFn;
		this.similarityFn = options.similarityFn;
		this.embeddingFn = options.embeddingFn;

		// Initialize components
		this.inferencer = getKnowledgeGraphInferencer();
		this.analyzer = getContentAnalyzer({ llmCallFn: this.llmCallFn });
		this.generator = getKnowledgeGenerator({ llmCallFn: this.llmCallFn });
		this.reasoningEngine = getReasoningEngine();
		this.relationshipSystem = getDocumentRelationshipSystem();
		this.cache = getKnowledgeCache(options.cacheConfig);
	}

	/**
	 * Procesa una consulta de conocimiento completa
	 */
	async query(knowledgeQuery: KnowledgeQuery): Promise<KnowledgeResponse> {
		logger.info(COMPONENT, "Processing knowledge query", {
			query: knowledgeQuery.query,
			opts: knowledgeQuery.options,
		});

		const startTime = Date.now();
		const options = {
			enableInference: true,
			enableSynthesis: true,
			enableReasoning: true,
			maxHops: 3,
			minConfidence: 0.6,
			includeExplanations: true,
			useCache: true,
			...knowledgeQuery.options,
		};

		try {
			// Check cache first
			if (options.useCache) {
				const cached = this.cache.getInference(knowledgeQuery.query);
				if (cached) {
					logger.info(COMPONENT, "Cache hit, returning cached response", {
						query: knowledgeQuery.query.slice(0, 50),
					});
					return cached;
				}
			}

			// 1. Analizar la consulta
			const analysis = await this.analyzer.analyzeQueryIntent(
				knowledgeQuery.query,
				knowledgeQuery.context,
			);

			// 2. Si tenemos función de retrieval externa, usarla
			// Por ahora, simulamos el resultado
			const retrievedChunks: RetrievedChunk[] = [];

			// 3. Inferir conocimiento adicional si está habilitado
			let inferences: Array<{ statement: string; confidence: number; evidence: string[] }> = [];
			if (options.enableInference && retrievedChunks.length > 0) {
				const inferredConnections = await this.inferencer.inferConnections(knowledgeQuery.query, {
					maxDepth: options.maxHops,
					minConfidence: options.minConfidence,
				});

				inferences = inferredConnections.map((conn) => ({
					statement: `${conn.source} ${conn.path.map((p) => p.relation).join(" ")} ${conn.target}`,
					confidence: conn.confidence,
					evidence: conn.evidence,
				}));
			}

			// 4. Sintetizar conocimiento si está habilitado
			let synthesizedKnowledge: string[] = [];
			if (options.enableSynthesis && retrievedChunks.length > 0) {
				const synthesis = await this.generator.synthesizeNewKnowledge(
					knowledgeQuery.query,
					retrievedChunks,
				);

				synthesizedKnowledge = synthesis.map((k) => k.statement);
			}

			// 5. Razonamiento si está habilitado
			let reasoningResult: {
				answer: string;
				confidence: number;
				reasoningPath: Array<{ step: number; operation: string; output: string }>;
			} | null = null;
			if (options.enableReasoning && this.llmCallFn) {
				const reasoningQuery: ReasoningQuery = {
					question: knowledgeQuery.query,
					context: knowledgeQuery.context,
					maxHops: options.maxHops,
				};

				reasoningResult = await this.reasoningEngine.reason(reasoningQuery, this.llmCallFn);
			}

			// 6. Construir respuesta
			const response: KnowledgeResponse = {
				answer: reasoningResult?.answer || this.buildAnswerFromChunks(retrievedChunks),
				confidence: reasoningResult?.confidence || this.calculateConfidence(retrievedChunks),
				sources: retrievedChunks.map((c) => ({
					docId: c.metadata?.docId || "unknown",
					chunkId: c.id,
					relevance: c.score,
					excerpt: c.content.substring(0, 200),
				})),
				inferences: inferences.length > 0 ? inferences : undefined,
				reasoningPath: reasoningResult?.reasoningPath.map((r) => ({
					step: r.step,
					operation: r.operation,
					result: r.output,
				})),
				explanation: options.includeExplanations
					? this.generateExplanation(analysis, inferences, reasoningResult)
					: undefined,
			};

			// Cache the response
			if (options.useCache) {
				this.cache.setInference(knowledgeQuery.query, response);
			}

			logger.info(COMPONENT, "Knowledge query completed", {
				duration: Date.now() - startTime,
				confidence: response.confidence,
				sources: response.sources.length,
				inferences: inferences.length,
				cached: false,
			});

			return response;
		} catch (error) {
			logger.error(COMPONENT, "Knowledge query failed", { error });
			throw error;
		}
	}

	/**
	 * Enriquece chunks recuperados con conocimiento inferido
	 */
	async enrichRetrievedChunks(
		chunks: RetrievedChunk[],
		query: string,
	): Promise<{
		enrichedChunks: RetrievedChunk[];
		inferredContext: string;
		confidence: number;
	}> {
		logger.debug(COMPONENT, "Enriching retrieved chunks", {
			chunks: chunks.length,
			query: query.substring(0, 100),
		});

		// 1. Extraer entidades de los chunks
		const allEntities: string[] = [];
		for (const chunk of chunks) {
			const entities = await this.analyzer.extractEntitiesFromChunk(chunk.content);
			allEntities.push(...entities.map((e) => e.name));
		}

		// 2. Inferir conexiones entre entidades
		const uniqueEntities = [...new Set(allEntities)].slice(0, 10);
		const inferredConnections: Array<{ from: string; to: string; relation: string }> = [];

		for (const entity of uniqueEntities) {
			const connections = await this.inferencer.inferConnections(entity, {
				maxDepth: 2,
				minConfidence: 0.5,
			});

			for (const conn of connections) {
				inferredConnections.push({
					from: conn.source,
					to: conn.target,
					relation: conn.path.map((p) => p.relation).join(" → "),
				});
			}
		}

		// 3. Generar contexto inferido
		const inferredContext = inferredConnections
			.map((c) => `${c.from} ${c.relation} ${c.to}`)
			.join("; ");

		// 4. Calcular confianza promedio
		const confidence = inferredConnections.length > 0 ? 0.7 : 1.0;

		return {
			enrichedChunks: chunks,
			inferredContext,
			confidence,
		};
	}

	/**
	 * Genera contexto de conocimiento para prompts
	 */
	async generateKnowledgeContext(
		query: string,
		retrievedChunks: RetrievedChunk[],
	): Promise<KnowledgeContext> {
		// Conocimiento directo de los chunks
		const directKnowledge = retrievedChunks.map((c) => c.content).join("\n\n");

		// Enriquecer con inferencias
		const enriched = await this.enrichRetrievedChunks(retrievedChunks, query);

		// Encontrar documentos relacionados
		const docIds = [...new Set(retrievedChunks.map((c) => c.metadata?.docId))];
		const relatedDocs: string[] = [];
		for (const docId of docIds) {
			if (docId) {
				const related = this.relationshipSystem.findRelatedDocuments(docId, { limit: 3 });
				relatedDocs.push(...related.map((r) => r.docId));
			}
		}

		return {
			directKnowledge,
			inferredKnowledge: enriched.inferredContext || undefined,
			relatedContext:
				relatedDocs.length > 0 ? `Related documents: ${relatedDocs.join(", ")}` : undefined,
			confidence: enriched.confidence,
		};
	}

	/**
	 * Analiza un documento completo y extrae conocimiento estructurado
	 */
	async analyzeDocument(
		docId: string,
		chunks: Chunk[],
	): Promise<{
		entities: Array<{ name: string; type: string; mentions: number }>;
		relationships: Array<{ subject: string; predicate: string; object: string }>;
		topics: string[];
		gaps: string[];
	}> {
		logger.info(COMPONENT, "Analyzing document", { docId, chunks: chunks.length });

		// Analizar estructura del documento
		const analysis = await this.analyzer.analyzeDocumentStructure(chunks, docId);

		// Detectar analogías
		const analogies = await this.generator.detectAnalogies(
			chunks.map((c) => c.content).join(" "),
			"general domain",
		);

		return {
			entities: analysis.entities.map((e) => ({
				name: e.name,
				type: e.type,
				mentions: e.mentions,
			})),
			relationships: analysis.relationships.map((r) => ({
				subject: r.subject,
				predicate: r.predicate,
				object: r.object,
			})),
			topics: analysis.topics.map((t) => t.label),
			gaps: analysis.gaps.map((g) => g.description),
		};
	}

	/**
	 * Detecta relaciones entre documentos
	 */
	async analyzeDocumentRelationships(
		documents: Array<{
			id: string;
			chunks: Chunk[];
			embedding?: number[];
			metadata?: { createdAt?: Date; title?: string; author?: string };
		}>,
	): Promise<{
		relationships: Array<{
			source: string;
			target: string;
			type: string;
			strength: number;
		}>;
		clusters: Array<{ id: string; name: string; documents: string[] }>;
	}> {
		if (!this.similarityFn) {
			throw new Error("Similarity function required for relationship analysis");
		}

		// Analizar relaciones
		const relationships = await this.relationshipSystem.analyzeRelationships(
			documents,
			this.similarityFn,
		);

		// Clusterizar
		const clusters = await this.relationshipSystem.clusterDocuments(
			documents.map((d) => d.id),
			async (docId) => documents.find((d) => d.id === docId)?.embedding,
		);

		return {
			relationships: relationships.map((r) => ({
				source: r.sourceDocId,
				target: r.targetDocId,
				type: r.type,
				strength: r.strength,
			})),
			clusters: clusters.map((c) => ({
				id: c.id,
				name: c.name,
				documents: c.documentIds,
			})),
		};
	}

	/**
	 * Genera hipótesis a partir del conocimiento disponible
	 */
	async generateHypotheses(
		domain: string,
		count = 3,
	): Promise<
		Array<{
			hypothesis: string;
			confidence: number;
			evidence: string[];
			testability: "high" | "medium" | "low";
		}>
	> {
		if (!this.llmCallFn) {
			throw new Error("LLM call function required for hypothesis generation");
		}

		// Obtener conocimiento del dominio
		const domainKnowledge = await this.query({
			query: `What do we know about ${domain}?`,
			options: { enableInference: true, enableSynthesis: true },
		});

		// Generar hipótesis
		const hypotheses = await this.generator.generateHypotheses(
			domain,
			domainKnowledge.sources.map((s) => s.excerpt),
			count,
		);

		return hypotheses.map((h) => ({
			hypothesis: h.statement,
			confidence: h.confidence,
			evidence: h.sourceEvidence.map((e) => e.excerpt),
			testability: h.confidence > 0.7 ? "high" : h.confidence > 0.5 ? "medium" : "low",
		}));
	}

	/**
	 * Actualiza el knowledge base con nuevo contenido
	 */
	async updateKnowledgeBase(
		docId: string,
		chunks: Chunk[],
	): Promise<{
		entitiesAdded: number;
		relationsAdded: number;
		inferencesMade: number;
	}> {
		logger.info(COMPONENT, "Updating knowledge base", { docId });

		// Analizar documento
		const analysis = await this.analyzeDocument(docId, chunks);

		// Aquí se integraría con el KnowledgeGraph para añadir entidades y relaciones
		// Por ahora, simulamos el resultado

		// Generar inferencias
		const inferences: unknown[] = [];
		for (const entity of analysis.entities.slice(0, 5)) {
			const entityInferences = await this.inferencer.inferConnections(entity.name, {
				maxDepth: 2,
			});
			inferences.push(...entityInferences);
		}

		return {
			entitiesAdded: analysis.entities.length,
			relationsAdded: analysis.relationships.length,
			inferencesMade: inferences.length,
		};
	}

	/**
	 * Evalúa la calidad del conocimiento inferido
	 */
	async evaluateInferenceQuality(
		testQueries: Array<{ query: string; expectedAnswer: string }>,
	): Promise<{
		precision: number;
		recall: number;
		f1Score: number;
		avgConfidence: number;
	}> {
		let correct = 0;
		let totalInferences = 0;
		let totalConfidence = 0;

		for (const test of testQueries) {
			const response = await this.query({
				query: test.query,
				options: { enableInference: true },
			});

			if (response.inferences) {
				totalInferences += response.inferences.length;
				totalConfidence += response.confidence;

				// Verificar si alguna inferencia coincide con la respuesta esperada
				const hasMatch = response.inferences.some(
					(inf) =>
						test.expectedAnswer.toLowerCase().includes(inf.statement.toLowerCase()) ||
						inf.statement.toLowerCase().includes(test.expectedAnswer.toLowerCase()),
				);

				if (hasMatch) correct++;
			}
		}

		const precision = totalInferences > 0 ? correct / totalInferences : 0;
		const recall = testQueries.length > 0 ? correct / testQueries.length : 0;
		const f1Score = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
		const avgConfidence = testQueries.length > 0 ? totalConfidence / testQueries.length : 0;

		return {
			precision,
			recall,
			f1Score,
			avgConfidence,
		};
	}

	// Private methods
	private buildAnswerFromChunks(chunks: RetrievedChunk[]): string {
		if (chunks.length === 0) {
			return "No relevant information found.";
		}

		// En producción, usaríamos el LLM para sintetizar
		return chunks
			.map((c) => c.content)
			.join("\n\n")
			.substring(0, 2000);
	}

	private calculateConfidence(chunks: RetrievedChunk[]): number {
		if (chunks.length === 0) return 0;
		const avgScore = chunks.reduce((sum, c) => sum + c.score, 0) / chunks.length;
		return Math.min(1, avgScore);
	}

	private generateExplanation(
		analysis: { intent: string; entities: string[] },
		inferences: Array<{ statement: string }>,
		reasoning: { explanation: string } | null,
	): string {
		const parts: string[] = [];

		parts.push(`Query intent: ${analysis.intent}`);

		if (analysis.entities.length > 0) {
			parts.push(`Key entities: ${analysis.entities.join(", ")}`);
		}

		if (inferences.length > 0) {
			parts.push(`Inferred ${inferences.length} connections`);
		}

		if (reasoning) {
			parts.push(`Reasoning: ${reasoning.explanation}`);
		}

		return parts.join("; ");
	}

	// ==================== Cache Management ====================

	/**
	 * Get cache statistics
	 */
	getCacheStats() {
		return this.cache.getStats();
	}

	/**
	 * Clear all caches
	 */
	clearCache(): void {
		this.cache.clearAll();
		logger.info(COMPONENT, "Cache cleared");
	}

	/**
	 * Invalidate project cache
	 */
	invalidateProjectCache(projectId: string): void {
		this.cache.invalidateProject(projectId);
		logger.info(COMPONENT, "Project cache invalidated", { projectId });
	}
}

// Singleton instance
let instance: KnowledgeIntegrationService | null = null;

export function getKnowledgeIntegrationService(
	options?: ConstructorParameters<typeof KnowledgeIntegrationService>[0],
): KnowledgeIntegrationService {
	if (!instance) {
		instance = new KnowledgeIntegrationService(options);
	}
	return instance;
}

export function resetKnowledgeIntegrationService(): void {
	instance = null;
}
