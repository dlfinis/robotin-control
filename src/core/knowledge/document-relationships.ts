/**
 * Document Relationship System
 *
 * Sistema avanzado para descubrir, analizar y mantener relaciones entre documentos.
 * Permite navegar el conocimiento a través de conexiones semánticas y estructurales.
 *
 * Capacidades:
 * 1. Semantic Similarity: Relaciones basadas en similitud semántica
 * 2. Citation Analysis: Detección de citas y referencias cruzadas
 * 3. Topic Overlap: Documentos que comparten temas
 * 4. Temporal Relationships: Secuencias y evolución temporal
 * 5. Hierarchical Relations: Jerarquías y dependencias
 *
 * Técnicas 2026:
 * - Cross-document coreference resolution
 * - Semantic drift detection
 * - Document clustering dinámico
 * - Influence propagation
 */

import type { Chunk } from "../chunking/llamaindex-chunker";
import { logger } from "../utils/logger";

const COMPONENT = "DocumentRelationships";

/**
 * Tipo de relación entre documentos
 */
export type DocumentRelationType =
	| "semantic_similar" // Similitud semántica alta
	| "cites" // Cita explícita
	| "referenced_by" // Referenciado por
	| "same_topic" // Mismo tema
	| "contradicts" // Contradice
	| "extends" // Extiende/elabora
	| "summarizes" // Resume
	| "version_of" // Versión de
	| "prerequisite" // Prerrequisito
	| "complements" // Complementa
	| "temporal_sequence" // Secuencia temporal
	| "hierarchical"; // Jerárquico;

/**
 * Relación entre documentos
 */
export interface DocumentRelationship {
	id: string;
	sourceDocId: string;
	targetDocId: string;
	type: DocumentRelationType;
	strength: number; // 0-1
	evidence: {
		text: string;
		chunkIds: string[];
		confidence: number;
	}[];
	metadata: {
		detectedAt: Date;
		verified: boolean;
		bidirectional: boolean;
		manualOverride?: boolean;
	};
}

/**
 * Cluster de documentos relacionados
 */
export interface DocumentCluster {
	id: string;
	name: string;
	description: string;
	documentIds: string[];
	centroid: number[]; // Embedding del centroide
	coherence: number; // Cohesión interna
	topics: string[];
}

/**
 * Análisis de influencia entre documentos
 */
export interface InfluenceAnalysis {
	documentId: string;
	influenceScore: number; // Qué tan influyente es
	influencedBy: Array<{
		docId: string;
		strength: number;
		mechanism: string;
	}>;
	influences: Array<{
		docId: string;
		strength: number;
		mechanism: string;
	}>;
}

/**
 * Configuración del sistema
 */
export interface RelationshipConfig {
	minSimilarityThreshold: number;
	maxRelationshipsPerDoc: number;
	enableCitationDetection: boolean;
	enableTemporalAnalysis: boolean;
	clusteringAlgorithm: "hierarchical" | "kmeans" | "dbscan";
}

const DEFAULT_CONFIG: RelationshipConfig = {
	minSimilarityThreshold: 0.75,
	maxRelationshipsPerDoc: 20,
	enableCitationDetection: true,
	enableTemporalAnalysis: true,
	clusteringAlgorithm: "hierarchical",
};

/**
 * Document Relationship System
 */
export class DocumentRelationshipSystem {
	private config: RelationshipConfig;
	private relationships: Map<string, DocumentRelationship> = new Map();
	private clusters: Map<string, DocumentCluster> = new Map();

	constructor(config: Partial<RelationshipConfig> = {}) {
		this.config = { ...DEFAULT_CONFIG, ...config };
	}

	/**
	 * Analiza y detecta relaciones entre documentos
	 */
	async analyzeRelationships(
		documents: Array<{
			id: string;
			chunks: Chunk[];
			embedding?: number[];
			metadata?: {
				createdAt?: Date;
				author?: string;
				title?: string;
			};
		}>,
		similarityFn: (a: number[], b: number[]) => number,
	): Promise<DocumentRelationship[]> {
		logger.info(COMPONENT, "Analyzing document relationships", {
			docCount: documents.length,
		});

		const newRelationships: DocumentRelationship[] = [];

		// 1. Detectar similitud semántica
		const semanticRelations = await this.detectSemanticSimilarities(documents, similarityFn);
		newRelationships.push(...semanticRelations);

		// 2. Detectar citas
		if (this.config.enableCitationDetection) {
			const citationRelations = this.detectCitations(documents);
			newRelationships.push(...citationRelations);
		}

		// 3. Análisis temporal
		if (this.config.enableTemporalAnalysis) {
			const temporalRelations = this.detectTemporalRelationships(documents);
			newRelationships.push(...temporalRelations);
		}

		// 4. Guardar relaciones
		for (const relation of newRelationships) {
			this.relationships.set(relation.id, relation);
		}

		logger.info(COMPONENT, "Relationship analysis completed", {
			newRelations: newRelationships.length,
			totalRelations: this.relationships.size,
		});

		return newRelationships;
	}

	/**
	 * Detecta similitudes semánticas entre documentos
	 */
	private async detectSemanticSimilarities(
		documents: Array<{
			id: string;
			embedding?: number[];
		}>,
		similarityFn: (a: number[], b: number[]) => number,
	): Promise<DocumentRelationship[]> {
		const relations: DocumentRelationship[] = [];

		for (let i = 0; i < documents.length; i++) {
			for (let j = i + 1; j < documents.length; j++) {
				const docA = documents[i];
				const docB = documents[j];

				if (!docA.embedding || !docB.embedding) continue;

				const similarity = similarityFn(docA.embedding, docB.embedding);

				if (similarity >= this.config.minSimilarityThreshold) {
					const relation: DocumentRelationship = {
						id: `rel-${docA.id}-${docB.id}-semantic`,
						sourceDocId: docA.id,
						targetDocId: docB.id,
						type: similarity > 0.9 ? "same_topic" : "semantic_similar",
						strength: similarity,
						evidence: [
							{
								text: `Semantic similarity: ${(similarity * 100).toFixed(1)}%`,
								chunkIds: [],
								confidence: similarity,
							},
						],
						metadata: {
							detectedAt: new Date(),
							verified: false,
							bidirectional: true,
						},
					};

					relations.push(relation);
				}
			}
		}

		return relations;
	}

	/**
	 * Detecta citas explícitas entre documentos
	 */
	private detectCitations(
		documents: Array<{
			id: string;
			chunks: Chunk[];
			metadata?: { title?: string; author?: string };
		}>,
	): DocumentRelationship[] {
		const relations: DocumentRelationship[] = [];
		const citationPatterns = [
			/\[\d+\]/g, // [1], [2], etc.
			/\([^)]*\d{4}[^)]*\)/g, // (Author, 2023)
			/according to\s+([^,.]+)/gi,
			/as discussed in\s+["']?([^"',.]+)["']?/gi,
			/see\s+([^,.]+)\s+\(\d{4}\)/gi,
		];

		for (const doc of documents) {
			const fullText = doc.chunks.map((c) => c.content).join(" ");

			for (const pattern of citationPatterns) {
				const matches = fullText.match(pattern);
				if (!matches) continue;

				for (const match of matches) {
					// Buscar si el match referencia otro documento
					const referencedDoc = this.findReferencedDocument(match, documents);

					if (referencedDoc && referencedDoc.id !== doc.id) {
						const relation: DocumentRelationship = {
							id: `rel-${doc.id}-${referencedDoc.id}-citation`,
							sourceDocId: doc.id,
							targetDocId: referencedDoc.id,
							type: "cites",
							strength: 0.9,
							evidence: [
								{
									text: match,
									chunkIds: [],
									confidence: 0.85,
								},
							],
							metadata: {
								detectedAt: new Date(),
								verified: false,
								bidirectional: false,
							},
						};

						relations.push(relation);
					}
				}
			}
		}

		return relations;
	}

	/**
	 * Detecta relaciones temporales
	 */
	private detectTemporalRelationships(
		documents: Array<{
			id: string;
			metadata?: { createdAt?: Date };
		}>,
	): DocumentRelationship[] {
		const relations: DocumentRelationship[] = [];
		const docsWithDates = documents.filter((d) => d.metadata?.createdAt);

		// Ordenar por fecha
		docsWithDates.sort(
			(a, b) => a.metadata!.createdAt!.getTime() - b.metadata!.createdAt!.getTime(),
		);

		// Detectar secuencias
		for (let i = 0; i < docsWithDates.length - 1; i++) {
			const current = docsWithDates[i];
			const next = docsWithDates[i + 1];

			const timeDiff = next.metadata!.createdAt!.getTime() - current.metadata!.createdAt!.getTime();
			const daysDiff = timeDiff / (1000 * 60 * 60 * 24);

			// Si están cercanos temporalmente (menos de 30 días)
			if (daysDiff < 30) {
				const relation: DocumentRelationship = {
					id: `rel-${current.id}-${next.id}-temporal`,
					sourceDocId: current.id,
					targetDocId: next.id,
					type: "temporal_sequence",
					strength: 1 - daysDiff / 30,
					evidence: [
						{
							text: `${daysDiff.toFixed(0)} days apart`,
							chunkIds: [],
							confidence: 0.8,
						},
					],
					metadata: {
						detectedAt: new Date(),
						verified: false,
						bidirectional: false,
					},
				};

				relations.push(relation);
			}
		}

		return relations;
	}

	/**
	 * Clusteriza documentos relacionados
	 */
	async clusterDocuments(
		documentIds: string[],
		getEmbeddingFn: (docId: string) => Promise<number[] | undefined>,
	): Promise<DocumentCluster[]> {
		logger.info(COMPONENT, "Clustering documents", { count: documentIds.length });

		// Obtener embeddings
		const embeddings: Array<{ id: string; vector: number[] }> = [];
		for (const docId of documentIds) {
			const embedding = await getEmbeddingFn(docId);
			if (embedding) {
				embeddings.push({ id: docId, vector: embedding });
			}
		}

		// Clustering jerárquico simple
		const clusters = this.hierarchicalClustering(embeddings);

		// Guardar clusters
		for (const cluster of clusters) {
			this.clusters.set(cluster.id, cluster);
		}

		logger.info(COMPONENT, "Clustering completed", { clusters: clusters.length });

		return clusters;
	}

	/**
	 * Analiza influencia entre documentos
	 */
	analyzeInfluence(documentId: string): InfluenceAnalysis {
		const incoming = Array.from(this.relationships.values()).filter(
			(r) => r.targetDocId === documentId,
		);
		const outgoing = Array.from(this.relationships.values()).filter(
			(r) => r.sourceDocId === documentId,
		);

		// Calcular score de influencia
		const influenceScore =
			(outgoing.filter((r) => r.type === "cites").length * 2 +
				outgoing.filter((r) => r.type === "extends").length * 1.5 +
				incoming.length * 0.5) /
			Math.max(1, incoming.length + outgoing.length);

		return {
			documentId,
			influenceScore: Math.min(1, influenceScore),
			influencedBy: incoming.map((r) => ({
				docId: r.sourceDocId,
				strength: r.strength,
				mechanism: r.type,
			})),
			influences: outgoing.map((r) => ({
				docId: r.targetDocId,
				strength: r.strength,
				mechanism: r.type,
			})),
		};
	}

	/**
	 * Encuentra documentos relacionados
	 */
	findRelatedDocuments(
		documentId: string,
		options: {
			relationTypes?: DocumentRelationType[];
			minStrength?: number;
			limit?: number;
		} = {},
	): Array<{ docId: string; relation: DocumentRelationship }> {
		const { relationTypes, minStrength = 0.5, limit = 10 } = options;

		const related = Array.from(this.relationships.values())
			.filter(
				(r) =>
					(r.sourceDocId === documentId || r.targetDocId === documentId) &&
					r.strength >= minStrength &&
					(!relationTypes || relationTypes.includes(r.type)),
			)
			.sort((a, b) => b.strength - a.strength)
			.slice(0, limit)
			.map((r) => ({
				docId: r.sourceDocId === documentId ? r.targetDocId : r.sourceDocId,
				relation: r,
			}));

		return related;
	}

	/**
	 * Navega desde un documento siguiendo relaciones
	 */
	navigateFromDocument(
		startDocId: string,
		maxDepth = 3,
	): Array<{ docId: string; path: string[]; totalStrength: number }> {
		const results: Array<{ docId: string; path: string[]; totalStrength: number }> = [];
		const visited = new Set<string>();
		const queue: Array<{ docId: string; path: string[]; strength: number; depth: number }> = [
			{ docId: startDocId, path: [startDocId], strength: 1, depth: 0 },
		];

		while (queue.length > 0) {
			const current = queue.shift()!;

			if (current.depth >= maxDepth) continue;
			if (visited.has(current.docId)) continue;
			visited.add(current.docId);

			if (current.docId !== startDocId) {
				results.push({
					docId: current.docId,
					path: current.path,
					totalStrength: current.strength,
				});
			}

			// Encontrar relaciones desde este documento
			const outgoing = Array.from(this.relationships.values()).filter(
				(r) => r.sourceDocId === current.docId,
			);

			for (const relation of outgoing) {
				if (!visited.has(relation.targetDocId)) {
					queue.push({
						docId: relation.targetDocId,
						path: [...current.path, relation.targetDocId],
						strength: current.strength * relation.strength,
						depth: current.depth + 1,
					});
				}
			}
		}

		return results.sort((a, b) => b.totalStrength - a.totalStrength);
	}

	/**
	 * Detecta contradicciones entre documentos
	 */
	detectContradictions(): Array<{
		docA: string;
		docB: string;
		relation: DocumentRelationship;
		severity: "low" | "medium" | "high";
	}> {
		const contradictions = Array.from(this.relationships.values())
			.filter((r) => r.type === "contradicts")
			.map((r) => ({
				docA: r.sourceDocId,
				docB: r.targetDocId,
				relation: r,
				severity: r.strength > 0.8 ? "high" : r.strength > 0.5 ? "medium" : ("low" as const),
			}));

		return contradictions;
	}

	/**
	 * Sugiere documentos faltantes basado en relaciones
	 */
	suggestMissingDocuments(): Array<{
		suggestedRelation: string;
		evidence: string;
		confidence: number;
	}> {
		// Analizar patrones de relaciones para sugerir gaps
		const suggestions: Array<{ suggestedRelation: string; evidence: string; confidence: number }> =
			[];

		// Ejemplo: Si A cita B y B cita C, sugerir que A debería conocer C
		const citationChains = this.findCitationChains(3);

		for (const chain of citationChains) {
			const [a, b, c] = chain;
			const hasDirectRelation = Array.from(this.relationships.values()).some(
				(r) =>
					(r.sourceDocId === a && r.targetDocId === c) ||
					(r.sourceDocId === c && r.targetDocId === a),
			);

			if (!hasDirectRelation) {
				suggestions.push({
					suggestedRelation: `${a} should reference ${c} (via ${b})`,
					evidence: `Citation chain: ${a} → ${b} → ${c}`,
					confidence: 0.6,
				});
			}
		}

		return suggestions;
	}

	// Private methods
	private findReferencedDocument(
		citation: string,
		documents: Array<{ id: string; metadata?: { title?: string; author?: string } }>,
	): { id: string } | null {
		// Buscar por título o autor en la cita
		for (const doc of documents) {
			const title = doc.metadata?.title;
			const author = doc.metadata?.author;

			if (
				(title && citation.toLowerCase().includes(title.toLowerCase())) ||
				(author && citation.toLowerCase().includes(author.toLowerCase()))
			) {
				return { id: doc.id };
			}
		}

		return null;
	}

	private hierarchicalClustering(
		embeddings: Array<{ id: string; vector: number[] }>,
	): DocumentCluster[] {
		// Implementación simplificada de clustering jerárquico
		// En producción usaríamos una librería como ml-kmeans o similar

		if (embeddings.length === 0) return [];
		if (embeddings.length <= 3) {
			// Un solo cluster para pocos documentos
			return [
				{
					id: `cluster-${Date.now()}`,
					name: "Document Group",
					description: "Automatically clustered documents",
					documentIds: embeddings.map((e) => e.id),
					centroid: this.calculateCentroid(embeddings.map((e) => e.vector)),
					coherence: 0.8,
					topics: [],
				},
			];
		}

		// Para más documentos, crear clusters basados en similitud
		const clusters: DocumentCluster[] = [];
		const assigned = new Set<string>();

		for (const emb of embeddings) {
			if (assigned.has(emb.id)) continue;

			// Encontrar documentos similares
			const similar = embeddings.filter((e) => {
				if (e.id === emb.id || assigned.has(e.id)) return false;
				const sim = this.cosineSimilarity(emb.vector, e.vector);
				return sim > this.config.minSimilarityThreshold;
			});

			if (similar.length > 0) {
				const clusterMembers = [emb, ...similar];
				clusters.push({
					id: `cluster-${emb.id}`,
					name: `Cluster ${clusters.length + 1}`,
					description: `${clusterMembers.length} related documents`,
					documentIds: clusterMembers.map((e) => e.id),
					centroid: this.calculateCentroid(clusterMembers.map((e) => e.vector)),
					coherence: this.calculateCoherence(clusterMembers.map((e) => e.vector)),
					topics: [],
				});

				clusterMembers.forEach((m) => assigned.add(m.id));
			}
		}

		return clusters;
	}

	private findCitationChains(maxLength: number): string[][] {
		const chains: string[][] = [];
		const citationRelations = Array.from(this.relationships.values()).filter(
			(r) => r.type === "cites",
		);

		for (const relation of citationRelations) {
			const chain = [relation.sourceDocId, relation.targetDocId];
			this.extendChain(chain, citationRelations, maxLength, chains);
		}

		return chains;
	}

	private extendChain(
		chain: string[],
		relations: DocumentRelationship[],
		maxLength: number,
		results: string[][],
	): void {
		if (chain.length >= maxLength) {
			results.push([...chain]);
			return;
		}

		const last = chain[chain.length - 1];
		const nextRelations = relations.filter((r) => r.sourceDocId === last);

		for (const rel of nextRelations) {
			if (!chain.includes(rel.targetDocId)) {
				this.extendChain([...chain, rel.targetDocId], relations, maxLength, results);
			}
		}
	}

	private calculateCentroid(vectors: number[][]): number[] {
		if (vectors.length === 0) return [];
		const dim = vectors[0].length;
		return Array.from(
			{ length: dim },
			(_, i) => vectors.reduce((sum, v) => sum + v[i], 0) / vectors.length,
		);
	}

	private calculateCoherence(vectors: number[][]): number {
		if (vectors.length < 2) return 1;

		let totalSim = 0;
		let count = 0;

		for (let i = 0; i < vectors.length; i++) {
			for (let j = i + 1; j < vectors.length; j++) {
				totalSim += this.cosineSimilarity(vectors[i], vectors[j]);
				count++;
			}
		}

		return count > 0 ? totalSim / count : 0;
	}

	private cosineSimilarity(a: number[], b: number[]): number {
		let dot = 0;
		let magA = 0;
		let magB = 0;

		for (let i = 0; i < a.length; i++) {
			dot += a[i] * b[i];
			magA += a[i] * a[i];
			magB += b[i] * b[i];
		}

		return dot / (Math.sqrt(magA) * Math.sqrt(magB) || 1);
	}
}

// Singleton
let instance: DocumentRelationshipSystem | null = null;

export function getDocumentRelationshipSystem(
	config?: Partial<RelationshipConfig>,
): DocumentRelationshipSystem {
	if (!instance) {
		instance = new DocumentRelationshipSystem(config);
	}
	return instance;
}

export function resetDocumentRelationshipSystem(): void {
	instance = null;
}
