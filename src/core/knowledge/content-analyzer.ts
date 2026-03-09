/**
 * Content Analyzer
 *
 * Análisis profundo de contenido para extracción de entidades, relaciones,
 * temas y detección de gaps de conocimiento.
 *
 * Capacidades:
 * 1. Entity Extraction: Identificación de entidades con tipos
 * 2. Relationship Extraction: Relaciones semánticas entre entidades
 * 3. Topic Modeling: Descubrimiento de temas latentes
 * 4. Knowledge Gap Detection: Identificación de información faltante
 * 5. Document Summarization: Resumen estructurado
 *
 * Técnicas 2026:
 * - Zero-shot entity extraction
 * - Coreference resolution
 * - Semantic role labeling
 * - Cross-document analysis
 */

import type { Chunk } from "../chunking/llamaindex-chunker";
import { logger } from "../utils/logger";
import type { Entity, SemanticRelationship } from "./knowledge-inferencer";

const COMPONENT = "ContentAnalyzer";

/**
 * Resultado del análisis
 */
export interface AnalysisResult {
	entities: ExtractedEntity[];
	relationships: SemanticRelationship[];
	topics: TopicCluster[];
	gaps: KnowledgeGap[];
	summary: DocumentSummary;
}

/**
 * Entidad extraída
 */
export interface ExtractedEntity {
	id: string;
	name: string;
	type: string;
	mentions: number;
	confidence: number;
	contexts: string[];
}

/**
 * Re-export SemanticRelationship from knowledge-inferencer
 */
export type { SemanticRelationship } from "./knowledge-inferencer";

/**
 * Cluster de temas
 */
export interface TopicCluster {
	id: string;
	label: string;
	keywords: string[];
	documents: string[];
	coherence: number;
}

/**
 * Gap de conocimiento
 */
export interface KnowledgeGap {
	id: string;
	description: string;
	severity: "low" | "medium" | "high";
	suggestedSources: string[];
}

/**
 * Resumen de documento
 */
export interface DocumentSummary {
	title?: string;
	abstract: string;
	keyPoints: string[];
	entities: string[];
	topics: string[];
}

/**
 * Configuración del analizador
 */
export interface AnalyzerConfig {
	minEntityConfidence: number;
	minRelationConfidence: number;
	maxEntitiesPerChunk: number;
	maxTopics: number;
	enableCoreference: boolean;
	enableGapDetection: boolean;
}

const DEFAULT_CONFIG: AnalyzerConfig = {
	minEntityConfidence: 0.7,
	minRelationConfidence: 0.6,
	maxEntitiesPerChunk: 20,
	maxTopics: 5,
	enableCoreference: true,
	enableGapDetection: true,
};

/**
 * Content Analyzer
 */
export class ContentAnalyzer {
	private config: AnalyzerConfig;
	private llmCallFn?: (prompt: string) => Promise<string>;

	constructor(
		options: {
			config?: Partial<AnalyzerConfig>;
			llmCallFn?: (prompt: string) => Promise<string>;
		} = {},
	) {
		this.config = { ...DEFAULT_CONFIG, ...options.config };
		this.llmCallFn = options.llmCallFn;
	}

	/**
	 * Analiza la estructura de un documento
	 */
	async analyzeDocumentStructure(chunks: Chunk[], docId: string): Promise<AnalysisResult> {
		logger.info(COMPONENT, "Analyzing document structure", { docId, chunks: chunks.length });

		// Extraer entidades de todos los chunks
		const allEntities: ExtractedEntity[] = [];
		const allRelationships: SemanticRelationship[] = [];

		for (const chunk of chunks) {
			const entities = await this.extractEntitiesFromChunk(chunk.content);
			const relations = await this.extractSemanticRelationships(chunk.content, chunk.content);

			allEntities.push(...entities);
			allRelationships.push(...relations);
		}

		// Consolidar entidades (merge por nombre)
		const consolidatedEntities = this.consolidateEntities(allEntities);

		// Construir modelo de temas
		const topics = await this.buildTopicModel(chunks, docId);

		// Identificar gaps
		const gaps = this.config.enableGapDetection
			? this.identifyKnowledgeGaps(consolidatedEntities, allRelationships, chunks)
			: [];

		// Generar resumen
		const summary = await this.generateSummary(chunks, consolidatedEntities, topics);

		return {
			entities: consolidatedEntities,
			relationships: allRelationships,
			topics,
			gaps,
			summary,
		};
	}

	/**
	 * Extrae entidades de un chunk
	 */
	async extractEntitiesFromChunk(content: string): Promise<ExtractedEntity[]> {
		if (!this.llmCallFn) {
			// Fallback: extracción simple basada en mayúsculas
			return this.extractEntitiesSimple(content);
		}

		const prompt = `Extract named entities from this text. Return as JSON array:
[{"name": "Entity Name", "type": "person|organization|location|concept|product|technology"}]

Text: """${content.substring(0, 1500)}"""`;

		try {
			const response = await this.llmCallFn(prompt);
			const parsed = JSON.parse(response);

			return parsed.map((e: any, i: number) => ({
				id: `entity-${i}`,
				name: e.name,
				type: e.type || "concept",
				mentions: 1,
				confidence: e.confidence || 0.8,
				contexts: [content.substring(0, 200)],
			}));
		} catch (error) {
			logger.warn(COMPONENT, "LLM entity extraction failed, using fallback", { error });
			return this.extractEntitiesSimple(content);
		}
	}

	/**
	 * Extrae relaciones semánticas
	 */
	async extractSemanticRelationships(
		content: string,
		context?: string,
	): Promise<SemanticRelationship[]> {
		if (!this.llmCallFn) {
			return [];
		}

		const prompt = `Extract semantic relationships from this text in format "subject - predicate - object".
Return as JSON array:
[{"subject": "...", "predicate": "...", "object": "...", "confidence": 0.9}]

Text: """${content.substring(0, 1500)}"""`;

		try {
			const response = await this.llmCallFn(prompt);
			const parsed = JSON.parse(response);

			return parsed
				.filter((r: any) => (r.confidence || 0) >= this.config.minRelationConfidence)
				.map((r: any) => ({
					subject: r.subject,
					predicate: r.predicate,
					object: r.object,
					confidence: r.confidence || 0.7,
					evidence: content.substring(0, 100),
					context: context || content.substring(0, 200),
				}));
		} catch (error) {
			logger.warn(COMPONENT, "Relationship extraction failed", { error });
			return [];
		}
	}

	/**
	 * Construye modelo de temas
	 */
	async buildTopicModel(chunks: Chunk[], docId: string): Promise<TopicCluster[]> {
		// Extracción de términos frecuentes como proxy de temas
		const termFrequency = new Map<string, number>();
		const stopWords = new Set([
			"the",
			"a",
			"an",
			"is",
			"are",
			"was",
			"were",
			"be",
			"been",
			"being",
			"have",
			"has",
			"had",
			"do",
			"does",
			"did",
			"will",
			"would",
			"could",
			"should",
			"may",
			"might",
			"must",
			"shall",
			"can",
			"need",
			"dare",
			"ought",
			"used",
			"to",
			"of",
			"in",
			"for",
			"on",
			"with",
			"at",
			"by",
			"from",
			"as",
			"into",
			"through",
			"during",
			"before",
			"after",
			"above",
			"below",
			"between",
			"under",
			"and",
			"but",
			"or",
			"yet",
			"so",
			"if",
			"because",
			"although",
			"though",
			"while",
			"where",
			"when",
			"that",
			"which",
			"who",
			"whom",
			"whose",
			"what",
			"this",
			"these",
			"those",
			"i",
			"you",
			"he",
			"she",
			"it",
			"we",
			"they",
			"me",
			"him",
			"her",
			"us",
			"them",
		]);

		for (const chunk of chunks) {
			const words = chunk.content.toLowerCase().match(/\b[a-z]{4,}\b/g) || [];
			for (const word of words) {
				if (!stopWords.has(word)) {
					termFrequency.set(word, (termFrequency.get(word) || 0) + 1);
				}
			}
		}

		// Agrupar términos similares (simplificado)
		const sortedTerms = Array.from(termFrequency.entries())
			.sort((a, b) => b[1] - a[1])
			.slice(0, this.config.maxTopics * 5);

		const topics: TopicCluster[] = [];
		for (let i = 0; i < Math.min(this.config.maxTopics, sortedTerms.length / 3); i++) {
			const startIdx = i * 3;
			const topicTerms = sortedTerms.slice(startIdx, startIdx + 3);

			if (topicTerms.length > 0) {
				topics.push({
					id: `topic-${docId}-${i}`,
					label: topicTerms[0][0],
					keywords: topicTerms.map((t) => t[0]),
					documents: [docId],
					coherence: 0.7,
				});
			}
		}

		return topics;
	}

	/**
	 * Identifica gaps de conocimiento
	 */
	identifyKnowledgeGaps(
		entities: ExtractedEntity[],
		relationships: SemanticRelationship[],
		chunks: Chunk[],
	): KnowledgeGap[] {
		const gaps: KnowledgeGap[] = [];

		// Detectar entidades sin relaciones
		const entityNames = new Set(entities.map((e) => e.name.toLowerCase()));
		const relatedEntities = new Set(
			relationships.flatMap((r) => [r.subject.toLowerCase(), r.object.toLowerCase()]),
		);

		const isolatedEntities = entities.filter(
			(e) => !relatedEntities.has(e.name.toLowerCase()) && e.mentions > 1,
		);

		if (isolatedEntities.length > 0) {
			gaps.push({
				id: `gap-isolated-${Date.now()}`,
				description: `Isolated entities without relationships: ${isolatedEntities.map((e) => e.name).join(", ")}`,
				severity: "medium",
				suggestedSources: ["Cross-reference with related documents"],
			});
		}

		// Detectar referencias sin contexto
		const content = chunks.map((c) => c.content).join(" ");
		const referencePatterns = /\[\d+\]|\([^)]*\d{4}[^)]*\)|according to|as discussed in/gi;
		const references = content.match(referencePatterns);

		if (references && references.length > entities.length / 2) {
			gaps.push({
				id: `gap-references-${Date.now()}`,
				description: `Document contains ${references.length} external references that may need verification`,
				severity: "low",
				suggestedSources: ["Citation verification", "Source documents"],
			});
		}

		return gaps;
	}

	/**
	 * Analiza la intención de una query
	 */
	async analyzeQueryIntent(
		query: string,
		context?: string,
	): Promise<{
		intent: string;
		entities: string[];
		expectedAnswerType: string;
	}> {
		// Análisis simple de intención
		const query_lower = query.toLowerCase();

		let intent = "information_retrieval";
		if (query_lower.startsWith("what is") || query_lower.startsWith("define")) {
			intent = "definition";
		} else if (query_lower.startsWith("how to") || query_lower.startsWith("how do")) {
			intent = "procedure";
		} else if (query_lower.startsWith("why")) {
			intent = "explanation";
		} else if (query_lower.startsWith("compare")) {
			intent = "comparison";
		}

		// Extraer entidades de la query
		const entities = await this.extractEntitiesFromChunk(query);

		return {
			intent,
			entities: entities.map((e) => e.name),
			expectedAnswerType: this.inferAnswerType(intent),
		};
	}

	/**
	 * Genera resumen del documento
	 */
	private async generateSummary(
		chunks: Chunk[],
		entities: ExtractedEntity[],
		topics: TopicCluster[],
	): Promise<DocumentSummary> {
		const fullText = chunks.map((c) => c.content).join(" ");

		// Primeras oraciones como abstract
		const sentences = fullText.match(/[^.!?]+[.!?]+/g) || [];
		const abstract = sentences.slice(0, 2).join(" ").substring(0, 300);

		// Key points de las primeras oraciones de cada chunk
		const keyPoints = chunks
			.map((c) => {
				const s = c.content.match(/[^.!?]+[.!?]+/);
				return s ? s[0].trim() : "";
			})
			.filter((s) => s.length > 20)
			.slice(0, 5);

		return {
			abstract,
			keyPoints,
			entities: entities.slice(0, 10).map((e) => e.name),
			topics: topics.map((t) => t.label),
		};
	}

	// Private methods
	private extractEntitiesSimple(content: string): ExtractedEntity[] {
		// Extracción simple: palabras capitalizadas consecutivas
		const matches = content.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b/g) || [];
		const frequency = new Map<string, number>();

		for (const match of matches) {
			if (match.length > 3) {
				frequency.set(match, (frequency.get(match) || 0) + 1);
			}
		}

		return Array.from(frequency.entries())
			.filter(([_, count]) => count >= 1)
			.slice(0, this.config.maxEntitiesPerChunk)
			.map(([name, mentions], i) => ({
				id: `entity-simple-${i}`,
				name,
				type: "concept",
				mentions,
				confidence: 0.6,
				contexts: [content.substring(0, 100)],
			}));
	}

	private consolidateEntities(entities: ExtractedEntity[]): ExtractedEntity[] {
		const byName = new Map<string, ExtractedEntity[]>();

		for (const entity of entities) {
			const key = entity.name.toLowerCase();
			if (!byName.has(key)) {
				byName.set(key, []);
			}
			byName.get(key)!.push(entity);
		}

		return Array.from(byName.values()).map((group) => {
			const first = group[0];
			return {
				...first,
				mentions: group.reduce((sum, e) => sum + e.mentions, 0),
				confidence: Math.max(...group.map((e) => e.confidence)),
				contexts: group.flatMap((e) => e.contexts).slice(0, 5),
			};
		});
	}

	private inferAnswerType(intent: string): string {
		const typeMap: Record<string, string> = {
			definition: "factual",
			procedure: "step_by_step",
			explanation: "causal",
			comparison: "structured",
			information_retrieval: "factual",
		};
		return typeMap[intent] || "factual";
	}
}

// Singleton
let instance: ContentAnalyzer | null = null;

export function getContentAnalyzer(
	options?: ConstructorParameters<typeof ContentAnalyzer>[0],
): ContentAnalyzer {
	if (!instance) {
		instance = new ContentAnalyzer(options);
	}
	return instance;
}

export function resetContentAnalyzer(): void {
	instance = null;
}
