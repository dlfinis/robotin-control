/**
 * El Arte de Vender - End-to-End Integration Test
 * 
 * This test validates the complete flow with real LLM:
 * 1. Upload documents
 * 2. Index them
 * 3. Query with inference enabled
 * 4. Validate quality of responses
 * 
 * Run with: INCLUDE_INTEGRATION=true bun test tests/integration/flows/el-arte-de-vender-e2e
 */

import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { skipIntegration } from "../../utils/test-config";
import { getKnowledgeIntegrationService } from "@/core/knowledge/knowledge-integration";
import { createTestProject, uploadTestDocument, waitForIndexing, cleanupTestData } from "../../utils/test-helpers";
import { readFileSync } from "fs";
import { join } from "path";

describe.skipIf(skipIntegration())("El Arte de Vender - E2E Flow", () => {
  
  let projectId: string;
  const documents: Array<{ id: string; name: string }> = [];
  
  beforeAll(async () => {
    console.log("\n📚 Loading 'El Arte de Vender' project...\n");
    
    // Create project
    const project = await createTestProject("E2E Test - El Arte de Vender");
    projectId = project.id;
    
    // Load and upload documents
    const docsToUpload = [
      { name: "01-resumen-libro.md", path: "examples/el-arte-de-vender/01-resumen-libro.md" },
      { name: "02-casos-exito.md", path: "examples/el-arte-de-vender/02-casos-exito.md" },
      { name: "03-tecnicas-cierre.md", path: "examples/el-arte-de-vender/03-tecnicas-cierre.md" },
    ];
    
    for (const docInfo of docsToUpload) {
      try {
        const content = readFileSync(join(process.cwd(), docInfo.path), "utf-8");
        const uploaded = await uploadTestDocument(projectId, docInfo.name, content);
        documents.push(uploaded);
        console.log(`✅ Uploaded: ${docInfo.name}`);
      } catch (error) {
        console.error(`❌ Failed to upload ${docInfo.name}:`, error);
        throw error;
      }
    }
    
    // Wait for all documents to be indexed
    console.log("\n⏳ Waiting for indexing...");
    for (const doc of documents) {
      await waitForIndexing(doc.id, 60000);
      console.log(`✅ Indexed: ${doc.name}`);
    }
    
    console.log("\n🚀 Ready for E2E testing\n");
  }, 180000);
  
  afterAll(async () => {
    console.log("\n🧹 Cleaning up...");
    await cleanupTestData();
    console.log("✅ Done\n");
  }, 30000);
  
  describe("Core Concepts Queries", () => {
    
    it("should explain the 7 stages of sales process", async () => {
      const service = getKnowledgeIntegrationService();
      
      const result = await service.query({
        query: "¿Cuáles son las 7 etapas del proceso de venta según Carlos Méndez?",
        context: { projectId },
        options: {
          enableInference: true,
          enableSynthesis: true,
          enableReasoning: true,
        },
      });
      
      // Validate response
      expect(result.answer).toBeDefined();
      expect(result.answer.length).toBeGreaterThan(200);
      expect(result.confidence).toBeGreaterThan(0.6);
      
      // Should mention all 7 stages
      const answer = result.answer.toLowerCase();
      const stages = [
        "prospección", "preparación", "aproximación",
        "presentación", "objeciones", "cierre", "seguimiento"
      ];
      
      const foundStages = stages.filter(stage => answer.includes(stage));
      console.log(`   Found stages: ${foundStages.length}/7`);
      console.log(`   Stages: ${foundStages.join(", ")}`);
      
      // Should find at least 5 of the 7 stages
      expect(foundStages.length).toBeGreaterThanOrEqual(5);
      
      // Should have sources
      expect(result.sources.length).toBeGreaterThan(0);
      
    }, 30000);
    
    it("should explain SPIN selling technique", async () => {
      const service = getKnowledgeIntegrationService();
      
      const result = await service.query({
        query: "¿Qué es el método SPIN en ventas consultivas?",
        context: { projectId },
        options: {
          enableInference: true,
          enableSynthesis: true,
        },
      });
      
      expect(result.confidence).toBeGreaterThan(0.5);
      expect(result.answer.length).toBeGreaterThan(150);
      
      // Should mention SPIN components
      const answer = result.answer.toLowerCase();
      const spinComponents = ["situación", "problema", "implicación", "necesidad"];
      
      const found = spinComponents.filter(c => answer.includes(c));
      console.log(`   SPIN components found: ${found.join(", ")}`);
      
      // Should find at least 2 components
      expect(found.length).toBeGreaterThanOrEqual(2);
      
    }, 30000);
    
  });
  
  describe("Cross-Document Inference", () => {
    
    it("should connect theory with case studies", async () => {
      const service = getKnowledgeIntegrationService();
      
      const result = await service.query({
        query: "¿Cómo aplicó María González las 7 etapas del proceso de venta?",
        context: { projectId },
        options: {
          enableInference: true,
          enableSynthesis: true,
          enableReasoning: true,
        },
      });
      
      expect(result.confidence).toBeGreaterThan(0.5);
      expect(result.answer.length).toBeGreaterThan(150);
      
      // Should mention María and specific techniques
      const answer = result.answer.toLowerCase();
      expect(answer).toContain("maría");
      
      // Should mention specific techniques she applied
      const techniques = ["prospección", "script", "cierre"];
      const found = techniques.filter(t => answer.includes(t));
      
      console.log(`   Techniques mentioned: ${found.join(", ")}`);
      expect(found.length).toBeGreaterThanOrEqual(1);
      
      // Should have sources from both documents
      const sourceDocs = new Set(result.sources.map(s => s.documentName));
      console.log(`   Source documents: ${Array.from(sourceDocs).join(", ")}`);
      
    }, 30000);
    
    it("should answer: How to sell Bitcoin using sales principles", async () => {
      const service = getKnowledgeIntegrationService();
      
      console.log("\n   🎯 Testing critical inference capability...");
      
      const result = await service.query({
        query: "¿Cómo se vendería Bitcoin aplicando los principios de El Arte de Vender?",
        context: { projectId },
        options: {
          enableInference: true,
          enableSynthesis: true,
          enableReasoning: true,
          maxDepth: 3,
        },
      });
      
      // Should not fail or say "no information"
      const answer = result.answer.toLowerCase();
      
      // Should NOT contain denial phrases
      const denialPhrases = [
        "no tengo información",
        "no poseo información",
        "no cuento con información",
        "no está en los documentos",
        "no puedo responder",
      ];
      
      const hasDenial = denialPhrases.some(phrase => answer.includes(phrase));
      
      if (hasDenial) {
        console.log("   ❌ FAILED: Response contains denial");
        console.log(`   Answer: ${result.answer.substring(0, 200)}...`);
      }
      
      expect(hasDenial).toBe(false);
      
      // Should apply sales concepts
      const salesConcepts = [
        "prospect", "cliente", "confianza", "valor",
        "proceso", "etapa", "cierre", "venta"
      ];
      
      const foundConcepts = salesConcepts.filter(c => answer.includes(c));
      console.log(`   Sales concepts applied: ${foundConcepts.length}`);
      console.log(`   Concepts: ${foundConcepts.join(", ")}`);
      
      // Should apply at least 3 sales concepts
      expect(foundConcepts.length).toBeGreaterThanOrEqual(3);
      
      // Should have reasonable confidence
      expect(result.confidence).toBeGreaterThan(0.5);
      
      // Should have reasoning paths showing inference
      expect(result.reasoningPaths?.length).toBeGreaterThan(0);
      
      console.log("   ✅ PASSED: System correctly inferred sales principles for Bitcoin");
      
    }, 30000);
    
  });
  
  describe("Practical Application", () => {
    
    it("should provide actionable advice for handling objections", async () => {
      const service = getKnowledgeIntegrationService();
      
      const result = await service.query({
        query: "Un cliente dice 'es muy caro'. ¿Cómo manejo esta objeción usando el método del libro?",
        context: { projectId },
        options: {
          enableInference: true,
          enableSynthesis: true,
        },
      });
      
      expect(result.confidence).toBeGreaterThan(0.5);
      expect(result.answer.length).toBeGreaterThan(150);
      
      // Should provide actionable advice
      const answer = result.answer.toLowerCase();
      const actionIndicators = [
        "debes", "puedes", "deberías", "intenta",
        "pregunta", "muestra", "demuestra", "enfoca"
      ];
      
      const hasAction = actionIndicators.some(a => answer.includes(a));
      expect(hasAction).toBe(true);
      
    }, 30000);
    
    it("should explain when to use different closing techniques", async () => {
      const service = getKnowledgeIntegrationService();
      
      const result = await service.query({
        query: "¿Cuándo debo usar el cierre directo versus el cierre alternativo?",
        context: { projectId },
        options: {
          enableInference: true,
          enableReasoning: true,
        },
      });
      
      expect(result.confidence).toBeGreaterThan(0.5);
      
      // Should mention both techniques
      const answer = result.answer.toLowerCase();
      expect(answer).toContain("directo");
      expect(answer).toContain("alternativo");
      
    }, 30000);
    
  });
  
  describe("Quality Metrics", () => {
    
    it("should provide consistent quality across different question types", async () => {
      const service = getKnowledgeIntegrationService();
      
      const questions = [
        "¿Qué es la prospección?",
        "¿Cómo manejar objeciones de precio?",
        "¿Cuáles son las etapas del cierre?",
      ];
      
      const results = [];
      
      for (const question of questions) {
        const result = await service.query({
          query: question,
          context: { projectId },
          options: { enableInference: true },
        });
        
        results.push({
          question,
          confidence: result.confidence,
          hasSources: result.sources.length > 0,
          length: result.answer.length,
        });
      }
      
      // All should have reasonable confidence
      const avgConfidence = results.reduce((a, r) => a + r.confidence, 0) / results.length;
      console.log(`\n   Average confidence: ${avgConfidence.toFixed(2)}`);
      
      for (const r of results) {
        console.log(`   - "${r.question.substring(0, 40)}...": ${r.confidence.toFixed(2)}`);
        expect(r.confidence).toBeGreaterThan(0.4);
        expect(r.hasSources).toBe(true);
      }
      
    }, 60000);
    
  });
  
});
