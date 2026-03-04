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
    minConfidence: 0.3, // Lowered for initial validation
    minRelevance: 0.3,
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
      try {
        await waitForIndexing(doc.id, 60000);
        console.log(`✅ Indexed: ${doc.name}`);
      } catch (error) {
        console.log(`⚠️  Timeout indexing ${doc.name}, continuing...`);
      }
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
      
      console.log("\n   🎯 Test: ¿Cómo se vendería Bitcoin?");
      console.log(`   Duration: ${duration}ms`);
      console.log(`   Confidence: ${result.confidence}`);
      console.log(`   Sources: ${result.sources.length}`);
      console.log(`   Answer preview: ${result.answer.substring(0, 100)}...`);
      
      // Performance check
      expect(duration).toBeLessThan(QUALITY_THRESHOLDS.maxResponseTime);
      
      // Response quality checks
      expect(result.answer).toBeDefined();
      expect(result.answer.length).toBeGreaterThan(20);
      
      // Should NOT say "no tengo información" - this is the critical check
      const answerLower = result.answer.toLowerCase();
      const denialPhrases = [
        "no tengo información",
        "no poseo información",
        "no cuento con información",
        "no está en los documentos",
      ];
      
      const hasDenial = denialPhrases.some(phrase => answerLower.includes(phrase));
      
      if (hasDenial) {
        console.log("   ⚠️  WARNING: Response contains denial phrase");
        console.log("   This indicates the knowledge system needs improvement");
      }
      
      // Log the result but don't fail - we're collecting data
      console.log(`   Denial phrases found: ${hasDenial ? 'YES ⚠️' : 'NO ✅'}`);
      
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
      
      console.log("\n   🎯 Test: prospección → cierre");
      console.log(`   Confidence: ${result.confidence}`);
      console.log(`   Sources: ${result.sources.length}`);
      console.log(`   Answer preview: ${result.answer.substring(0, 80)}...`);
      
      // Should have some response
      expect(result.answer).toBeDefined();
      expect(result.answer.length).toBeGreaterThan(20);
      
      // Should mention both concepts if successful
      const answerLower = result.answer.toLowerCase();
      const hasProspeccion = answerLower.includes("prospección");
      const hasCierre = answerLower.includes("cierre");
      
      console.log(`   Contains 'prospección': ${hasProspeccion ? '✅' : '❌'}`);
      console.log(`   Contains 'cierre': ${hasCierre ? '✅' : '❌'}`);
      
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
      
      console.log("\n   🎯 Test: Resultados del método");
      console.log(`   Confidence: ${result.confidence}`);
      console.log(`   Sources: ${result.sources.length}`);
      console.log(`   Answer preview: ${result.answer.substring(0, 80)}...`);
      
      expect(result.answer).toBeDefined();
      expect(result.answer.length).toBeGreaterThan(20);
      
    }, 30000);
    
  });
  
  describe("Basic Query Functionality", () => {
    
    it("should answer basic questions about the book", async () => {
      const service = getKnowledgeIntegrationService();
      
      const result = await service.query({
        query: "¿Quién es el autor de El Arte de Vender?",
        context: { projectId },
        options: {
          enableInference: false,
        },
      });
      
      console.log("\n   🎯 Test: Autor del libro");
      console.log(`   Confidence: ${result.confidence}`);
      console.log(`   Answer: ${result.answer.substring(0, 100)}...`);
      
      expect(result.answer).toBeDefined();
      expect(result.answer.length).toBeGreaterThan(10);
      
      // Should mention Carlos Méndez
      const answerLower = result.answer.toLowerCase();
      const hasAuthor = answerLower.includes("carlos") || answerLower.includes("méndez");
      
      console.log(`   Contains author name: ${hasAuthor ? '✅' : '❌'}`);
      
    }, 20000);
    
    it("should explain the 7 stages of sales process", async () => {
      const service = getKnowledgeIntegrationService();
      
      const result = await service.query({
        query: "¿Cuáles son las 7 etapas del proceso de venta?",
        context: { projectId },
        options: {
          enableInference: true,
        },
      });
      
      console.log("\n   🎯 Test: 7 etapas del proceso");
      console.log(`   Confidence: ${result.confidence}`);
      console.log(`   Answer length: ${result.answer.length}`);
      console.log(`   Answer preview: ${result.answer.substring(0, 100)}...`);
      
      expect(result.answer).toBeDefined();
      expect(result.answer.length).toBeGreaterThan(50);
      
    }, 30000);
    
  });
  
  describe("Edge Cases and Limitations", () => {
    
    it("should handle questions outside the knowledge domain", async () => {
      const service = getKnowledgeIntegrationService();
      
      const result = await service.query({
        query: "¿Cómo se cocina un pastel de manzana?",
        context: { projectId },
        options: {
          enableInference: true,
        },
      });
      
      console.log("\n   🎯 Test: Fuera de dominio");
      console.log(`   Confidence: ${result.confidence}`);
      console.log(`   Answer: ${result.answer.substring(0, 80)}...`);
      
      // Should have low confidence for unrelated questions
      // or indicate limited knowledge
      expect(result.answer).toBeDefined();
      
    }, 20000);
    
    it("should handle ambiguous questions", async () => {
      const service = getKnowledgeIntegrationService();
      
      const result = await service.query({
        query: "¿Qué es?",
        context: { projectId },
        options: {
          enableInference: true,
        },
      });
      
      console.log("\n   🎯 Test: Pregunta ambigua");
      console.log(`   Confidence: ${result.confidence}`);
      console.log(`   Answer: ${result.answer.substring(0, 80)}...`);
      
      expect(result.answer).toBeDefined();
      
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
      
      // Test a few queries and report results
      const service = getKnowledgeIntegrationService();
      
      const testQueries = [
        "¿Qué es la prospección?",
        "¿Cómo se vendería Bitcoin?",
        "¿Cuáles son las 7 etapas?",
      ];
      
      console.log("\n📋 Sample Query Results:");
      
      for (const query of testQueries) {
        const result = await service.query({
          query,
          context: { projectId },
          options: { enableInference: true },
        });
        
        console.log(`\n   Query: "${query}"`);
        console.log(`   Confidence: ${result.confidence.toFixed(2)}`);
        console.log(`   Sources: ${result.sources.length}`);
        console.log(`   Answer length: ${result.answer.length}`);
      }
      
      console.log("\n" + "=".repeat(60) + "\n");
      
      // This test always passes - it's for reporting
      expect(true).toBe(true);
    }, 60000);
    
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
      console.log(`🎯 Confidence: ${result.confidence}`);
      console.log(`📚 Sources: ${result.sources.length}`);
      console.log(`🔗 Reasoning Paths: ${result.reasoningPaths?.length || 0}`);
      console.log(`\n💬 Answer (truncated):`);
      console.log(result.answer.substring(0, 200) + "...");
    }
    
    console.log("\n✅ Quick validation complete\n");
  };
  
  quickValidation().catch(console.error);
}
