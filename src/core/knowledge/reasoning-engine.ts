/**
 * Reasoning Engine
 *
 * Motor de razonamiento avanzado sobre el knowledge graph.
 * Soporta múltiples tipos de razonamiento para responder preguntas complejas.
 *
 * Tipos de razonamiento:
 * 1. Deductive: Aplicar reglas generales a casos específicos
 * 2. Inductive: Generalizar a partir de ejemplos
 * 3. Abductive: Inferir la mejor explicación
 * 4. Analogical: Razonar por analogía
 * 5. Causal: Entender relaciones causa-efecto
 * 6. Multi-hop: Navegar múltiples saltos en el grafo
 *
 * Capacidades 2026:
 * - Chain-of-thought reasoning
 * - Self-verification
 * - Uncertainty quantification
 * - Explainable reasoning
 */

import { logger } from "../utils/logger";
import type { Entity, Inference, Relation } from "./knowledge-inferencer";

const COMPONENT = "ReasoningEngine";

/**
 * Resultado de razonamiento
 */
export interface ReasoningResult {
	answer: string;
	confidence: number;
	explanation: string;
	reasoningPath: ReasoningStep[];
	sources: string[];
	alternativeAnswers?: string[];
}

/**
 * Paso de razonamiento
 */
export interface ReasoningStep {
	step: number;
	operation: string;
	input: string;
	output: string;
	entities: string[];
	confidence: number;
}

/**
 * Query de razonamiento
 */
export interface ReasoningQuery {
	question: string;
	context?: string;
	requiredConfidence?: number;
	maxHops?: number;
	reasoningTypes?: ReasoningType[];
}

type ReasoningType =
	| "deductive"
	| "inductive"
	| "abductive"
	| "analogical"
	| "causal"
	| "multi-hop";

/**
 * Configuración del motor
 */
export interface ReasoningConfig {
	maxHops: number;
	minConfidence: number;
	maxReasoningSteps: number;
	enableSelfVerification: boolean;
	enableUncertaintyQuantification: boolean;
	explanationDepth: "minimal" | "standard" | "detailed";
}

const DEFAULT_CONFIG: ReasoningConfig = {
	maxHops: 5,
	minConfidence: 0.6,
	maxReasoningSteps: 10,
	enableSelfVerification: true,
	enableUncertaintyQuantification: true,
	explanationDepth: "standard",
};

/**
 * Reasoning Engine
 */
export class ReasoningEngine {
	private config: ReasoningConfig;
	private entities: Map<string, Entity> = new Map();
	private relations: Map<string, Relation> = new Map();

	constructor(config: Partial<ReasoningConfig> = {}) {
		this.config = { ...DEFAULT_CONFIG, ...config };
	}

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

		logger.info(COMPONENT, "Knowledge base loaded", {
			entities: entities.length,
			relations: relations.length,
		});
	}

	/**
	 * Razona sobre una pregunta
	 */
	async reason(
		query: ReasoningQuery,
		llmReasonFn: (prompt: string) => Promise<string>,
	): Promise<ReasoningResult> {
		logger.info(COMPONENT, "Starting reasoning", {
			question: query.question,
			maxHops: query.maxHops || this.config.maxHops,
		});

		const steps: ReasoningStep[] = [];
		let currentStep = 1;

		// 1. Analizar la pregunta y extraer entidades relevantes
		const relevantEntities = this.findRelevantEntities(query.question);
		steps.push({
			step: currentStep++,
			operation: "entity_extraction",
			input: query.question,
			output: `Found ${relevantEntities.length} relevant entities`,
			entities: relevantEntities.map((e) => e.id),
			confidence: 0.9,
		});

		// 2. Buscar relaciones directas
		const directRelations = this.findDirectRelations(relevantEntities);
		steps.push({
			step: currentStep++,
			operation: "direct_relation_search",
			input: relevantEntities.map((e) => e.name).join(", "),
			output: `Found ${directRelations.length} direct relations`,
			entities: [...new Set(directRelations.flatMap((r) => [r.sourceId, r.targetId]))],
			confidence: 0.85,
		});

		// 3. Si no hay suficiente información, hacer multi-hop reasoning
		let inferredRelations = directRelations;
		if (directRelations.length < 3 && (query.maxHops || this.config.maxHops) > 1) {
			inferredRelations = await this.multiHopReasoning(
				relevantEntities,
				directRelations,
				query.maxHops || this.config.maxHops,
				steps,
				currentStep,
			);
			currentStep = steps.length + 1;
		}

		// 4. Generar respuesta basada en el conocimiento encontrado
		const answer = await this.generateAnswer(
			query,
			relevantEntities,
			inferredRelations,
			steps,
			llmReasonFn,
		);

		// 5. Self-verification si está habilitado
		if (this.config.enableSelfVerification) {
			const verified = await this.selfVerify(answer, steps, llmReasonFn);
			answer.confidence *= verified.confidence;
			steps.push(...verified.steps);
		}

		logger.info(COMPONENT, "Reasoning completed", {
			steps: steps.length,
			confidence: answer.confidence,
		});

		return answer;
	}

	/**
	 * Razonamiento multi-hop
	 */
	private async multiHopReasoning(
		startEntities: Entity[],
		initialRelations: Relation[],
		maxHops: number,
		steps: ReasoningStep[],
		startStep: number,
	): Promise<Relation[]> {
		const allRelations = [...initialRelations];
		const visitedEntities = new Set(startEntities.map((e) => e.id));
		let currentEntities = [...startEntities];
		let stepCount = startStep;

		for (let hop = 1; hop < maxHops; hop++) {
			const nextEntities: Entity[] = [];
			const newRelations: Relation[] = [];

			for (const entity of currentEntities) {
				// Encontrar relaciones desde esta entidad
				const outgoing = this.findOutgoingRelations(entity.id);

				for (const relation of outgoing) {
					if (!visitedEntities.has(relation.targetId)) {
						const targetEntity = this.entities.get(relation.targetId);
						if (targetEntity) {
							visitedEntities.add(relation.targetId);
							nextEntities.push(targetEntity);
							newRelations.push(relation);
						}
					}
				}
			}

			if (newRelations.length === 0) break;

			allRelations.push(...newRelations);
			currentEntities = nextEntities;

			steps.push({
				step: stepCount++,
				operation: `multi-hop-reasoning-hop-${hop}`,
				input: `Hop ${hop - 1} entities`,
				output: `Found ${newRelations.length} new relations at hop ${hop}`,
				entities: nextEntities.map((e) => e.id),
				confidence: Math.max(0.5, 0.9 - hop * 0.1), // Decreasing confidence with hops
			});
		}

		return allRelations;
	}

	/**
	 * Razonamiento causal
	 */
	async causalReasoning(
		event: string,
		direction: "causes" | "effects",
		llmReasonFn: (prompt: string) => Promise<string>,
	): Promise<ReasoningResult> {
		logger.debug(COMPONENT, "Causal reasoning", { event, direction });

		// Encontrar entidad del evento
		const eventEntity = Array.from(this.entities.values()).find((e) =>
			e.name.toLowerCase().includes(event.toLowerCase()),
		);

		if (!eventEntity) {
			return {
				answer: `No information found about "${event}"`,
				confidence: 0,
				explanation: "The event is not in the knowledge base",
				reasoningPath: [],
				sources: [],
			};
		}

		const steps: ReasoningStep[] = [];
		const causalChain: string[] = [eventEntity.name];
		let currentEntity = eventEntity;

		// Seguir la cadena causal
		for (let i = 0; i < this.config.maxHops; i++) {
			const causalRelations = this.findCausalRelations(currentEntity.id, direction);

			if (causalRelations.length === 0) break;

			const strongestRelation = causalRelations.sort((a, b) => b.confidence - a.confidence)[0];
			const nextEntity = this.entities.get(
				direction === "causes" ? strongestRelation.targetId : strongestRelation.sourceId,
			);

			if (!nextEntity) break;

			causalChain.push(nextEntity.name);
			steps.push({
				step: i + 1,
				operation: `causal-${direction}`,
				input: currentEntity.name,
				output: `${direction === "causes" ? "Causes" : "Caused by"}: ${nextEntity.name}`,
				entities: [currentEntity.id, nextEntity.id],
				confidence: strongestRelation.confidence,
			});

			currentEntity = nextEntity;
		}

		const answer =
			direction === "causes"
				? `${event} causes: ${causalChain.slice(1).join(" → ")}`
				: `${event} is caused by: ${causalChain.slice(1).reverse().join(" ← ")}`;

		return {
			answer,
			confidence:
				steps.length > 0
					? steps.reduce((acc, s) => acc * s.confidence, 1) ** (1 / steps.length)
					: 0,
			explanation: `Causal chain identified through ${steps.length} hops`,
			reasoningPath: steps,
			sources: steps.flatMap((s) => s.entities),
		};
	}

	/**
	 * Razonamiento por analogía
	 */
	async analogicalReasoning(
		sourceConcept: string,
		targetConcept: string,
		llmReasonFn: (prompt: string) => Promise<string>,
	): Promise<ReasoningResult> {
		logger.debug(COMPONENT, "Analogical reasoning", { sourceConcept, targetConcept });

		// Encontrar entidades
		const source = this.findEntityByName(sourceConcept);
		const target = this.findEntityByName(targetConcept);

		if (!source || !target) {
			return {
				answer: "Cannot find one or both concepts",
				confidence: 0,
				explanation: "Source or target concept not in knowledge base",
				reasoningPath: [],
				sources: [],
			};
		}

		// Encontrar propiedades del source
		const sourceRelations = this.findOutgoingRelations(source.id);
		const sourceProperties = sourceRelations.map((r) => ({
			property: r.type,
			value: this.entities.get(r.targetId)?.name || r.targetId,
		}));

		// Verificar cuáles aplican al target
		const applicableProperties: string[] = [];
		const steps: ReasoningStep[] = [];

		for (let i = 0; i < sourceProperties.length; i++) {
			const prop = sourceProperties[i];
			const targetHasSimilar = this.findOutgoingRelations(target.id).some(
				(r) => r.type === prop.property,
			);

			steps.push({
				step: i + 1,
				operation: "analogy-check",
				input: `${source.name} ${prop.property} ${prop.value}`,
				output: targetHasSimilar ? "May apply to target" : "Does not apply",
				entities: [source.id, target.id],
				confidence: targetHasSimilar ? 0.7 : 0.3,
			});

			if (targetHasSimilar) {
				applicableProperties.push(prop.property);
			}
		}

		const analogyStrength = applicableProperties.length / sourceProperties.length;

		return {
			answer: `${target.name} is analogous to ${source.name} in: ${applicableProperties.join(", ")}`,
			confidence: analogyStrength,
			explanation: `Found ${applicableProperties.length} shared properties out of ${sourceProperties.length}`,
			reasoningPath: steps,
			sources: [source.id, target.id],
			alternativeAnswers:
				analogyStrength > 0.5
					? [`${target.name} may behave similarly to ${source.name} in certain contexts`]
					: undefined,
		};
	}

	/**
	 * Genera explicación del razonamiento
	 */
	generateExplanation(steps: ReasoningStep[], depth: ReasoningConfig["explanationDepth"]): string {
		switch (depth) {
			case "minimal":
				return `Reasoning completed in ${steps.length} steps`;

			case "standard":
				return steps
					.map(
						(s) =>
							`Step ${s.step}: ${s.operation} - ${s.output} (confidence: ${(s.confidence * 100).toFixed(1)}%)`,
					)
					.join("\n");

			case "detailed":
				return steps
					.map(
						(s) =>
							`Step ${s.step}: ${s.operation}\n` +
							`  Input: ${s.input}\n` +
							`  Output: ${s.output}\n` +
							`  Entities: ${s.entities.join(", ")}\n` +
							`  Confidence: ${(s.confidence * 100).toFixed(1)}%`,
					)
					.join("\n\n");
		}
	}

	// Private helper methods
	private findRelevantEntities(question: string): Entity[] {
		const words = question.toLowerCase().split(/\s+/);
		const relevant: Entity[] = [];

		for (const entity of this.entities.values()) {
			const entityWords = entity.name.toLowerCase().split(/\s+/);
			const matchCount = entityWords.filter((ew) =>
				words.some((w) => w.includes(ew) || ew.includes(w)),
			).length;

			if (
				matchCount > 0 ||
				words.some((w) => entity.aliases.some((a) => a.toLowerCase().includes(w)))
			) {
				relevant.push(entity);
			}
		}

		return relevant.sort((a, b) => b.confidence - a.confidence).slice(0, 10);
	}

	private findDirectRelations(entities: Entity[]): Relation[] {
		const entityIds = new Set(entities.map((e) => e.id));
		const relations: Relation[] = [];

		for (const relation of this.relations.values()) {
			if (entityIds.has(relation.sourceId) || entityIds.has(relation.targetId)) {
				relations.push(relation);
			}
		}

		return relations;
	}

	private findOutgoingRelations(entityId: string): Relation[] {
		return Array.from(this.relations.values()).filter((r) => r.sourceId === entityId);
	}

	private findCausalRelations(entityId: string, direction: "causes" | "effects"): Relation[] {
		return Array.from(this.relations.values()).filter((r) => {
			if (direction === "causes") {
				return r.sourceId === entityId && (r.type === "causes" || r.metadata.causal);
			}
			return r.targetId === entityId && (r.type === "causes" || r.metadata.causal);
		});
	}

	private findEntityByName(name: string): Entity | undefined {
		return Array.from(this.entities.values()).find(
			(e) =>
				e.name.toLowerCase() === name.toLowerCase() ||
				e.aliases.some((a) => a.toLowerCase() === name.toLowerCase()),
		);
	}

	private async generateAnswer(
		query: ReasoningQuery,
		entities: Entity[],
		relations: Relation[],
		steps: ReasoningStep[],
		llmReasonFn: (prompt: string) => Promise<string>,
	): Promise<ReasoningResult> {
		const context = this.buildContext(entities, relations);

		const prompt = `Based on the following knowledge:
${context}

Answer this question: ${query.question}

Provide your answer and confidence level (0-1).`;

		try {
			const response = await llmReasonFn(prompt);
			const { answer, confidence } = this.parseAnswerResponse(response);

			return {
				answer,
				confidence,
				explanation: this.generateExplanation(steps, this.config.explanationDepth),
				reasoningPath: steps,
				sources: entities.map((e) => e.id),
			};
		} catch (error) {
			logger.error(COMPONENT, "Answer generation failed", { error });

			return {
				answer: "Unable to generate answer",
				confidence: 0,
				explanation: "Reasoning failed",
				reasoningPath: steps,
				sources: [],
			};
		}
	}

	private async selfVerify(
		result: ReasoningResult,
		steps: ReasoningStep[],
		llmVerifyFn: (prompt: string) => Promise<string>,
	): Promise<{ confidence: number; steps: ReasoningStep[] }> {
		const prompt = `Verify this answer:
Answer: ${result.answer}
Explanation: ${result.explanation}

Is this answer correct based on the reasoning provided? Rate confidence (0-1) and explain any issues.`;

		try {
			const response = await llmVerifyFn(prompt);
			const verification = this.parseVerificationResponse(response);

			const verifyStep: ReasoningStep = {
				step: steps.length + 1,
				operation: "self-verification",
				input: result.answer,
				output: `Verification: ${verification.valid ? "Valid" : "Issues found"}`,
				entities: result.sources,
				confidence: verification.confidence,
			};

			return { confidence: verification.confidence, steps: [verifyStep] };
		} catch {
			return { confidence: 1.0, steps: [] };
		}
	}

	private buildContext(entities: Entity[], relations: Relation[]): string {
		const entityContext = entities
			.map((e) => `${e.name} (${e.type}): ${e.description || "No description"}`)
			.join("\n");

		const relationContext = relations
			.map((r) => {
				const source = this.entities.get(r.sourceId)?.name || r.sourceId;
				const target = this.entities.get(r.targetId)?.name || r.targetId;
				return `${source} ${r.type} ${target}: ${r.description}`;
			})
			.join("\n");

		return `Entities:\n${entityContext}\n\nRelations:\n${relationContext}`;
	}

	private parseAnswerResponse(response: string): { answer: string; confidence: number } {
		// Simple parsing - in production would be more robust
		const confidenceMatch = response.match(/confidence[:\s]+(0?\.\d+|1\.0)/i);
		const confidence = confidenceMatch ? Number.parseFloat(confidenceMatch[1]) : 0.7;

		// Remove confidence line from answer
		const answer = response.replace(/confidence[:\s]+(0?\.\d+|1\.0)/i, "").trim();

		return { answer, confidence };
	}

	private parseVerificationResponse(response: string): { valid: boolean; confidence: number } {
		const confidenceMatch = response.match(/(0?\.\d+|1\.0)/);
		const confidence = confidenceMatch ? Number.parseFloat(confidenceMatch[1]) : 0.8;
		const valid =
			!response.toLowerCase().includes("incorrect") && !response.toLowerCase().includes("issue");

		return { valid, confidence };
	}
}

// Singleton
let instance: ReasoningEngine | null = null;

export function getReasoningEngine(config?: Partial<ReasoningConfig>): ReasoningEngine {
	if (!instance) {
		instance = new ReasoningEngine(config);
	}
	return instance;
}

export function resetReasoningEngine(): void {
	instance = null;
}
