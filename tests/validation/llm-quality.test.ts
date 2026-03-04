/**
 * LLM Quality Validation Tests
 * 
 * ⚠️ IMPORTANT: These tests are SKIP by default.
 * 
 * They use the REAL LLM and are slow/expensive.
 * Only run them:
 * - When making major changes to inference/analysis
 * - Before releasing a new version
 * - When validating LLM provider changes
 * 
 * To run: INCLUDE_VALIDATION=true bun test tests/validation
 */

import { describe, it, expect } from "bun:test";
import { skipValidation } from "../utils/test-config";
import { getKnowledgeIntegrationService } from "@/core/knowledge/knowledge-integration";
import { getLLMService } from "@/core/llm/llm.service";

// Skip entire suite unless explicitly enabled
describe.skipIf(skipValidation())("LLM Quality Validation", () => {
  
  // Test cases with known good answers
  const qualityTestCases = [
    {
      name: "Basic definition query",
      query: "What is artificial intelligence?",
      criteria: {
        mustContain: ["computer", "intelligence", "machine"],
        mustNotContain: ["quantum", "biology"],
        minLength: 50,
        maxLength: 500,
      },
    },
    {
      name: "Comparison query",
      query: "What is the difference between AI and machine learning?",
      criteria: {
        mustContain: ["subset", "field", "learn"],
        mustNotContain: ["same", "identical"],
        minLength: 100,
        maxLength: 600,
      },
    },
    {
      name: "How-to query",
      query: "How does machine learning work?",
      criteria: {
        mustContain: ["data", "algorithm", "train"],
        mustNotContain: ["magic", "automatically"],
        minLength: 80,
        maxLength: 500,
      },
    },
  ];
  
  describe("Response Quality", () => {
    for (const testCase of qualityTestCases) {
      it(`should provide quality answer for: ${testCase.name}`, async () => {
        const service = getKnowledgeIntegrationService();
        
        const result = await service.query({
          query: testCase.query,
          options: {
            enableInference: true,
            enableSynthesis: true,
            enableReasoning: true,
          },
        });
        
        // Validate response exists
        expect(result.answer).toBeDefined();
        expect(result.answer.length).toBeGreaterThan(0);
        
        // Check length constraints
        expect(result.answer.length).toBeGreaterThanOrEqual(testCase.criteria.minLength);
        expect(result.answer.length).toBeLessThanOrEqual(testCase.criteria.maxLength);
        
        // Check must contain
        for (const phrase of testCase.criteria.mustContain) {
          expect(
            result.answer.toLowerCase(),
            `Response should contain "${phrase}"`
          ).toContain(phrase.toLowerCase());
        }
        
        // Check must not contain
        for (const phrase of testCase.criteria.mustNotContain) {
          expect(
            result.answer.toLowerCase(),
            `Response should NOT contain "${phrase}"`
          ).not.toContain(phrase.toLowerCase());
        }
        
        // Check confidence is reasonable
        expect(result.confidence).toBeGreaterThan(0.3);
        expect(result.confidence).toBeLessThanOrEqual(1);
      }, 30000); // 30s timeout for real LLM
    }
  });
  
  describe("Knowledge Integration Quality", () => {
    it("should provide better answers with knowledge inference enabled", async () => {
      const service = getKnowledgeIntegrationService();
      
      // Query without inference
      const resultWithoutInference = await service.query({
        query: "What is deep learning?",
        options: {
          enableInference: false,
          enableSynthesis: false,
          enableReasoning: false,
        },
      });
      
      // Query with inference
      const resultWithInference = await service.query({
        query: "What is deep learning?",
        options: {
          enableInference: true,
          enableSynthesis: true,
          enableReasoning: true,
        },
      });
      
      // With inference, should have more context
      expect(resultWithInference.answer.length).toBeGreaterThanOrEqual(
        resultWithoutInference.answer.length * 0.8
      );
    }, 60000);
    
    it("should provide reasoning paths for complex queries", async () => {
      const service = getKnowledgeIntegrationService();
      
      const result = await service.query({
        query: "How does neural networks relate to artificial intelligence?",
        options: {
          enableInference: true,
          enableReasoning: true,
        },
      });
      
      // Should have reasoning paths for complex relational queries
      expect(result.reasoningPaths).toBeDefined();
      expect(Array.isArray(result.reasoningPaths)).toBe(true);
      
      if (result.reasoningPaths && result.reasoningPaths.length > 0) {
        // Validate reasoning path structure
        const path = result.reasoningPaths[0];
        expect(path.nodes).toBeDefined();
        expect(Array.isArray(path.nodes)).toBe(true);
        expect(path.confidence).toBeGreaterThan(0);
      }
    }, 60000);
  });
  
  describe("Consistency", () => {
    it("should provide consistent answers for same query", async () => {
      const service = getKnowledgeIntegrationService();
      const query = "What is machine learning?";
      
      // Run same query multiple times
      const results = await Promise.all([
        service.query({ query, options: { enableInference: false } }),
        service.query({ query, options: { enableInference: false } }),
        service.query({ query, options: { enableInference: false } }),
      ]);
      
      // All should have similar length (within 50%)
      const lengths = results.map(r => r.answer.length);
      const avgLength = lengths.reduce((a, b) => a + b, 0) / lengths.length;
      
      for (const length of lengths) {
        expect(Math.abs(length - avgLength) / avgLength).toBeLessThan(0.5);
      }
      
      // All should have similar confidence
      const confidences = results.map(r => r.confidence);
      const avgConfidence = confidences.reduce((a, b) => a + b, 0) / confidences.length;
      
      for (const confidence of confidences) {
        expect(Math.abs(confidence - avgConfidence)).toBeLessThan(0.2);
      }
    }, 120000);
  });
  
  describe("Performance", () => {
    it("should respond within acceptable time", async () => {
      const service = getKnowledgeIntegrationService();
      
      const startTime = Date.now();
      
      await service.query({
        query: "What is AI?",
        options: {
          enableInference: true,
          enableSynthesis: true,
          enableReasoning: true,
        },
      });
      
      const duration = Date.now() - startTime;
      
      // Should respond within 10 seconds
      expect(duration).toBeLessThan(10000);
    }, 15000);
  });
});

/**
 * Manual validation helper
 * Run this to validate LLM quality manually
 */
export async function runManualValidation(): Promise<void> {
  console.log("\n=== Manual LLM Quality Validation ===\n");
  
  const service = getKnowledgeIntegrationService();
  
  const testQueries = [
    "What is artificial intelligence?",
    "How does machine learning work?",
    "What is the difference between AI and ML?",
  ];
  
  for (const query of testQueries) {
    console.log(`\nQuery: ${query}`);
    console.log("-".repeat(50));
    
    const result = await service.query({
      query,
      options: {
        enableInference: true,
        enableSynthesis: true,
        enableReasoning: true,
      },
    });
    
    console.log(`Answer: ${result.answer}`);
    console.log(`Confidence: ${result.confidence}`);
    console.log(`Sources: ${result.sources.length}`);
    console.log(`Reasoning Paths: ${result.reasoningPaths?.length || 0}`);
  }
  
  console.log("\n=== Validation Complete ===\n");
}

// Run manual validation if called directly
if (import.meta.main) {
  runManualValidation().catch(console.error);
}
