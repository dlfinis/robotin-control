/**
 * Sequential Reasoner
 *
 * Sistema de razonamiento paso a paso para queries complejas.
 * Inspirado en el patrón Sequential Thinking MCP server, adaptado
 * para el contexto de RoboRAG.
 *
 * ## Propósito
 * Reducir alucinaciones en queries que requieren múltiples fuentes
 * de información, análisis causal, o síntesis de conocimiento disperso.
 *
 * ## Flujo de Trabajo
 * 1. RETRIEVE: Búsqueda amplia inicial para entender el problema
 * 2. ANALYZE: Identificar gaps de información y necesidades adicionales
 * 3. SYNTHESIZE: Conectar piezas de información encontradas
 * 4. VERIFY: Validar coherencia interna y ausencia de contradicciones
 *
 * ## Configuración de Visibilidad
 * El reasoning puede configurarse como:
 * - 'visible': Mostrar pasos al usuario (debug/educación)
 * - 'hidden': Solo resultado final (producción)
 * - 'on_demand': Disponible bajo demanda (toggle UI)
 *
 * ## Ejemplo de Uso
 * ```typescript
 * const reasoner = getSequentialReasoner();
 * const result = await reasoner.reason(
 *   "¿Cómo sería el arte de vender desde la visión moderna de IA?",
 *   { visibility: 'visible' }
 * );
 * ```
 *
 * @module SequentialReasoner
 * @since 0.2.0
 */

import { getLogger } from "../../utils/logger";
import type { RetrievedChunk } from "../query/retrieval.service";

const logger = getLogger().child({ module: "SequentialReasoner" });

/**
 * Visibilidad del proceso de razonamiento
 */
export type ReasoningVisibility = "visible" | "hidden" | "on_demand";

/**
 * Tipo de acción en un paso de razonamiento
 */
export type ReasoningAction =
	| "retrieve" // Buscar información
	| "analyze" // Analizar lo encontrado
	| "synthesize" // Conectar piezas
	| "verify" // Validar coherencia
	| "revise"; // Corregir paso anterior

/**
 * Un paso individual en el proceso de razonamiento
 */
export interface ReasoningStep {
	/** Número de paso (1-indexed) */
	stepNumber: number;

	/** Total estimado de pasos (puede cambiar dinámicamente) */
	totalSteps: number;

	/** Tipo de acción realizada */
	action: ReasoningAction;

	/** Descripción del razonamiento en este paso */
	thought: string;

	/** Sub-query específica que se resolvió */
	query: string;

	/** Fuentes consultadas en este paso */
	sources: RetrievedChunk[];

	/** Conclusión parcial después de este paso */
	partialConclusion: string;

	/** Confianza en este paso (0-1) */
	confidence: number;

	/** Timestamp de ejecución */
	timestamp: Date;

	// Control de flujo avanzado

	/** Si este paso corrige uno anterior */
	isRevision?: boolean;

	/** Qué paso se está corrigiendo (si isRevision) */
	revisesStep?: number;

	/** Si descubrimos que necesitamos más pasos */
	needsMoreSteps?: boolean;

	/** Razón por la que necesitamos más pasos */
	reasonForMoreSteps?: string;

	/** Si este paso genera una rama alternativa de razonamiento */
	isBranch?: boolean;

	/** ID de la rama (para razonamiento paralelo futuro) */
	branchId?: string;
}

/**
 * Resultado completo del razonamiento secuencial
 */
export interface SequentialReasoningResult {
	/** Éxito del razonamiento */
	success: boolean;

	/** Pasos ejecutados */
	steps: ReasoningStep[];

	/** Respuesta final generada */
	finalAnswer: string;

	/** Confianza global del resultado (0-1) */
	totalConfidence: number;

	/** Resumen del camino lógico seguido */
	reasoningPath: string[];

	/** Fuentes finales usadas (deduplicadas) */
	finalSources: RetrievedChunk[];

	/** Tiempo total de razonamiento (ms) */
	durationMs: number;

	/** Metadata adicional */
	metadata: {
		/** Número total de pasos ejecutados */
		totalStepsExecuted: number;

		/** Número de revisiones realizadas */
		revisionsCount: number;

		/** Si se activaron pasos adicionales */
		expandedSteps: boolean;

		/** Tipos de acciones usadas */
		actionsUsed: ReasoningAction[];
	};
}

/**
 * Opciones de configuración para el razonamiento
 */
export interface ReasoningOptions {
	/** Visibilidad del proceso */
	visibility?: ReasoningVisibility;

	/** Máximo número de pasos permitidos */
	maxSteps?: number;

	/** Confianza mínima para considerar un paso válido */
	minStepConfidence?: number;

	/** Si permitir revisiones automáticas */
	allowRevisions?: boolean;

	/** Si expandir pasos cuando se detecten gaps */
	allowExpansion?: boolean;

	/** Contexto del proyecto */
	projectId?: string;

	/** Función de retrieval inyectada */
	retrieveFn: (query: string, limit?: number) => Promise<RetrievedChunk[]>;

	/** Función de generación de respuesta inyectada */
	generateFn: (prompt: string) => Promise<string>;
}

const DEFAULT_OPTIONS: Partial<ReasoningOptions> = {
	visibility: "hidden",
	maxSteps: 6,
	minStepConfidence: 0.6,
	allowRevisions: true,
	allowExpansion: true,
};

/**
 * Sequential Reasoner
 *
 * Implementa razonamiento paso a paso para queries complejas,
 * permitiendo transparencia, revisión y mejora progresiva de la calidad.
 */
export class SequentialReasoner {
	private options: Required<ReasoningOptions>;
	private steps: ReasoningStep[] = [];
	private currentStep = 0;
	private startTime = 0;

	constructor(options: ReasoningOptions) {
		this.options = { ...DEFAULT_OPTIONS, ...options } as Required<ReasoningOptions>;
	}

	/**
	 * Ejecuta el razonamiento secuencial completo
	 *
	 * @param query - Query original del usuario
	 * @returns Resultado del razonamiento con pasos y respuesta final
	 */
	async reason(query: string): Promise<SequentialReasoningResult> {
		this.startTime = Date.now();
		this.steps = [];
		this.currentStep = 0;

		logger.info({ query }, "Sequential reasoning started");

		try {
			// Paso 1: RETRIEVE - Entender qué se pregunta
			await this.executeRetrieveStep(query, "Entender la pregunta y buscar información inicial");

			// Paso 2: ANALYZE - Evaluar qué tenemos vs qué necesitamos
			await this.executeAnalyzeStep();

			// Si detectamos gaps y está permitido, expandir con retrieve adicional
			if (this.options.allowExpansion && this.detectInformationGaps()) {
				await this.executeExpansionStep();
			}

			// Paso 3: SYNTHESIZE - Conectar las piezas
			await this.executeSynthesizeStep();

			// Paso 4: VERIFY - Validar coherencia
			await this.executeVerifyStep();

			// Generar respuesta final
			const finalAnswer = await this.generateFinalAnswer(query);

			const result = this.buildResult(finalAnswer, true);

			logger.info(
				{
					duration: result.durationMs,
					steps: result.metadata.totalStepsExecuted,
					confidence: result.totalConfidence,
				},
				"Sequential reasoning completed successfully",
			);

			return result;
		} catch (error) {
			logger.error({ error, query }, "Sequential reasoning failed");

			// Intentar generar respuesta con lo que tenemos
			const partialAnswer = await this.generatePartialAnswer(query);

			return this.buildResult(partialAnswer, false, error as Error);
		}
	}

	/**
	 * Paso 1: Retrieve inicial - búsqueda amplia
	 */
	private async executeRetrieveStep(query: string, thought: string): Promise<void> {
		this.currentStep++;

		logger.debug({ step: this.currentStep }, "Executing RETRIEVE step");

		// Búsqueda amplia para entender el problema
		const sources = await this.options.retrieveFn(query, 15);

		const step: ReasoningStep = {
			stepNumber: this.currentStep,
			totalSteps: 4,
			action: "retrieve",
			thought,
			query,
			sources,
			partialConclusion: `Encontrados ${sources.length} documentos potencialmente relevantes`,
			confidence: sources.length > 0 ? 0.8 : 0.3,
			timestamp: new Date(),
		};

		this.steps.push(step);
	}

	/**
	 * Paso 2: Analyze - identificar gaps y necesidades
	 */
	private async executeAnalyzeStep(): Promise<void> {
		this.currentStep++;

		logger.debug({ step: this.currentStep }, "Executing ANALYZE step");

		const previousSources = this.getAllSourcesSoFar();

		// Analizar qué información tenemos
		const content = previousSources.map((s) => s.content).join("\n\n");
		const analysisPrompt = this.buildAnalysisPrompt(content);

		const analysis = await this.options.generateFn(analysisPrompt);

		// Detectar si hay gaps significativos (heurística simple)
		const hasGaps =
			analysis.toLowerCase().includes("falta") ||
			analysis.toLowerCase().includes("no se menciona") ||
			analysis.toLowerCase().includes("incompleto");

		const step: ReasoningStep = {
			stepNumber: this.currentStep,
			totalSteps: this.steps[0].totalSteps,
			action: "analyze",
			thought: "Analizar la información disponible e identificar gaps",
			query: "¿Qué información tenemos y qué nos falta?",
			sources: [], // No agrega nuevas fuentes
			partialConclusion: analysis,
			confidence: hasGaps ? 0.6 : 0.85,
			timestamp: new Date(),
			needsMoreSteps: hasGaps && this.options.allowExpansion,
			reasonForMoreSteps: hasGaps ? "Se detectaron gaps de información" : undefined,
		};

		this.steps.push(step);
	}

	/**
	 * Paso de expansión: retrieve adicional cuando hay gaps
	 */
	private async executeExpansionStep(): Promise<void> {
		this.currentStep++;

		logger.debug({ step: this.currentStep }, "Executing EXPANSION step");

		// Generar queries de expansión basadas en gaps detectados
		const expansionQueries = this.generateExpansionQueries();

		let additionalSources: RetrievedChunk[] = [];
		for (const expansionQuery of expansionQueries) {
			const sources = await this.options.retrieveFn(expansionQuery, 8);
			additionalSources.push(...sources);
		}

		// Deduplicar
		const seen = new Set(this.getAllSourcesSoFar().map((s) => s.id));
		additionalSources = additionalSources.filter((s) => !seen.has(s.id));

		const step: ReasoningStep = {
			stepNumber: this.currentStep,
			totalSteps: this.steps[0].totalSteps + 1, // Ajustamos total
			action: "retrieve",
			thought: "Búsqueda adicional para cubrir gaps de información",
			query: expansionQueries.join(" | "),
			sources: additionalSources,
			partialConclusion: `Encontrados ${additionalSources.length} documentos adicionales`,
			confidence: additionalSources.length > 0 ? 0.75 : 0.4,
			timestamp: new Date(),
		};

		this.steps.push(step);

		// Actualizar pasos anteriores con nuevo total
		this.steps.forEach((s) => {
			if (s.stepNumber < this.currentStep) {
				s.totalSteps = this.steps[0].totalSteps + 1;
			}
		});
	}

	/**
	 * Paso 3: Synthesize - conectar las piezas
	 */
	private async executeSynthesizeStep(): Promise<void> {
		this.currentStep++;

		logger.debug({ step: this.currentStep }, "Executing SYNTHESIZE step");

		const allSources = this.getAllSourcesSoFar();
		const content = allSources.map((s) => `=== ${s.source} ===\n${s.content}`).join("\n\n");

		const synthesisPrompt = this.buildSynthesisPrompt(content);
		const synthesis = await this.options.generateFn(synthesisPrompt);

		const step: ReasoningStep = {
			stepNumber: this.currentStep,
			totalSteps: this.steps[0].totalSteps,
			action: "synthesize",
			thought: "Conectar la información de múltiples fuentes",
			query: "¿Cómo se relacionan estas piezas de información?",
			sources: [],
			partialConclusion: synthesis,
			confidence: 0.8,
			timestamp: new Date(),
		};

		this.steps.push(step);
	}

	/**
	 * Paso 4: Verify - validar coherencia
	 */
	private async executeVerifyStep(): Promise<void> {
		this.currentStep++;

		logger.debug({ step: this.currentStep }, "Executing VERIFY step");

		const synthesisStep = this.steps.find((s) => s.action === "synthesize");
		const synthesis = synthesisStep?.partialConclusion || "";

		const verificationPrompt = this.buildVerificationPrompt(synthesis);
		const verification = await this.options.generateFn(verificationPrompt);

		// Detectar contradicciones
		const hasContradictions =
			verification.toLowerCase().includes("contradicción") ||
			verification.toLowerCase().includes("inconsistente") ||
			verification.toLowerCase().includes("no coincide");

		const step: ReasoningStep = {
			stepNumber: this.currentStep,
			totalSteps: this.steps[0].totalSteps,
			action: "verify",
			thought: "Verificar coherencia interna de la síntesis",
			query: "¿La síntesis es consistente con las fuentes?",
			sources: [],
			partialConclusion: verification,
			confidence: hasContradictions ? 0.5 : 0.9,
			timestamp: new Date(),
		};

		this.steps.push(step);

		// Si hay contradicciones y permitimos revisiones, hacer revisión
		if (hasContradictions && this.options.allowRevisions) {
			await this.executeRevisionStep();
		}
	}

	/**
	 * Paso de revisión: corregir contradicciones
	 */
	private async executeRevisionStep(): Promise<void> {
		this.currentStep++;

		logger.debug({ step: this.currentStep }, "Executing REVISION step");

		const synthesisStep = this.steps.find((s) => s.action === "synthesize")!;
		const verifyStep = this.steps.find((s) => s.action === "verify")!;

		const revisionPrompt = this.buildRevisionPrompt(
			synthesisStep.partialConclusion,
			verifyStep.partialConclusion,
		);

		const revision = await this.options.generateFn(revisionPrompt);

		const step: ReasoningStep = {
			stepNumber: this.currentStep,
			totalSteps: this.steps[0].totalSteps + 1,
			action: "revise",
			thought: "Corregir contradicciones detectadas",
			query: "¿Cómo corregir las inconsistencias?",
			sources: [],
			partialConclusion: revision,
			confidence: 0.75,
			timestamp: new Date(),
			isRevision: true,
			revisesStep: synthesisStep.stepNumber,
		};

		this.steps.push(step);

		// Actualizar totales
		this.steps.forEach((s) => {
			s.totalSteps = this.steps[0].totalSteps + 1;
		});
	}

	/**
	 * Genera la respuesta final basada en todo el razonamiento
	 */
	private async generateFinalAnswer(originalQuery: string): Promise<string> {
		const allSources = this.getAllSourcesSoFar();
		const reasoningSummary = this.steps.map((s) => `Paso ${s.stepNumber}: ${s.thought}`).join("\n");

		const finalPrompt = `Basándote en el siguiente proceso de razonamiento y fuentes, responde la pregunta del usuario.

PROCESO DE RAZONAMIENTO:
${reasoningSummary}

FUENTES:
${allSources.map((s) => `[${s.source}]: ${s.content.substring(0, 500)}...`).join("\n\n")}

PREGUNTA ORIGINAL: ${originalQuery}

Instrucciones:
1. Responde de manera clara y estructurada
2. Cita las fuentes específicas que sustentan cada punto
3. Si hay incertidumbre, indícalo explícitamente
4. No inventes información no presente en las fuentes

RESPUESTA:`;

		return this.options.generateFn(finalPrompt);
	}

	/**
	 * Genera respuesta parcial si el razonamiento falla
	 */
	private async generatePartialAnswer(originalQuery: string): Promise<string> {
		const availableSources = this.getAllSourcesSoFar();

		if (availableSources.length === 0) {
			return "No se pudo encontrar información suficiente para responder esta pregunta compleja. Por favor, intenta reformularla o verifica que los documentos relevantes estén indexados.";
		}

		const partialPrompt = `Con la información disponible (proceso de razonamiento incompleto), proporciona la mejor respuesta posible.

FUENTES DISPONIBLES:
${availableSources.map((s) => `[${s.source}]: ${s.content.substring(0, 300)}...`).join("\n\n")}

PREGUNTA: ${originalQuery}

Nota: Indica claramente que esta es una respuesta parcial debido a limitaciones en el análisis.

RESPUESTA PARCIAL:`;

		return this.options.generateFn(partialPrompt);
	}

	// ============ Helpers ============

	private getAllSourcesSoFar(): RetrievedChunk[] {
		const sourceMap = new Map<string, RetrievedChunk>();

		for (const step of this.steps) {
			for (const source of step.sources) {
				sourceMap.set(source.id, source);
			}
		}

		return Array.from(sourceMap.values());
	}

	private detectInformationGaps(): boolean {
		const analyzeStep = this.steps.find((s) => s.action === "analyze");
		return analyzeStep?.needsMoreSteps ?? false;
	}

	private generateExpansionQueries(): string[] {
		// Heurística simple: extraer conceptos clave del análisis
		const analyzeStep = this.steps.find((s) => s.action === "analyze");
		if (!analyzeStep) return [];

		// Buscar términos que indican gaps
		const content = analyzeStep.partialConclusion.toLowerCase();
		const expansionTerms: string[] = [];

		if (content.includes("tecnología")) expansionTerms.push("tecnología digital IA");
		if (content.includes("cliente")) expansionTerms.push("relación cliente vinculación");
		if (content.includes("vender")) expansionTerms.push("técnicas ventas modernas");
		if (content.includes("físico")) expansionTerms.push("contacto presencial digital");

		return expansionTerms.length > 0 ? expansionTerms : ["más información"];
	}

	private buildAnalysisPrompt(content: string): string {
		return `Analiza la siguiente información y evalúa su completitud:

INFORMACIÓN DISPONIBLE:
${content.substring(0, 3000)}

Responde:
1. ¿Qué temas principales cubre esta información?
2. ¿Qué aspectos importantes faltan o están incompletos?
3. ¿Qué información adicional sería útil para una respuesta completa?

Sé conciso y específico.`;
	}

	private buildSynthesisPrompt(content: string): string {
		return `Sintetiza la siguiente información de múltiples fuentes:

${content.substring(0, 4000)}

Identifica:
1. Temas comunes entre fuentes
2. Perspectivas complementarias
3. Conexiones implícitas
4. Conclusiones que se pueden derivar

Proporciona una síntesis coherente que conecte estas piezas.`;
	}

	private buildVerificationPrompt(synthesis: string): string {
		return `Verifica la coherencia de la siguiente síntesis:

SÍNTESIS:
${synthesis}

Evalúa:
1. ¿Hay contradicciones internas?
2. ¿Las conclusiones están bien sustentadas?
3. ¿Hay supuestos no verificados?
4. ¿Qué tan confiable es esta síntesis?

Responde con "COHERENTE" si todo está bien, o describe las inconsistencias encontradas.`;
	}

	private buildRevisionPrompt(synthesis: string, verification: string): string {
		return `Revisa la síntesis basándote en los problemas detectados:

SÍNTESIS ORIGINAL:
${synthesis}

PROBLEMAS DETECTADOS:
${verification}

Proporciona una versión corregida que:
1. Resuelva las contradicciones
2. Elimine conclusiones no sustentadas
3. Mantenga solo lo verificable

SÍNTESIS CORREGIDA:`;
	}

	private buildResult(
		finalAnswer: string,
		success: boolean,
		error?: Error,
	): SequentialReasoningResult {
		const duration = Date.now() - this.startTime;
		const allSources = this.getAllSourcesSoFar();

		return {
			success: success && !error,
			steps: this.steps,
			finalAnswer,
			totalConfidence: this.calculateTotalConfidence(),
			reasoningPath: this.steps.map((s) => `${s.action}: ${s.thought}`),
			finalSources: allSources,
			durationMs: duration,
			metadata: {
				totalStepsExecuted: this.steps.length,
				revisionsCount: this.steps.filter((s) => s.isRevision).length,
				expandedSteps: this.steps.some((s) => s.action === "retrieve" && s.stepNumber > 2),
				actionsUsed: [...new Set(this.steps.map((s) => s.action))],
			},
		};
	}

	private calculateTotalConfidence(): number {
		if (this.steps.length === 0) return 0;

		// Promedio ponderado, dando más peso a pasos finales
		let totalWeight = 0;
		let weightedSum = 0;

		for (let i = 0; i < this.steps.length; i++) {
			const weight = i + 1; // Pasos posteriores tienen más peso
			totalWeight += weight;
			weightedSum += this.steps[i].confidence * weight;
		}

		return weightedSum / totalWeight;
	}
}

// ============ Singleton y Factory ============

const globalReasoner: SequentialReasoner | null = null;

/**
 * Obtiene una instancia del SequentialReasoner
 * Nota: Cada query debería crear su propia instancia con sus opciones
 */
export function createSequentialReasoner(options: ReasoningOptions): SequentialReasoner {
	return new SequentialReasoner(options);
}

/**
 * Determina si una query requiere razonamiento secuencial
 *
 * Heurísticas para detectar complejidad:
 * - Preguntas "por qué" / causales
 * - Comparaciones entre conceptos
 * - Preguntas que implican múltiples fuentes
 * - Términos de análisis profundo
 */
export function requiresSequentialThinking(query: string): boolean {
	const complexityIndicators = [
		// Preguntas causales
		/(por\s+qu[eé]|why|porque|raz[oó]n|causa|causar)/i,

		// Comparaciones
		/(compar|versus|vs|diferencia|similitud|contraste)/i,

		// Análisis profundo
		/\b(análisis|analis|analizar|implicación|implicacion|impacto|efecto)\b/i,

		// Síntesis requerida
		/\b(relaci[oó]n|conexi[oó]n|vincula|integra|sintetiza)\b/i,

		// Múltiples conceptos (heurística: más de 3 sustantivos complejos)
		/(?:\b\w{5,}\b.*){4,}/,

		// Preguntas complejas (largas)
		/^.{100,}\?$/,

		// Perspectivas múltiples
		/\b(visi[oó]n|perspectiva|enfoque|punto\s+de\s+vista)\b/i,
	];

	return complexityIndicators.some((pattern) => pattern.test(query));
}

/**
 * Formatea el resultado del razonamiento para visualización
 * según la configuración de visibilidad
 */
export function formatReasoningForDisplay(
	result: SequentialReasoningResult,
	visibility: ReasoningVisibility,
): { answer: string; reasoning?: string } {
	switch (visibility) {
		case "visible":
			return {
				answer: result.finalAnswer,
				reasoning: formatReasoningSteps(result.steps),
			};

		case "on_demand":
			// Retornar solo answer, reasoning disponible por separado
			return {
				answer: result.finalAnswer,
				reasoning: formatReasoningSteps(result.steps),
			};

		default:
			return {
				answer: result.finalAnswer,
			};
	}
}

function formatReasoningSteps(steps: ReasoningStep[]): string {
	return steps
		.map((s) => {
			const sourcesLine = s.sources.length > 0 ? `📚 Fuentes: ${s.sources.length}\n` : "";
			const conclusionLine = s.partialConclusion
				? `📝 Conclusión: ${s.partialConclusion.substring(0, 200)}...\n`
				: "";
			return `Paso ${s.stepNumber}/${s.totalSteps} [${s.action.toUpperCase()}]\n💭 ${s.thought}\n🔍 Query: ${s.query}\n📊 Confianza: ${(s.confidence * 100).toFixed(0)}%\n${sourcesLine}${conclusionLine}`;
		})
		.join("\n---\n");
}
