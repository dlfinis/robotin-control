/**
 * Query Flow Integration Tests
 * 
 * Tests the complete query flow from API to response.
 * Validates that all components work together correctly.
 */

import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { getTestConfig } from "../../utils/test-config";
import { createMockLLM, MOCK_LLM_SCENARIOS } from "../../utils/mock-llm";
import { getKnowledgeIntegrationService, resetKnowledgeIntegrationService } from "@/core/knowledge/knowledge-integration";

// Skip if not running integration tests
const describeIfIntegration = process.env.INCLUDE_INTEGRATION ? describe : describe.skip;

describeIfIntegration("Query Flow Integration", () => {
  const config = getTestConfig();
  
  beforeEach(() => {
    resetKnowledgeIntegrationService();
  });
  
  describe("Basic Query Flow", () => {
    it("should process query with mocked LLM", async () => {
      const mockLlm = createMockLLM({
        defaultResponse: "AI is a field of computer science focused on intelligent machines.",
      });
      
      const service = getKnowledgeIntegrationService({
        llmCallFn: mockLlm.generateResponse,
      });
      
      const result = await service.query({
        query: "What is AI?",
        options: {
          enableInference: false,
          enableSynthesis: false,
          enableReasoning: false,
        },
      });
      
      // Validate response structure
      expect(result).toBeDefined();
      expect(result.answer).toBeDefined();
      expect(typeof result.answer).toBe("string");
      expect(result.confidence).toBeGreaterThanOrEqual(0);
      expect(result.confidence).toBeLessThanOrEqual(1);
      expect(Array.isArray(result.sources)).toBe(true);
    });
    
    it("should handle query with knowledge inference", async () => {
      const mockLlm = MOCK_LLM_SCENARIOS.knowledgeExtraction;
      
      const service = getKnowledgeIntegrationService({
        llmCallFn: mockLlm.generateResponse,
      });
      
      // Pre-populate with some knowledge
      const chunks = [
        { 
          id: "chunk-1", 
          content: "AI is a field of computer science.", 
          score: 0.9, 
          metadata: { docId: "doc-1" } 
        },
        { 
          id: "chunk-2", 
          content: "Machine learning is a subset of AI.", 
          score: 0.85, 
          metadata: { docId: "doc-1" } 
        },
      ];
      
      const result = await service.query({
        query: "What is machine learning?",
        context: { documentIds: ["doc-1"] },
        options: {
          enableInference: true,
          enableSynthesis: true,
          enableReasoning: true,
        },
      });
      
      expect(result).toBeDefined();
      expect(result.answer).toBeDefined();
      
      // With inference enabled, should have reasoning paths
      if (result.reasoningPaths) {
        expect(Array.isArray(result.reasoningPaths)).toBe(true);
      }
    });
    
    it("should handle query with no relevant documents", async () => {
      const mockLlm = createMockLLM({
        defaultResponse: "I don't have enough information to answer that.",
      });
      
      const service = getKnowledgeIntegrationService({
        llmCallFn: mockLlm.generateResponse,
      });
      
      const result = await service.query({
        query: "What is quantum computing?",
        options: {
          enableInference: false,
          enableSynthesis: false,
          enableReasoning: false,
        },
      });
      
      expect(result).toBeDefined();
      expect(result.answer).toBeDefined();
      // Should have low confidence when no relevant docs
      expect(result.confidence).toBeLessThan(0.5);
    });
    
    it("should handle errors gracefully", async () => {
      const mockLlm = createMockLLM({
        errorRate: 1, // Always error
      });
      
      const service = getKnowledgeIntegrationService({
        llmCallFn: mockLlm.generateResponse,
      });
      
      // Should not throw, should return fallback response
      const result = await service.query({
        query: "What is AI?",
        options: {
          enableInference: false,
          enableSynthesis: false,
          enableReasoning: false,
        },
      });
      
      expect(result).toBeDefined();
      expect(result.answer).toBeDefined();
      // Should indicate low confidence on error
      expect(result.confidence).toBeLessThan(0.3);
    });
  });
  
  describe("Knowledge Context Generation", () => {
    it("should generate knowledge context from chunks", async () => {
      const service = getKnowledgeIntegrationService();
      
      const chunks = [
        { 
          id: "chunk-1", 
          content: "Artificial Intelligence is transforming technology.", 
          score: 0.9, 
          metadata: { docId: "doc-1" } 
        },
        { 
          id: "chunk-2", 
          content: "Machine Learning enables AI systems to learn.", 
          score: 0.85, 
          metadata: { docId: "doc-1" } 
        },
        { 
          id: "chunk-3", 
          content: "Deep Learning is a subset of Machine Learning.", 
          score: 0.8, 
          metadata: { docId: "doc-2" } 
        },
      ];
      
      const context = await service.generateKnowledgeContext(
        "What is AI?",
        chunks
      );
      
      expect(context).toBeDefined();
      expect(context.directKnowledge).toBeDefined();
      expect(context.confidence).toBeGreaterThan(0);
      expect(Array.isArray(context.entityMentions)).toBe(true);
    });
    
    it("should enrich chunks with inferred connections", async () => {
      const mockLlm = MOCK_LLM_SCENARIOS.knowledgeExtraction;
      
      const service = getKnowledgeIntegrationService({
        llmCallFn: mockLlm.generateResponse,
      });
      
      const chunks = [
        { 
          id: "chunk-1", 
          content: "AI is a field of computer science.", 
          score: 0.9, 
          metadata: { docId: "doc-1" } 
        },
      ];
      
      const enriched = await service.enrichRetrievedChunks(
        chunks,
        "What is AI?"
      );
      
      expect(enriched).toBeDefined();
      expect(enriched.enrichedChunks).toBeDefined();
      expect(Array.isArray(enriched.enrichedChunks)).toBe(true);
      expect(enriched.confidence).toBeGreaterThanOrEqual(0);
    });
  });
  
  describe("Cache Behavior", () => {
    it("should cache inference results", async () => {
      let callCount = 0;
      const mockLlm = createMockLLM({
        defaultResponse: "Cached response",
        onPromptReceived: () => {
          callCount++;
        },
      });
      
      const service = getKnowledgeIntegrationService({
        llmCallFn: mockLlm.generateResponse,
      });
      
      // First call
      await service.query({
        query: "What is AI?",
        options: { enableInference: true },
      });
      
      const firstCallCount = callCount;
      
      // Same query should use cache
      await service.query({
        query: "What is AI?",
        options: { enableInference: true },
      });
      
      // Should not have made additional LLM calls
      expect(callCount).toBe(firstCallCount);
    });
  });
});
