import { describe, it, expect, beforeEach } from "bun:test";
import {
	KnowledgeIntegrationService,
	getKnowledgeIntegrationService,
	resetKnowledgeIntegrationService,
} from "@/core/knowledge/knowledge-integration";
import {
	getKnowledgeGraphInferencer,
	resetKnowledgeGraphInferencer,
} from "@/core/knowledge/knowledge-inferencer";
import {
	getContentAnalyzer,
	resetContentAnalyzer,
} from "@/core/knowledge/content-analyzer";
import {
	getKnowledgeGenerator,
	resetKnowledgeGenerator,
} from "@/core/knowledge/knowledge-generator";
import {
	getReasoningEngine,
	resetReasoningEngine,
} from "@/core/knowledge/reasoning-engine";
import {
	getDocumentRelationshipSystem,
	resetDocumentRelationshipSystem,
} from "@/core/knowledge/document-relationships";
import { resetKnowledgeCache } from "@/core/knowledge/knowledge-cache";

describe("Knowledge System Integration", () => {
	beforeEach(() => {
		resetKnowledgeIntegrationService();
		resetKnowledgeGraphInferencer();
		resetContentAnalyzer();
		resetKnowledgeGenerator();
		resetReasoningEngine();
		resetDocumentRelationshipSystem();
		resetKnowledgeCache();
	});

	describe("KnowledgeIntegrationService", () => {
		it("should create service with default options", () => {
			const service = getKnowledgeIntegrationService();
			expect(service).toBeDefined();
		});

		it("should process knowledge query", async () => {
			const mockLlm = async (prompt: string) => {
				if (prompt.includes("intent")) {
					return JSON.stringify({ intent: "definition", entities: ["AI"], confidence: 0.9 });
				}
				return "Response";
			};

			const service = getKnowledgeIntegrationService({ llmCallFn: mockLlm });
			
			const result = await service.query({
				query: "What is artificial intelligence?",
				options: { enableInference: false, enableSynthesis: false, enableReasoning: false },
			});

			expect(result).toBeDefined();
			expect(result.answer).toBeDefined();
			expect(result.confidence).toBeGreaterThanOrEqual(0);
			expect(Array.isArray(result.sources)).toBe(true);
		});

		it("should generate knowledge context", async () => {
			const service = getKnowledgeIntegrationService();
			
			const chunks = [
				{ id: "chunk-1", content: "AI is a field of computer science.", score: 0.9, metadata: { docId: "doc-1" } },
				{ id: "chunk-2", content: "Machine learning is a subset of AI.", score: 0.85, metadata: { docId: "doc-1" } },
			];

			const context = await service.generateKnowledgeContext("What is AI?", chunks);

			expect(context).toBeDefined();
			expect(context.directKnowledge).toBeDefined();
			expect(context.confidence).toBeGreaterThan(0);
		});
	});

	describe("KnowledgeGraphInferencer", () => {
		it("should load knowledge base", () => {
			const inferencer = getKnowledgeGraphInferencer();
			
			const entities = [
				{ id: "e1", name: "AI", type: "concept" as const, attributes: {}, sources: [], confidence: 0.9, aliases: [] },
				{ id: "e2", name: "Machine Learning", type: "concept" as const, attributes: {}, sources: [], confidence: 0.9, aliases: [] },
			];
			
			const relations = [
				{ id: "r1", sourceId: "e2", targetId: "e1", type: "is_a" as const, description: "ML is a subset of AI", confidence: 0.95, evidence: [], metadata: {} },
			];

			inferencer.loadKnowledgeBase(entities, relations);
			
			// Should not throw
			expect(true).toBe(true);
		});

		it("should infer connections between entities", async () => {
			const inferencer = getKnowledgeGraphInferencer();
			
			const entities = [
				{ id: "e1", name: "AI", type: "concept" as const, attributes: {}, sources: [], confidence: 0.9, aliases: [] },
				{ id: "e2", name: "Machine Learning", type: "concept" as const, attributes: {}, sources: [], confidence: 0.9, aliases: [] },
				{ id: "e3", name: "Deep Learning", type: "concept" as const, attributes: {}, sources: [], confidence: 0.9, aliases: [] },
			];
			
			const relations = [
				{ id: "r1", sourceId: "e2", targetId: "e1", type: "is_a" as const, description: "ML is AI", confidence: 0.95, evidence: [], metadata: {} },
				{ id: "r2", sourceId: "e3", targetId: "e2", type: "is_a" as const, description: "DL is ML", confidence: 0.9, evidence: [], metadata: {} },
			];

			inferencer.loadKnowledgeBase(entities, relations);
			
			const connections = await inferencer.inferConnections("Deep Learning", { maxDepth: 2 });
			
			expect(Array.isArray(connections)).toBe(true);
		});

		it("should find reasoning paths", async () => {
			const inferencer = getKnowledgeGraphInferencer();
			
			const entities = [
				{ id: "e1", name: "AI", type: "concept" as const, attributes: {}, sources: [], confidence: 0.9, aliases: [] },
				{ id: "e2", name: "Machine Learning", type: "concept" as const, attributes: {}, sources: [], confidence: 0.9, aliases: [] },
			];
			
			const relations = [
				{ id: "r1", sourceId: "e2", targetId: "e1", type: "is_a" as const, description: "ML is AI", confidence: 0.95, evidence: [], metadata: {} },
			];

			inferencer.loadKnowledgeBase(entities, relations);
			
			const paths = await inferencer.findReasoningPaths("Machine Learning", "AI", 3);
			
			expect(Array.isArray(paths)).toBe(true);
		});
	});

	describe("ContentAnalyzer", () => {
		it("should analyze document structure", async () => {
			const analyzer = getContentAnalyzer();
			
			const chunks = [
				{ id: "c1", content: "Artificial Intelligence is transforming technology.", metadata: {} },
				{ id: "c2", content: "Machine Learning enables AI systems to learn from data.", metadata: {} },
			];

			const result = await analyzer.analyzeDocumentStructure(chunks, "doc-1");

			expect(result).toBeDefined();
			expect(Array.isArray(result.entities)).toBe(true);
			expect(Array.isArray(result.relationships)).toBe(true);
			expect(Array.isArray(result.topics)).toBe(true);
			expect(result.summary).toBeDefined();
		});

		it("should extract entities from chunk", async () => {
			const analyzer = getContentAnalyzer();
			
			const entities = await analyzer.extractEntitiesFromChunk(
				"Google and Microsoft are technology companies."
			);

			expect(Array.isArray(entities)).toBe(true);
			expect(entities.length).toBeGreaterThan(0);
		});

		it("should analyze query intent", async () => {
			const analyzer = getContentAnalyzer();
			
			const result = await analyzer.analyzeQueryIntent("What is machine learning?");

			expect(result).toBeDefined();
			expect(result.intent).toBe("definition");
			expect(Array.isArray(result.entities)).toBe(true);
		});
	});

	describe("KnowledgeGenerator", () => {
		it("should synthesize knowledge", async () => {
			const mockLlm = async () => {
				return JSON.stringify({
					explanation: "AI systems learn patterns from data",
					confidence: 0.85,
					alternatives: [],
				});
			};

			const generator = getKnowledgeGenerator({ llmCallFn: mockLlm });
			
			const chunks = [
				{ id: "c1", content: "AI learns from data.", score: 0.9, metadata: { docId: "doc-1" } },
			];

			const knowledge = await generator.synthesizeNewKnowledge("How does AI work?", chunks);

			expect(Array.isArray(knowledge)).toBe(true);
		});

		it("should detect analogies", async () => {
			const mockLlm = async () => {
				return JSON.stringify([{
					sourceConcept: "Neural Network",
					targetConcept: "Brain",
					mapping: { "neurons": "nodes" },
					strength: 0.8,
					explanation: "Both process information through interconnected units",
				}]);
			};

			const generator = getKnowledgeGenerator({ llmCallFn: mockLlm });
			
			const analogies = await generator.detectAnalogies(
				"Neural networks process information through layers",
				"biology"
			);

			expect(Array.isArray(analogies)).toBe(true);
		});

		it("should generate hypotheses", async () => {
			const mockLlm = async () => {
				return JSON.stringify([{
					statement: "Larger models generalize better",
					confidence: 0.75,
					testability: "high",
					predictions: ["Performance improves with scale"],
					validationCriteria: ["Compare different model sizes"],
				}]);
			};

			const generator = getKnowledgeGenerator({ llmCallFn: mockLlm });
			
			const hypotheses = await generator.generateHypotheses("AI scaling", ["Evidence"], 1);

			expect(Array.isArray(hypotheses)).toBe(true);
			expect(hypotheses.length).toBeGreaterThan(0);
		});
	});

	describe("ReasoningEngine", () => {
		it("should load knowledge base", () => {
			const engine = getReasoningEngine();
			
			const entities = [
				{ id: "e1", name: "AI", type: "concept" as const, attributes: {}, sources: [], confidence: 0.9, aliases: [] },
			];
			
			const relations = [
				{ id: "r1", sourceId: "e1", targetId: "e1", type: "related_to" as const, description: "Self", confidence: 1, evidence: [], metadata: {} },
			];

			engine.loadKnowledgeBase(entities, relations);
			
			expect(true).toBe(true);
		});

		it("should perform reasoning", async () => {
			const mockLlm = async (prompt: string) => {
				if (prompt.includes("confidence")) {
					return "Answer: AI is a field. Confidence: 0.9";
				}
				return "Answer: AI is a field of computer science";
			};

			const engine = getReasoningEngine();
			
			const entities = [
				{ id: "e1", name: "AI", type: "concept" as const, attributes: {}, sources: [], confidence: 0.9, aliases: [] },
			];
			
			const relations: typeof entities = [];

			engine.loadKnowledgeBase(entities, relations);
			
			const result = await engine.reason(
				{ question: "What is AI?" },
				mockLlm,
			);

			expect(result).toBeDefined();
			expect(result.answer).toBeDefined();
			expect(result.confidence).toBeGreaterThanOrEqual(0);
		});
	});

	describe("DocumentRelationshipSystem", () => {
		it("should analyze document relationships", async () => {
			const system = getDocumentRelationshipSystem();
			
			const docs = [
				{ id: "doc-1", chunks: [{ id: "c1", content: "AI content", metadata: {} }] },
				{ id: "doc-2", chunks: [{ id: "c2", content: "ML content", metadata: {} }] },
			];

			const similarityFn = () => 0.8;

			const relations = await system.analyzeRelationships(docs, similarityFn);

			expect(Array.isArray(relations)).toBe(true);
		});

		it("should find related documents", () => {
			const system = getDocumentRelationshipSystem();
			
			// Primero necesitamos agregar algunas relaciones
			const docs = [
				{ id: "doc-1", chunks: [{ id: "c1", content: "Content A", metadata: {} }] },
				{ id: "doc-2", chunks: [{ id: "c2", content: "Content B", metadata: {} }] },
			];

			// Analizar para crear relaciones
			system.analyzeRelationships(docs, () => 0.85);
			
			const related = system.findRelatedDocuments("doc-1");

			expect(Array.isArray(related)).toBe(true);
		});

		it("should navigate from document", () => {
			const system = getDocumentRelationshipSystem();
			
			const results = system.navigateFromDocument("doc-1", 2);

			expect(Array.isArray(results)).toBe(true);
		});
	});
});
