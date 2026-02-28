/**
 * Knowledge Generator
 *
 * Genera nuevo conocimiento a partir de información existente mediante:
 * - Razonamiento abductivo (inferir mejores explicaciones)
 * - Detección de analogías (patrones entre dominios)
 * - Generación de hipótesis (predicciones testeables)
 * - Síntesis cross-documento (integración de múltiples fuentes)
 *
 * Capacidades 2026:
 * - Abductive reasoning
 * - Analogical reasoning
 * - Hypothesis generation
 * - Cross-document synthesis
 * - Confidence calibration
 */

import type { RetrievedChunk } from "../retrieval/context-window-retrieval";
import { logger } from "../utils/logger";

const COMPONENT = "KnowledgeGenerator";

/**
 * Conocimiento sintetizado
 */
export interface SynthesizedKnowledge {
	statement: string;
	type: "inference" | "analogy" | "hypothesis" | "summary";
	confidence: number;
	sourceEvidence: Array<{ docId: string; chunkId: string; excerpt: string }>;
	reasoningChain: string[];
	validationStatus: "pending" | "confirmed" | "refuted";
}

/**
 * Analogía detectada
 */
export interface Analogy {
	sourceDomain: string;
	targetDomain: string;
	mapping: Map<string, string>;
	strength: number;
	explanation: string;
}

/**
 * Hipótesis generada
 */
export interface Hypothesis {
	statement: string;
	confidence: number;
	testability: "high" | "medium" | "low";
	predictions: string[];
	validationCriteria: string[];
}

/**
 * Grafo de conocimiento (simplificado)
 */
export interface KnowledgeGraph {
	entities: Array<{ id: string; name: string; type: string }>;
	relations: Array<{ source: string; target: string; type: string }>;
}

/**
 * Configuración del generador
 */
export interface GeneratorConfig {
	minConfidence: number;
	maxSynthesizedStatements: number;
	enableAbductiveReasoning: boolean;
	enableAnalogicalReasoning: boolean;
	enableHypothesisGeneration: boolean;
}

const DEFAULT_CONFIG: GeneratorConfig = {
	minConfidence: 0.6,
	maxSynthesizedStatements: 10,
	enableAbductiveReasoning: true,
	enableAnalogicalReasoning: true,
	enableHypothesisGeneration: true,
};

/**
 * Knowledge Generator
 */
export class KnowledgeGenerator {
	private config: GeneratorConfig;
	private llmCallFn?: (prompt: string) => Promise<string>;

	constructor(
		options: {
			config?: Partial<GeneratorConfig>;
			llmCallFn?: (prompt: string) => Promise<string>;
		} = {},
	) {
		this.config = { ...DEFAULT_CONFIG, ...options.config };
		this.llmCallFn = options.llmCallFn;
	}

	/**
	 * Sintetiza nuevo conocimiento a partir de chunks recuperados
	 */
	async synthesizeNewKnowledge(
		query: string,
		retrievedChunks: RetrievedChunk[],
		existingKnowledge?: KnowledgeGraph,
	): Promise<SynthesizedKnowledge[]> {
		logger.info(COMPONENT, "Synthesizing knowledge", {
			query: query.substring(0, 100),
			chunks: retrievedChunks.length,
		});

		const synthesized: SynthesizedKnowledge[] = [];

		// 1. Inferencias abductivas (mejores explicaciones)
		if (this.config.enableAbductiveReasoning) {
			const abductive = await this.generateAbductiveInferences(query, retrievedChunks);
			synthesized.push(...abductive);
		}

		// 2. Síntesis cross-documento
		const crossDoc = this.synthesizeCrossDocument(retrievedChunks);
		synthesized.push(...crossDoc);

		// 3. Integrar con conocimiento existente
		if (existingKnowledge) {
			const integrated = await this.integrateWithExistingKnowledge(
				query,
				retrievedChunks,
				existingKnowledge,
			);
			synthesized.push(...integrated);
		}

		// Calibrar confianzas
		const calibrated = this.calibrateConfidences(synthesized);

		logger.info(COMPONENT, "Knowledge synthesis completed", {
			statements: calibrated.length,
			avgConfidence: calibrated.reduce((a, s) => a + s.confidence, 0) / (calibrated.length || 1),
		});

		return calibrated.slice(0, this.config.maxSynthesizedStatements);
	}

	/**
	 * Detecta analogías entre dominios
	 */
	async detectAnalogies(sourceContent: string, targetDomain: string): Promise<Analogy[]> {
		if (!this.llmCallFn) {
			return [];
		}

		logger.debug(COMPONENT, "Detecting analogies", { targetDomain });

		const prompt = `Analyze the following content and identify analogies with the domain of "${targetDomain}".

Content: """${sourceContent.substring(0, 1500)}"""

For each analogy found, provide:
1. Source concept
2. Target concept  
3. Mapping between them
4. Strength (0-1)
5. Explanation

Return as JSON array:
[{"sourceConcept": "...", "targetConcept": "...", "mapping": {"a": "b"}, "strength": 0.8, "explanation": "..."}]`;

		try {
			const response = await this.llmCallFn(prompt);
			const parsed = JSON.parse(response);

			return parsed.map((a: any) => ({
				sourceDomain: "source",
				targetDomain,
				mapping: new Map(Object.entries(a.mapping || {})),
				strength: a.strength || 0.6,
				explanation: a.explanation || "",
			}));
		} catch (error) {
			logger.warn(COMPONENT, "Analogy detection failed", { error });
			return [];
		}
	}

	/**
	 * Genera hipótesis testeables
	 */
	async generateHypotheses(domain: string, evidence: string[], count = 3): Promise<Hypothesis[]> {
		if (!this.llmCallFn) {
			return [];
		}

		logger.debug(COMPONENT, "Generating hypotheses", { domain, count });

		const evidenceText = evidence.slice(0, 5).join("\n\n");

		const prompt = `Based on the following evidence about "${domain}", generate ${count} testable hypotheses.

Evidence:
"""${evidenceText.substring(0, 2000)}"""

For each hypothesis, provide:
1. The hypothesis statement
2. Confidence level (0-1)
3. Testability (high/medium/low)
4. Predictions that would confirm it
5. Validation criteria

Return as JSON array:
[{"statement": "...", "confidence": 0.8, "testability": "high", "predictions": [...], "validationCriteria": [...]}]`;

		try {
			const response = await this.llmCallFn(prompt);
			const parsed = JSON.parse(response);

			return parsed.map((h: any) => ({
				statement: h.statement,
				confidence: h.confidence || 0.6,
				testability: h.testability || "medium",
				predictions: h.predictions || [],
				validationCriteria: h.validationCriteria || [],
			}));
		} catch (error) {
			logger.warn(COMPONENT, "Hypothesis generation failed", { error });
			return [];
		}
	}

	/**
	 * Valida conocimiento sintetizado
	 */
	async validateSynthesis(
		knowledge: SynthesizedKnowledge,
		sourceChunks: RetrievedChunk[],
	): Promise<{
		valid: boolean;
		confidence: number;
		issues: string[];
	}> {
		const issues: string[] = [];
		let confidence = knowledge.confidence;

		// Verificar soporte en fuentes
		const sourceSupport = knowledge.sourceEvidence.filter((ev) =>
			sourceChunks.some((c) => c.id === ev.chunkId),
		);

		if (sourceSupport.length === 0) {
			issues.push("No direct source support found");
			confidence *= 0.7;
		}

		// Verificar consistencia lógica
		if (knowledge.reasoningChain.length < 2 && knowledge.type === "inference") {
			issues.push("Insufficient reasoning chain");
			confidence *= 0.8;
		}

		// Verificar confianza mínima
		if (knowledge.confidence < this.config.minConfidence) {
			issues.push("Confidence below threshold");
		}

		return {
			valid: issues.length === 0 || confidence >= this.config.minConfidence,
			confidence: Math.min(1, confidence),
			issues,
		};
	}

	/**
	 * Genera inferencias abductivas (mejores explicaciones)
	 */
	private async generateAbductiveInferences(
		query: string,
		chunks: RetrievedChunk[],
	): Promise<SynthesizedKnowledge[]> {
		if (!this.llmCallFn || chunks.length === 0) {
			return [];
		}

		const context = chunks
			.map((c) => c.content)
			.join("\n\n")
			.substring(0, 2000);

		const prompt = `Given the question "${query}" and the following evidence, what is the most likely explanation?

Evidence:
"""${context}"""

Provide:
1. The inferred explanation
2. Confidence in this explanation
3. Alternative explanations considered

Return as JSON:
{"explanation": "...", "confidence": 0.8, "alternatives": [...]}`;

		try {
			const response = await this.llmCallFn(prompt);
			const parsed = JSON.parse(response);

			return [
				{
					statement: parsed.explanation,
					type: "inference",
					confidence: parsed.confidence || 0.7,
					sourceEvidence: chunks.slice(0, 3).map((c) => ({
						docId: c.metadata?.docId || "unknown",
						chunkId: c.id,
						excerpt: c.content.substring(0, 200),
					})),
					reasoningChain: ["Evidence collection", "Abductive inference", parsed.explanation],
					validationStatus: "pending",
				},
			];
		} catch (error) {
			logger.warn(COMPONENT, "Abductive inference failed", { error });
			return [];
		}
	}

	/**
	 * Sintetiza información de múltiples documentos
	 */
	private synthesizeCrossDocument(chunks: RetrievedChunk[]): SynthesizedKnowledge[] {
		// Agrupar por documento
		const byDoc = new Map<string, RetrievedChunk[]>();
		for (const chunk of chunks) {
			const docId = chunk.metadata?.docId || "unknown";
			if (!byDoc.has(docId)) {
				byDoc.set(docId, []);
			}
			byDoc.get(docId)!.push(chunk);
		}

		const synthesized: SynthesizedKnowledge[] = [];

		// Si hay múltiples documentos, crear síntesis
		if (byDoc.size > 1) {
			const docIds = Array.from(byDoc.keys());
			synthesized.push({
				statement: `Cross-document synthesis from ${docIds.length} sources: ${docIds.join(", ")}`,
				type: "summary",
				confidence: 0.75,
				sourceEvidence: chunks.slice(0, 5).map((c) => ({
					docId: c.metadata?.docId || "unknown",
					chunkId: c.id,
					excerpt: c.content.substring(0, 150),
				})),
				reasoningChain: ["Multi-source aggregation", "Consistency check"],
				validationStatus: "pending",
			});
		}

		return synthesized;
	}

	/**
	 * Integra con conocimiento existente
	 */
	private async integrateWithExistingKnowledge(
		query: string,
		chunks: RetrievedChunk[],
		existingKnowledge: KnowledgeGraph,
	): Promise<SynthesizedKnowledge[]> {
		// Buscar entidades en chunks que conecten con el grafo existente
		const chunkText = chunks.map((c) => c.content).join(" ");
		const connectedEntities = existingKnowledge.entities.filter((e) =>
			chunkText.toLowerCase().includes(e.name.toLowerCase()),
		);

		if (connectedEntities.length === 0) {
			return [];
		}

		return [
			{
				statement: `New information connects with existing knowledge through: ${connectedEntities.map((e) => e.name).join(", ")}`,
				type: "inference",
				confidence: 0.8,
				sourceEvidence: chunks.slice(0, 3).map((c) => ({
					docId: c.metadata?.docId || "unknown",
					chunkId: c.id,
					excerpt: c.content.substring(0, 150),
				})),
				reasoningChain: ["Entity matching", "Knowledge graph integration"],
				validationStatus: "pending",
			},
		];
	}

	/**
	 * Calibra confianzas de conocimiento sintetizado
	 */
	private calibrateConfidences(knowledge: SynthesizedKnowledge[]): SynthesizedKnowledge[] {
		return knowledge.map((k) => {
			// Ajustar según número de fuentes
			const sourceFactor = Math.min(1, k.sourceEvidence.length / 3);

			// Ajustar según longitud de razonamiento
			const reasoningFactor = Math.min(1, k.reasoningChain.length / 3);

			// Calibración final
			const calibratedConfidence =
				k.confidence * (0.5 + 0.25 * sourceFactor + 0.25 * reasoningFactor);

			return {
				...k,
				confidence: Math.min(1, Math.max(0, calibratedConfidence)),
			};
		});
	}
}

// Singleton
let instance: KnowledgeGenerator | null = null;

export function getKnowledgeGenerator(
	options?: ConstructorParameters<typeof KnowledgeGenerator>[0],
): KnowledgeGenerator {
	if (!instance) {
		instance = new KnowledgeGenerator(options);
	}
	return instance;
}

export function resetKnowledgeGenerator(): void {
	instance = null;
}
