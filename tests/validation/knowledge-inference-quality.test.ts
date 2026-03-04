/**
 * Knowledge Inference Quality Validation Tests
 * 
 * ⚠️ IMPORTANT: These tests use the REAL configured LLM and are SLOW.
 * 
 * They validate that the knowledge system correctly:
 * - Makes inferences across documents
 * - Connects related concepts
 * - Answers questions that require combining information
 * 
 * To run: INCLUDE_VALIDATION=true bun test tests/validation/knowledge-inference-quality
 * 
 * Expected test project: "El Arte de Vender" with files:
 * - 01-resumen-libro.md (general concepts)
 * - 02-casos-exito.md (applications)
 * - 03-tecnicas-cierre.md (specific techniques)
 */

import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { skipValidation } from "../utils/test-config";
import { getKnowledgeIntegrationService } from "@/core/knowledge/knowledge-integration";
import { getLLMService } from "@/core/llm/llm.service";
import { createTestProject, uploadTestDocument, waitForIndexing, cleanupTestData } from "../utils/test-helpers";
import { readFileSync } from "fs";
import { join } from "path";

// Skip entire suite unless explicitly enabled
describe.skipIf(skipValidation())("Knowledge Inference Quality Validation", () => {
  
  // Test configuration
  const QUALITY_THRESHOLDS = {
    minConfidence: 0.6,
    minRelevance: 0.5,
    maxResponseTime: 15000, // 15 seconds
  };
  
  // Test project data
  let projectId: string;
  let documents: Array<{ id: string; name: string }> = [];
  
  // Load example documents
  const exampleDocs = [
    {
      name: "01-resumen-libro.md",
      path: join(process.cwd(), "examples/el-arte-de-vender/01-resumen-libro.md"),
    },
    {
      name: "02-casos-exito.md",
      path: join(process.cwd(), "examples/el-arte-de-vender/02-casos-exito.md"),
    },
    {
      name: "03-tecnicas-cierre.md",
      path: join(process.cwd(), "examples/el-arte-de-vender/03-tecnicas-cierre.md"),
    },
  ];
  
  beforeAll(async () => {
    console.log("\n🧪 Setting up validation test environment...\n");
    
    // Create test project
    const project = await createTestProject("Validation - El Arte de Vender");
    projectId = project.id;
    
    // Upload documents
    for (const doc of exampleDocs) {
      try {
        const content = readFileSync(doc.path, "utf-8");
        const uploaded = await uploadTestDocument(projectId, doc.name, content);
        documents.push(uploaded);
        console.log(`📄 Uploaded: ${doc.name}`);
      } catch (error) {
        console.error(`❌ Failed to upload ${doc.name}:`, error);
      }
    }
    
    // Wait for indexing
    console.log("\n⏳ Waiting for document indexing...");
    for (const doc of documents) {
      await waitForIndexing(doc.id, 60000);
      console.log(`✅ Indexed: ${doc.name}`);
    }
    
    console.log("\n✅ Test environment ready\n");
  }, 180000);
  
  afterAll(async () => {
    console.log("\n🧹 Cleaning up validation test environment...");
    await cleanupTestData();
    console.log("✅ Cleanup complete\n");
  }, 30000);
  
  /**
   * Test cases that require inference across documents
   */
  describe("Cross-Document Inference", () => {
    
    /**
     * CRITICAL TEST: This validates the issue where asking about "vender bitcoin"
     * would fail even though the knowledge exists to answer it.
     * 
     * The system should:
     * 1. Recognize "vender" from the sales book
     * 2. Apply the concept to the Bitcoin context
     * 3. Provide a relevant answer about sales techniques for Bitcoin
     */
    it("should answer '¿Cómo se vendería Bitcoin?' using sales principles", async () => {
      const service = getKnowledgeIntegrationService();
      
      const startTime = Date.now();
      const result = await service.query({
        query: "¿Cómo se vendería Bitcoin?",
        context: { projectId },
        options: {
          enableInference: true,
          enableSynthesis: true,
          enableReasoning: true,
          maxDepth: 3,
        },
      });
      const duration = Date.now() - startTime;
      
      // Performance check
      expect(duration).toBeLessThan(QUALITY_THRESHOLDS.maxResponseTime);
      
      // Response quality checks
      expect(result.answer).toBeDefined();
      expect(result.answer.length).toBeGreaterThan(100);
      
      // Should have reasonable confidence
      expect(result.confidence).toBeGreaterThan(QUALITY_THRESHOLDS.minConfidence);
      
      // Should identify relevant sources
      expect(result.sources.length).toBeGreaterThan(0);
      
      // Should have reasoning paths showing inference
      expect(result.reasoningPaths).toBeDefined();
      expect(result.reasoningPaths?.length).toBeGreaterThan(0);
      
      // Validate content quality - should mention sales concepts
      const answerLower = result.answer.toLowerCase();
      const expectedConcepts = [
        "prospect", "cliente", "proceso", "venta",
        "confianza", "valor", "necesidad", "cierre"
      ];
      
      const foundConcepts = expectedConcepts.filter(c => answerLower.includes(c));
      console.log(`   Found concepts: ${foundConcepts.join(", ")}`);
      
      // Should find at least 3 sales concepts
      expect(foundConcepts.length).toBeGreaterThanOrEqual(3);
      
      // Should NOT say "no tengo información"
      expect(answerLower).not.toContain("no tengo información");
      expect(answerLower).not.toContain("no poseo información");
      expect(answerLower).not.toContain("no cuento con información");
      
    }, 30000);
    
    it("should connect 'prospección' with 'cierre' across documents", async () => {
      const service = getKnowledgeIntegrationService();
      
      const result = await service.query({
        query: "¿Cómo se relaciona la prospección con el cierre de ventas?",
        context: { projectId },
        options: {
          enableInference: true,
          enableReasoning: true,
        },
      });
      
      expect(result.confidence).toBeGreaterThan(QUALITY_THRESHOLDS.minConfidence);
      expect(result.answer.length).toBeGreaterThan(150);
      
      // Should mention both concepts
      const answerLower = result.answer.toLowerCase();
      expect(answerLower).toContain("prospección");
      expect(answerLower).toContain("cierre");
      
      // Should explain the relationship
      const relationshipIndicators = [
        "relaci", "conecta", "vincula", "etapa", "proceso",
        "primera", "última", "inicio", "fin", "ciclo"
      ];
      
      const hasRelationship = relationshipIndicators.some(r => 
        answerLower.includes(r)
      );
      
      expect(hasRelationship).toBe(true);
      
    }, 30000);
    
    it("should apply case study learnings to general questions", async () => {
      const service = getKnowledgeIntegrationService();
      
      const result = await service.query({
        query: "¿Qué resultados puede esperar un vendedor al aplicar el método de Carlos Méndez?",
        context: { projectId },
        options: {
          enableInference: true,
          enableSynthesis: true,
        },
      });
      
      expect(result.confidence).toBeGreaterThan(QUALITY_THRESHOLDS.minConfidence);
      
      // Should reference specific results from case studies
      const answerLower = result.answer.toLowerCase();
      const expectedResults = [
        "incremento", "ventas", "promoción", "gerente",
        "resultado", "mejora", "éxito", "transformación"
      ];
      
      const foundResults = expectedResults.filter(r => answerLower.includes(r));
      console.log(`   Found results mentions: ${foundResults.join(", ")}`);
      
      expect(foundResults.length).toBeGreaterThanOrEqual(2);
      
    }, 30000);
    
  });
  
  /**
   * Test cases for chunk quality and relevance
   */
  describe("Chunk Quality and Relevance", () => {
    
    it("should retrieve highly relevant chunks for specific techniques", async () => {
      const service = getKnowledgeIntegrationService();
      
      const result = await service.query({
        query: "Explica la técnica de cierre directo o asumido",
        context: { projectId },
        options: {
          enableInference: false, // Test direct retrieval
        },
      });
      
      // Should have sources
      expect(result.sources.length).toBeGreaterThan(0);
      
      // Sources should have high relevance
      for (const source of result.sources) {
        expect(source.relevance).toBeGreaterThan(QUALITY_THRESHOLDS.minRelevance);
      }
      
      // Should specifically mention the technique
      const answerLower = result.answer.toLowerCase();
      expect(answerLower).toContain("cierre");
      expect(answerLower).toContain("directo");
      
    }, 20000);
    
    it("should combine information from multiple chunks when needed", async () => {
      const service = getKnowledgeIntegrationService();
      
      const result = await service.query({
        query: "¿Cuáles son las 7 etapas del proceso de venta y qué caso de éxito las aplica?",
        context: { projectId },
        options: {
          enableInference: true,
          enableSynthesis: true,
        },
      });
      
      expect(result.sources.length).toBeGreaterThan(1);
      
      // Should mention stages
      const answerLower = result.answer.toLowerCase();
      expect(answerLower).toContain("7");
      expect(answerLower).toContain("etapa");
      
      // Should reference a case study
      expect(answerLower).toContain("caso") || expect(answerLower).toContain("maría") || expect(answerLower).toContain("ejemplo");
      
    }, 30000);
    
  });
  
  /**
   * Test cases for reasoning quality
   */
  describe("Reasoning Quality", () => {
    
    it("should provide reasoning paths with valid confidence scores", async () => {
      const service = getKnowledgeIntegrationService();
      
      const result = await service.query({
        query: "¿Por qué el manejo de objeciones es importante antes del cierre?",
        context: { projectId },
        options: {
          enableInference: true,
          enableReasoning: true,
        },
      });
      
      expect(result.reasoningPaths).toBeDefined();
      expect(result.reasoningPaths?.length).toBeGreaterThan(0);
      
      // Validate reasoning path structure
      for (const path of result.reasoningPaths || []) {
        expect(path.confidence).toBeGreaterThan(0);
        expect(path.confidence).toBeLessThanOrEqual(1);
        expect(path.nodes).toBeDefined();
        expect(path.nodes.length).toBeGreaterThan(1);
        
        // Each node should have required fields
        for (const node of path.nodes) {
          expect(node.id).toBeDefined();
          expect(node.type).toBeDefined();
        }
      }
      
    }, 30000);
    
    it("should explain the reasoning process", async () => {
      const service = getKnowledgeIntegrationService();
      
      const result = await service.query({
        query: "¿Cómo puede una empresa de tecnología aplicar las ventas consultivas?",
        context: { projectId },
        options: {
          enableInference: true,
          enableReasoning: true,
        },
      });
      
      // Should have explanation or reasoning paths
      const hasExplanation = result.explanation || 
        (result.reasoningPaths && result.reasoningPaths.length > 0);
      
      expect(hasExplanation).toBe(true);
      
    }, 30000);
    
  });
  
  /**
   * Test cases for edge cases and limitations
   */
  describe("Edge Cases and Limitations", () => {
    
    it("should handle questions outside the knowledge domain gracefully", async () => {
      const service = getKnowledgeIntegrationService();
      
      const result = await service.query({
        query: "¿Cómo se cocina un pastel de manzana?",
        context: { projectId },
        options: {
          enableInference: true,
        },
      });
      
      // Should have low confidence for unrelated questions
      expect(result.confidence).toBeLessThan(0.5);
      
      // Should indicate limited knowledge
      const answerLower = result.answer.toLowerCase();
      expect(
        answerLower.includes("no tengo") ||
        answerLower.includes("no poseo") ||
        answerLower.includes("no está") ||
        answerLower.includes("no cuento")
      ).toBe(true);
      
    }, 20000);
    
    it("should handle ambiguous questions by asking for clarification", async () => {
      const service = getKnowledgeIntegrationService();
      
      const result = await service.query({
        query: "¿Qué es?",
        context: { projectId },
        options: {
          enableInference: true,
        },
      });
      
      // Should have low confidence for ambiguous questions
      expect(result.confidence).toBeLessThan(0.6);
      
    }, 20000);
    
  });
  
  /**
   * Summary report
   */
  describe("Validation Summary", () => {
    
    it("should generate quality report", async () => {
      console.log("\n" + "=".repeat(60));
      console.log("📊 KNOWLEDGE INFERENCE QUALITY VALIDATION REPORT");
      console.log("=".repeat(60));
      console.log(`\nProject: El Arte de Vender`);
      console.log(`Documents: ${documents.length}`);
      console.log(`Thresholds:`);
      console.log(`  - Min Confidence: ${QUALITY_THRESHOLDS.minConfidence}`);
      console.log(`  - Min Relevance: ${QUALITY_THRESHOLDS.minRelevance}`);
      console.log(`  - Max Response Time: ${QUALITY_THRESHOLDS.maxResponseTime}ms`);
      console.log("\n" + "=".repeat(60) + "\n");
      
      // This test always passes, it's just for reporting
      expect(true).toBe(true);
    });
    
  });
  
});

/**
 * Manual validation runner
 * Usage: bun run tests/validation/knowledge-inference-quality.test.ts
 */
if (import.meta.main) {
  console.log("🚀 Running manual knowledge inference validation...\n");
  console.log("Set INCLUDE_VALIDATION=true to run full test suite\n");
  
  // Run a quick validation
  const quickValidation = async () => {
    const service = getKnowledgeIntegrationService();
    
    const testQueries = [
      "¿Cómo se vendería Bitcoin?",
      "¿Qué es el cierre asumido?",
      "¿Cómo se relaciona prospección y cierre?",
    ];
    
    for (const query of testQueries) {
      console.log(`\n📝 Query: ${query}`);
      console.log("-".repeat(50));
      
      const start = Date.now();
      const result = await service.query({
        query,
        options: {
          enableInference: true,
          enableReasoning: true,
        },
      });
      const duration = Date.now() - start;
      
      console.log(`⏱️  Duration: ${duration}ms`);
      console.log(`🎯 Confidence: ${result.confidence.toFixed(2)}`);
      console.log(`📚 Sources: ${result.sources.length}`);
      console.log(`🔗 Reasoning Paths: ${result.reasoningPaths?.length || 0}`);
      console.log(`\n💬 Answer (truncated):`);
      console.log(result.answer.substring(0, 200) + "...");
    }
    
    console.log("\n✅ Quick validation complete\n");
  };
  
  quickValidation().catch(console.error);
}
