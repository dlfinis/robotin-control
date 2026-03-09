/**
 * Knowledge Inferencer
 *
 * Sistema avanzado de inferencia de conocimiento a partir de texto.
 * Extrae entidades, relaciones, inferencias implícitas y genera nuevo conocimiento.
 *
 * Capacidades:
 * 1. Entity Extraction: Identifica entidades con tipos y atributos
 * 2. Relation Extraction: Descubre relaciones semánticas entre entidades
 * 3. Inference Generation: Deduce conocimiento implícito
 * 4. Knowledge Fusion: Combina conocimiento de múltiples fuentes
 * 5. Contradiction Detection: Identifica inconsistencias
 *
 * Técnicas 2026:
 * - Few-shot prompting para extracción precisa
 * - Graph-based reasoning para inferencias multi-salto
 * - Causal inference para relaciones causa-efecto
 * - Abductive reasoning para hipótesis
 */

import { logger } from "../utils/logger";

const COMPONENT = "KnowledgeInferencer";

/**
 * Tipos de entidades soportadas
 */
export type EntityType =
	| "person"
	| "organization"
	| "location"
	| "concept"
	| "product"
	| "technology"
	| "process"
	| "metric"
	| "event"
	| "document"
	| "custom";

/**
 * Entidad extraída
 */
export interface Entity {
	id: string;
	name: string;
	type: EntityType;
	description?: string;
	attributes: Record<string, string | number | boolean>;
	sources: string[]; // chunk IDs donde aparece
	confidence: number;
	aliases: string[];
}

/**
 * Tipo de relación
 */
export type RelationType =
	| "is_a" // taxonomía
	| "part_of" // composición
	| "uses" // dependencia
	| "produces" // output
	| "depends_on" // requisito
	| "causes" // causal
	| "enables" // facilitación
	| "contradicts" // oposición
	| "similar_to" // similitud
	| "related_to" // general
	| "precedes" // temporal
	| "contains" // inclusión
	| "custom";

/**
 * Relación entre entidades
 */
export interface Relation {
	id: string;
	sourceId: string;
	targetId: string;
	type: RelationType;
	description: string;
	confidence: number;
	evidence: string[]; // textos de evidencia
	metadata: {
		temporal?: boolean;
		causal?: boolean;
		bidirectional?: boolean;
	};
}

/**
 * Inferencia generada
 */
export interface Inference {
	id: string;
	type: "deductive" | "inductive" | "abductive" | "analogical";
	premises: string[];
	conclusion: string;
	confidence: number;
	entities: string[]; // IDs de entidades involucradas
	explanation: string;
	sources: string[];
}

/**
 * Conflicto de conocimiento detectado
 */
export interface KnowledgeConflict {
	id: string;
	entities: string[];
	statements: Array<{
		text: string;
		source: string;
		confidence: number;
	}>;
	type: "contradiction" | "ambiguity" | "incompleteness";
	severity: "low" | "medium" | "high";
	suggestedResolution?: string;
}

/**
 * Configuración del inferencer
 */
export interface InferencerConfig {
	minConfidence: number;
	maxEntitiesPerChunk: number;
	maxRelationsPerEntity: number;
	enableCausalInference: boolean;
	enableAbductiveReasoning: boolean;
	enableContradictionDetection: boolean;
	entityTypes: EntityType[];
}

const DEFAULT_CONFIG: InferencerConfig = {
	minConfidence: 0.7,
	maxEntitiesPerChunk: 20,
	maxRelationsPerEntity: 10,
	enableCausalInference: true,
	enableAbductiveReasoning: true,
	enableContradictionDetection: true,
	entityTypes: [
		"person",
		"organization",
		"location",
		"concept",
		"product",
		"technology",
		"process",
		"metric",
		"event",
	],
};

/**
 * Knowledge Inferencer
 */
export class KnowledgeInferencer {
	private config: InferencerConfig;

	constructor(config: Partial<InferencerConfig> = {}) {
		this.config = { ...DEFAULT_CONFIG, ...config };
	}

	/**
	 * Extrae entidades de un chunk de texto
	 */
	async extractEntities(
		content: string,
		chunkId: string,
		llmExtractFn: (prompt: string) => Promise<string>,
	): Promise<Entity[]> {
		logger.debug(COMPONENT, "Extracting entities", { chunkId, contentLength: content.length });

		const prompt = this.buildEntityExtractionPrompt(content);

		try {
			const response = await llmExtractFn(prompt);
			const entities = this.parseEntityResponse(response, chunkId);

			logger.info(COMPONENT, "Entities extracted", {
				chunkId,
				count: entities.length,
				types: this.countByType(entities),
			});

			return entities;
		} catch (error) {
			logger.error(COMPONENT, "Entity extraction failed", { error, chunkId });
			return [];
		}
	}

	/**
	 * Extrae relaciones entre entidades
	 */
	async extractRelations(
		entities: Entity[],
		content: string,
		chunkId: string,
		llmExtractFn: (prompt: string) => Promise<string>,
	): Promise<Relation[]> {
		if (entities.length < 2) return [];

		logger.debug(COMPONENT, "Extracting relations", {
			chunkId,
			entityCount: entities.length,
		});

		const prompt = this.buildRelationExtractionPrompt(entities, content);

		try {
			const response = await llmExtractFn(prompt);
			const relations = this.parseRelationResponse(response, entities, chunkId);

			logger.info(COMPONENT, "Relations extracted", {
				chunkId,
				count: relations.length,
				types: this.countRelationsByType(relations),
			});

			return relations;
		} catch (error) {
			logger.error(COMPONENT, "Relation extraction failed", { error, chunkId });
			return [];
		}
	}

	/**
	 * Genera inferencias a partir de entidades y relaciones
	 */
	async generateInferences(
		entities: Entity[],
		relations: Relation[],
		llmInferFn: (prompt: string) => Promise<string>,
	): Promise<Inference[]> {
		logger.debug(COMPONENT, "Generating inferences", {
			entityCount: entities.length,
			relationCount: relations.length,
		});

		const inferences: Inference[] = [];

		// Inferencia deductiva
		if (this.config.enableCausalInference) {
			const causalInferences = await this.generateCausalInferences(entities, relations, llmInferFn);
			inferences.push(...causalInferences);
		}

		// Inferencia abductiva
		if (this.config.enableAbductiveReasoning) {
			const abductiveInferences = await this.generateAbductiveInferences(
				entities,
				relations,
				llmInferFn,
			);
			inferences.push(...abductiveInferences);
		}

		// Inferencia por analogía
		const analogicalInferences = await this.generateAnalogicalInferences(
			entities,
			relations,
			llmInferFn,
		);
		inferences.push(...analogicalInferences);

		logger.info(COMPONENT, "Inferences generated", {
			count: inferences.length,
			byType: this.countInferencesByType(inferences),
		});

		return inferences;
	}

	/**
	 * Detecta conflictos en el conocimiento
	 */
	detectConflicts(
		entities: Entity[],
		relations: Relation[],
		inferences: Inference[],
	): KnowledgeConflict[] {
		const conflicts: KnowledgeConflict[] = [];

		// Detectar contradicciones directas
		const contradictions = this.findContradictions(relations);
		conflicts.push(...contradictions);

		// Detectar ambigüedades
		const ambiguities = this.findAmbiguities(entities);
		conflicts.push(...ambiguities);

		// Detectar inconsistencias en inferencias
		const inferenceConflicts = this.findInferenceConflicts(inferences);
		conflicts.push(...inferenceConflicts);

		logger.info(COMPONENT, "Conflicts detected", {
			count: conflicts.length,
			byType: this.countConflictsByType(conflicts),
		});

		return conflicts;
	}

	/**
	 * Fusiona conocimiento de múltiples fuentes
	 */
	fuseKnowledge(
		entitiesList: Entity[][],
		relationsList: Relation[][],
	): { entities: Entity[]; relations: Relation[] } {
		// Merge entities by name (with disambiguation)
		const entityMap = new Map<string, Entity>();

		for (const entities of entitiesList) {
			for (const entity of entities) {
				const key = this.normalizeEntityName(entity.name);
				const existing = entityMap.get(key);

				if (existing) {
					// Merge attributes and sources
					entityMap.set(key, this.mergeEntities(existing, entity));
				} else {
					entityMap.set(key, entity);
				}
			}
		}

		const fusedEntities = Array.from(entityMap.values());

		// Merge relations
		const relationMap = new Map<string, Relation>();

		for (const relations of relationsList) {
			for (const relation of relations) {
				const key = `${relation.sourceId}-${relation.type}-${relation.targetId}`;
				const existing = relationMap.get(key);

				if (existing) {
					relationMap.set(key, this.mergeRelations(existing, relation));
				} else {
					relationMap.set(key, relation);
				}
			}
		}

		const fusedRelations = Array.from(relationMap.values());

		logger.info(COMPONENT, "Knowledge fused", {
			entities: fusedEntities.length,
			relations: fusedRelations.length,
		});

		return { entities: fusedEntities, relations: fusedRelations };
	}

	/**
	 * Genera inferencias causales
	 */
	private async generateCausalInferences(
		entities: Entity[],
		relations: Relation[],
		llmInferFn: (prompt: string) => Promise<string>,
	): Promise<Inference[]> {
		const causalRelations = relations.filter(
			(r) => r.type === "causes" || r.type === "enables" || r.metadata.causal,
		);

		if (causalRelations.length === 0) return [];

		const prompt = `Given these causal relationships:
${causalRelations.map((r) => `- ${r.description}`).join("\n")}

What causal inferences can you make? Consider:
1. Chain effects (A → B → C)
2. Common causes
3. Causal sufficiency/necessity

Return inferences as JSON array:
[{"conclusion": "...", "confidence": 0.9, "explanation": "..."}]`;

		try {
			const response = await llmInferFn(prompt);
			return this.parseInferenceResponse(response, "deductive", entities);
		} catch (error) {
			logger.warn(COMPONENT, "Causal inference failed", { error });
			return [];
		}
	}

	/**
	 * Genera inferencias abductivas (hipótesis)
	 */
	private async generateAbductiveInferences(
		entities: Entity[],
		relations: Relation[],
		llmInferFn: (prompt: string) => Promise<string>,
	): Promise<Inference[]> {
		const prompt = `Given these entities and relationships:
Entities: ${entities.map((e) => `${e.name} (${e.type})`).join(", ")}

What are the most likely explanations or underlying causes for these observations?
Generate hypotheses that would best explain the patterns.

Return as JSON array:
[{"conclusion": "Hypothesis: ...", "confidence": 0.8, "explanation": "..."}]`;

		try {
			const response = await llmInferFn(prompt);
			return this.parseInferenceResponse(response, "abductive", entities);
		} catch (error) {
			logger.warn(COMPONENT, "Abductive inference failed", { error });
			return [];
		}
	}

	/**
	 * Genera inferencias por analogía
	 */
	private async generateAnalogicalInferences(
		entities: Entity[],
		relations: Relation[],
		llmInferFn: (prompt: string) => Promise<string>,
	): Promise<Inference[]> {
		// Find similar entity pairs
		const similarPairs = this.findSimilarEntityPairs(entities, relations);

		if (similarPairs.length === 0) return [];

		const prompt = `Given these similar entity pairs:
${similarPairs.map((p) => `- ${p.a.name} is similar to ${p.b.name}`).join("\n")}

What properties or relationships from one might apply to the other by analogy?

Return as JSON array:
[{"conclusion": "By analogy, ...", "confidence": 0.7, "explanation": "..."}]`;

		try {
			const response = await llmInferFn(prompt);
			return this.parseInferenceResponse(response, "analogical", entities);
		} catch (error) {
			logger.warn(COMPONENT, "Analogical inference failed", { error });
			return [];
		}
	}

	/**
	 * Encuentra contradicciones en relaciones
	 */
	private findContradictions(relations: Relation[]): KnowledgeConflict[] {
		const conflicts: KnowledgeConflict[] = [];
		const relationMap = new Map<string, Relation[]>();

		// Group by entity pair
		for (const relation of relations) {
			const key = [relation.sourceId, relation.targetId].sort().join("-");
			if (!relationMap.has(key)) {
				relationMap.set(key, []);
			}
			relationMap.get(key)!.push(relation);
		}

		// Check for contradictions
		for (const [key, rels] of relationMap) {
			if (rels.length < 2) continue;

			const contradictory = rels.filter(
				(r) => r.type === "contradicts" || this.areContradictory(rels[0], r),
			);

			if (contradictory.length > 0) {
				conflicts.push({
					id: `conflict-${key}`,
					entities: [rels[0].sourceId, rels[0].targetId],
					statements: rels.map((r) => ({
						text: r.description,
						source: r.id,
						confidence: r.confidence,
					})),
					type: "contradiction",
					severity: "high",
				});
			}
		}

		return conflicts;
	}

	/**
	 * Encuentra ambigüedades en entidades
	 */
	private findAmbiguities(entities: Entity[]): KnowledgeConflict[] {
		const conflicts: KnowledgeConflict[] = [];
		const nameMap = new Map<string, Entity[]>();

		// Group by normalized name
		for (const entity of entities) {
			const key = this.normalizeEntityName(entity.name);
			if (!nameMap.has(key)) {
				nameMap.set(key, []);
			}
			nameMap.get(key)!.push(entity);
		}

		// Check for ambiguous references
		for (const [name, ents] of nameMap) {
			if (ents.length > 1 && ents.some((e) => e.type !== ents[0].type)) {
				conflicts.push({
					id: `ambiguity-${name}`,
					entities: ents.map((e) => e.id),
					statements: ents.map((e) => ({
						text: `${e.name} is a ${e.type}`,
						source: e.sources[0] || "unknown",
						confidence: e.confidence,
					})),
					type: "ambiguity",
					severity: "medium",
					suggestedResolution: "Disambiguate using context or create separate entities",
				});
			}
		}

		return conflicts;
	}

	/**
	 * Encuentra conflictos en inferencias
	 */
	private findInferenceConflicts(inferences: Inference[]): KnowledgeConflict[] {
		const conflicts: KnowledgeConflict[] = [];

		// Check for contradictory conclusions
		for (let i = 0; i < inferences.length; i++) {
			for (let j = i + 1; j < inferences.length; j++) {
				const inf1 = inferences[i];
				const inf2 = inferences[j];

				if (this.areContradictoryConclusions(inf1.conclusion, inf2.conclusion)) {
					conflicts.push({
						id: `inference-conflict-${i}-${j}`,
						entities: [...new Set([...inf1.entities, ...inf2.entities])],
						statements: [
							{ text: inf1.conclusion, source: inf1.id, confidence: inf1.confidence },
							{ text: inf2.conclusion, source: inf2.id, confidence: inf2.confidence },
						],
						type: "contradiction",
						severity: inf1.confidence > 0.8 && inf2.confidence > 0.8 ? "high" : "medium",
					});
				}
			}
		}

		return conflicts;
	}

	// Helper methods
	private buildEntityExtractionPrompt(content: string): string {
		return `Extract entities from the following text. For each entity, provide:
1. Name
2. Type (person, organization, location, concept, product, technology, process, metric, event)
3. Brief description
4. Key attributes

Text: """${content.substring(0, 2000)}"""

Return as JSON array:
[{"name": "...", "type": "...", "description": "...", "attributes": {...}}]`;
	}

	private buildRelationExtractionPrompt(entities: Entity[], content: string): string {
		return `Given these entities: ${entities.map((e) => e.name).join(", ")}

Extract relationships between them from this text:
"""${content.substring(0, 2000)}"""

Relation types: is_a, part_of, uses, produces, depends_on, causes, enables, contradicts, similar_to, related_to, precedes, contains

Return as JSON array:
[{"source": "EntityName", "target": "EntityName", "type": "...", "description": "..."}]`;
	}

	private parseEntityResponse(response: string, chunkId: string): Entity[] {
		try {
			const parsed = JSON.parse(response);
			return parsed.map((e: any, i: number) => ({
				id: `entity-${chunkId}-${i}`,
				name: e.name,
				type: e.type,
				description: e.description,
				attributes: e.attributes || {},
				sources: [chunkId],
				confidence: e.confidence || 0.8,
				aliases: e.aliases || [],
			}));
		} catch {
			return [];
		}
	}

	private parseRelationResponse(response: string, entities: Entity[], chunkId: string): Relation[] {
		try {
			const parsed = JSON.parse(response);
			const entityMap = new Map(entities.map((e) => [e.name, e.id]));

			return parsed
				.map((r: any, i: number) => {
					const sourceId = entityMap.get(r.source);
					const targetId = entityMap.get(r.target);
					if (!sourceId || !targetId) return null;

					return {
						id: `relation-${chunkId}-${i}`,
						sourceId,
						targetId,
						type: r.type,
						description: r.description,
						confidence: r.confidence || 0.8,
						evidence: [chunkId],
						metadata: r.metadata || {},
					};
				})
				.filter(Boolean) as Relation[];
		} catch {
			return [];
		}
	}

	private parseInferenceResponse(
		response: string,
		type: Inference["type"],
		entities: Entity[],
	): Inference[] {
		try {
			const parsed = JSON.parse(response);
			return parsed.map((inf: any, i: number) => ({
				id: `inference-${type}-${i}`,
				type,
				premises: inf.premises || [],
				conclusion: inf.conclusion,
				confidence: inf.confidence || 0.7,
				entities: entities.map((e) => e.id),
				explanation: inf.explanation,
				sources: [],
			}));
		} catch {
			return [];
		}
	}

	private normalizeEntityName(name: string): string {
		return name.toLowerCase().replace(/\s+/g, "_");
	}

	private mergeEntities(e1: Entity, e2: Entity): Entity {
		return {
			...e1,
			sources: [...new Set([...e1.sources, ...e2.sources])],
			aliases: [...new Set([...e1.aliases, ...e2.aliases, e2.name])],
			attributes: { ...e1.attributes, ...e2.attributes },
			confidence: Math.max(e1.confidence, e2.confidence),
		};
	}

	private mergeRelations(r1: Relation, r2: Relation): Relation {
		return {
			...r1,
			evidence: [...new Set([...r1.evidence, ...r2.evidence])],
			confidence: Math.max(r1.confidence, r2.confidence),
		};
	}

	private areContradictory(r1: Relation, r2: Relation): boolean {
		const opposites: Record<string, string[]> = {
			causes: ["prevents", "blocks"],
			enables: ["prevents", "blocks"],
			is_a: ["is_not"],
		};
		return opposites[r1.type]?.includes(r2.type) || false;
	}

	private areContradictoryConclusions(c1: string, c2: string): boolean {
		// Simple heuristic: check for negation
		const negations = ["not", "no", "never", "false"];
		const c1HasNegation = negations.some((n) => c1.toLowerCase().includes(n));
		const c2HasNegation = negations.some((n) => c2.toLowerCase().includes(n));
		return (
			c1HasNegation !== c2HasNegation &&
			c1
				.toLowerCase()
				.replace(/\b(not|no|never)\b/g, "")
				.trim() ===
				c2
					.toLowerCase()
					.replace(/\b(not|no|never)\b/g, "")
					.trim()
		);
	}

	private findSimilarEntityPairs(
		entities: Entity[],
		relations: Relation[],
	): Array<{ a: Entity; b: Entity }> {
		const pairs: Array<{ a: Entity; b: Entity }> = [];
		const similarRelations = relations.filter((r) => r.type === "similar_to");

		for (const rel of similarRelations) {
			const a = entities.find((e) => e.id === rel.sourceId);
			const b = entities.find((e) => e.id === rel.targetId);
			if (a && b) pairs.push({ a, b });
		}

		return pairs;
	}

	private countByType(entities: Entity[]): Record<string, number> {
		return entities.reduce(
			(acc, e) => {
				acc[e.type] = (acc[e.type] || 0) + 1;
				return acc;
			},
			{} as Record<string, number>,
		);
	}

	private countRelationsByType(relations: Relation[]): Record<string, number> {
		return relations.reduce(
			(acc, r) => {
				acc[r.type] = (acc[r.type] || 0) + 1;
				return acc;
			},
			{} as Record<string, number>,
		);
	}

	private countInferencesByType(inferences: Inference[]): Record<string, number> {
		return inferences.reduce(
			(acc, i) => {
				acc[i.type] = (acc[i.type] || 0) + 1;
				return acc;
			},
			{} as Record<string, number>,
		);
	}

	private countConflictsByType(conflicts: KnowledgeConflict[]): Record<string, number> {
		return conflicts.reduce(
			(acc, c) => {
				acc[c.type] = (acc[c.type] || 0) + 1;
				return acc;
			},
			{} as Record<string, number>,
		);
	}
}

/**
 * Opciones de inferencia
 */
export interface InferenceOptions {
	maxDepth?: number;
	minConfidence?: number;
	maxPaths?: number;
	includeWeakRelations?: boolean;
}

/**
 * Conexión inferida
 */
export interface InferredConnection {
	source: string;
	target: string;
	path: Array<{ entity: string; relation: string; confidence: number }>;
	confidence: number;
	evidence: string[];
}

/**
 * Knowledge Graph Inferencer - Multi-hop reasoning
 */
export class KnowledgeGraphInferencer {
	private entities: Map<string, Entity> = new Map();
	private relations: Map<string, Relation> = new Map();

	/**
	 * Carga el knowledge base
	 */
	loadKnowledgeBase(entities: Entity[], relations: Relation[]): void {
		this.entities.clear();
		this.relations.clear();

		for (const entity of entities) {
			this.entities.set(entity.id, entity);
		}

		for (const relation of relations) {
			this.relations.set(relation.id, relation);
		}
	}

	/**
	 * Infiere conexiones entre entidades (multi-hop reasoning)
	 */
	async inferConnections(
		entityName: string,
		options: InferenceOptions = {},
	): Promise<InferredConnection[]> {
		const { maxDepth = 3, minConfidence = 0.5, maxPaths = 10 } = options;

		logger.debug(COMPONENT, "Inferring connections", { entityName, maxDepth });

		// Encontrar entidad por nombre
		const startEntity = this.findEntityByName(entityName);
		if (!startEntity) {
			return [];
		}

		const connections: InferredConnection[] = [];
		const visited = new Set<string>();

		// BFS para encontrar conexiones
		const queue: Array<{
			entityId: string;
			path: Array<{ entity: string; relation: string; confidence: number }>;
			confidence: number;
			depth: number;
		}> = [
			{
				entityId: startEntity.id,
				path: [],
				confidence: 1.0,
				depth: 0,
			},
		];

		while (queue.length > 0 && connections.length < maxPaths) {
			const current = queue.shift()!;

			if (current.depth >= maxDepth) continue;
			if (visited.has(current.entityId)) continue;
			visited.add(current.entityId);

			// Encontrar relaciones desde esta entidad
			const outgoing = this.findOutgoingRelations(current.entityId);

			for (const relation of outgoing) {
				if (relation.confidence < minConfidence) continue;

				const targetEntity = this.entities.get(relation.targetId);
				if (!targetEntity) continue;

				const newPath = [
					...current.path,
					{
						entity: this.entities.get(relation.sourceId)?.name || relation.sourceId,
						relation: relation.type,
						confidence: relation.confidence,
					},
				];

				const newConfidence = current.confidence * relation.confidence;

				// Si llegamos a una entidad diferente, guardar conexión
				if (relation.targetId !== startEntity.id && current.path.length > 0) {
					connections.push({
						source: startEntity.name,
						target: targetEntity.name,
						path: newPath,
						confidence: newConfidence,
						evidence: relation.evidence,
					});
				}

				// Continuar explorando
				queue.push({
					entityId: relation.targetId,
					path: newPath,
					confidence: newConfidence,
					depth: current.depth + 1,
				});
			}
		}

		// Ordenar por confianza
		return connections.sort((a, b) => b.confidence - a.confidence).slice(0, maxPaths);
	}

	/**
	 * Encuentra caminos de razonamiento entre dos entidades
	 */
	async findReasoningPaths(
		startEntity: string,
		targetEntity: string,
		maxDepth = 5,
	): Promise<Array<{ path: string[]; confidence: number; explanation: string }>> {
		const start = this.findEntityByName(startEntity);
		const target = this.findEntityByName(targetEntity);

		if (!start || !target) {
			return [];
		}

		const paths: Array<{ path: string[]; confidence: number; explanation: string }> = [];
		const visited = new Set<string>();

		const dfs = (
			currentId: string,
			currentPath: string[],
			confidence: number,
			depth: number,
		): void => {
			if (depth > maxDepth) return;
			if (currentId === target.id) {
				paths.push({
					path: [...currentPath, target.name],
					confidence,
					explanation: this.buildPathExplanation(currentPath, target.name),
				});
				return;
			}
			if (visited.has(currentId)) return;

			visited.add(currentId);

			const outgoing = this.findOutgoingRelations(currentId);
			for (const relation of outgoing) {
				const entity = this.entities.get(relation.targetId);
				if (entity && !currentPath.includes(entity.name)) {
					dfs(
						relation.targetId,
						[...currentPath, entity.name],
						confidence * relation.confidence,
						depth + 1,
					);
				}
			}

			visited.delete(currentId);
		};

		dfs(start.id, [start.name], 1.0, 0);

		return paths.sort((a, b) => b.confidence - a.confidence);
	}

	/**
	 * Calcula la confianza de un camino inferido
	 */
	calculatePathConfidence(
		path: Array<{ entity: string; relation: string; confidence: number }>,
	): number {
		if (path.length === 0) return 0;
		const product = path.reduce((acc, p) => acc * p.confidence, 1);
		return product ** (1 / path.length); // Geometric mean
	}

	/**
	 * Extrae relaciones entre entidades desde contenido
	 */
	async extractEntityRelations(
		content: string,
		entities: Entity[],
	): Promise<Array<{ source: string; target: string; relation: string; confidence: number }>> {
		const relations: Array<{
			source: string;
			target: string;
			relation: string;
			confidence: number;
		}> = [];

		// Buscar co-ocurrencias de entidades en el contenido
		for (let i = 0; i < entities.length; i++) {
			for (let j = i + 1; j < entities.length; j++) {
				const e1 = entities[i];
				const e2 = entities[j];

				if (this.entitiesMentionedTogether(content, e1, e2)) {
					relations.push({
						source: e1.name,
						target: e2.name,
						relation: "related_to",
						confidence: 0.6,
					});
				}
			}
		}

		return relations;
	}

	// Private methods
	private findEntityByName(name: string): Entity | undefined {
		return Array.from(this.entities.values()).find(
			(e) =>
				e.name.toLowerCase() === name.toLowerCase() ||
				e.aliases.some((a) => a.toLowerCase() === name.toLowerCase()),
		);
	}

	private findOutgoingRelations(entityId: string): Relation[] {
		return Array.from(this.relations.values()).filter((r) => r.sourceId === entityId);
	}

	private entitiesMentionedTogether(content: string, e1: Entity, e2: Entity): boolean {
		const content_lower = content.toLowerCase();
		const e1Names = [e1.name.toLowerCase(), ...e1.aliases.map((a) => a.toLowerCase())];
		const e2Names = [e2.name.toLowerCase(), ...e2.aliases.map((a) => a.toLowerCase())];

		const e1Mentioned = e1Names.some((n) => content_lower.includes(n));
		const e2Mentioned = e2Names.some((n) => content_lower.includes(n));

		return e1Mentioned && e2Mentioned;
	}

	private buildPathExplanation(path: string[], target: string): string {
		if (path.length === 0) return `Direct connection to ${target}`;
		return `${path[0]} connects through ${path.slice(1).join(" → ")} to ${target}`;
	}
}

// Singleton
let instance: KnowledgeInferencer | null = null;
let graphInferencerInstance: KnowledgeGraphInferencer | null = null;

export function getKnowledgeInferencer(config?: Partial<InferencerConfig>): KnowledgeInferencer {
	if (!instance) {
		instance = new KnowledgeInferencer(config);
	}
	return instance;
}

export function getKnowledgeGraphInferencer(): KnowledgeGraphInferencer {
	if (!graphInferencerInstance) {
		graphInferencerInstance = new KnowledgeGraphInferencer();
	}
	return graphInferencerInstance;
}

export function resetKnowledgeInferencer(): void {
	instance = null;
}

export function resetKnowledgeGraphInferencer(): void {
	graphInferencerInstance = null;
}
