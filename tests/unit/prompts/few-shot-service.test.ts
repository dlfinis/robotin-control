/**
 * Unit tests for Few-Shot Service
 */

import { describe, it, expect, beforeEach } from "bun:test";
import {
  FewShotService,
  getFewShotService,
  resetFewShotService,
} from "@/core/prompts/few-shot-service";

describe("FewShotService", () => {
  let service: FewShotService;

  beforeEach(() => {
    resetFewShotService();
    service = getFewShotService();
  });

  describe("similarity calculation", () => {
    it("should calculate high similarity for identical strings", () => {
      const sim = (service as any).calculateSimilarity(
        "What is artificial intelligence?",
        "What is artificial intelligence?"
      );
      expect(sim).toBe(1);
    });

    it("should calculate low similarity for different strings", () => {
      const sim = (service as any).calculateSimilarity(
        "What is AI?",
        "How to bake a cake?"
      );
      expect(sim).toBeLessThan(0.5);
    });

    it("should calculate moderate similarity for related strings", () => {
      const sim = (service as any).calculateSimilarity(
        "What is machine learning?",
        "What is artificial intelligence?"
      );
      expect(sim).toBeGreaterThan(0.15); // Jaccard similarity can be low for short texts
      expect(sim).toBeLessThan(1);
    });
  });

  describe("tokenization", () => {
    it("should tokenize text correctly", () => {
      const tokens = (service as any).tokenize("What is artificial intelligence?");

      expect(tokens.has("what")).toBe(true);
      expect(tokens.has("intelligence")).toBe(true);
      expect(tokens.has("is")).toBe(false); // Too short
      expect(tokens.has("ai")).toBe(false); // Too short
    });

    it("should normalize to lowercase", () => {
      const tokens = (service as any).tokenize("HELLO World");

      expect(tokens.has("hello")).toBe(true);
      expect(tokens.has("world")).toBe(true);
    });
  });

  describe("levenshtein distance", () => {
    it("should return 0 for identical strings", () => {
      const dist = (service as any).levenshteinDistance("hello", "hello");
      expect(dist).toBe(0);
    });

    it("should return length difference for completely different strings", () => {
      const dist = (service as any).levenshteinDistance("abc", "xyz");
      expect(dist).toBe(3);
    });

    it("should handle empty strings", () => {
      const dist = (service as any).levenshteinDistance("", "hello");
      expect(dist).toBe(5);
    });
  });

  describe("string similarity", () => {
    it("should return 1.0 for identical strings", () => {
      const sim = (service as any).stringSimilarity("hello", "hello");
      expect(sim).toBe(1);
    });

    it("should return 0.0 for completely different strings", () => {
      const sim = (service as any).stringSimilarity("abc", "xyz");
      expect(sim).toBe(0);
    });

    it("should handle partial similarity", () => {
      const sim = (service as any).stringSimilarity("hello", "helo");
      expect(sim).toBeGreaterThan(0.5);
    });
  });

  describe("prompt injection", () => {
    it("should inject examples into prompt", () => {
      const basePrompt = "You are a helpful assistant.";
      const examples = [
        {
          query: "What is AI?",
          response: "AI is artificial intelligence.",
          similarity: 0.9,
        },
        {
          query: "What is ML?",
          response: "ML is machine learning.",
          similarity: 0.8,
        },
      ];

      const result = (service as any).injectExamples(basePrompt, examples);

      expect(result).toContain(basePrompt);
      expect(result).toContain("Example 1");
      expect(result).toContain("Example 2");
      expect(result).toContain("What is AI?");
      expect(result).toContain("What is ML?");
    });
  });

  describe("time decay", () => {
    it("should not modify scores with no decay", () => {
      const now = Date.now();
      const scored = [
        { entry: { timestamp: new Date(now) }, similarity: 0.9 },
        { entry: { timestamp: new Date(now - 86400000) }, similarity: 0.8 },
      ];

      const result = (service as any).applyTimeDecay(scored, "none");

      expect(result[0].similarity).toBe(0.9);
      expect(result[1].similarity).toBe(0.8);
    });

    it("should apply linear decay", () => {
      const now = Date.now();
      const oldDate = now - 45 * 24 * 60 * 60 * 1000; // 45 days ago
      const scored = [
        { entry: { timestamp: new Date(now) }, similarity: 1.0 },
        { entry: { timestamp: new Date(oldDate) }, similarity: 1.0 },
      ];

      const result = (service as any).applyTimeDecay(scored, "linear");

      expect(result[0].similarity).toBe(1.0); // No decay for recent
      expect(result[1].similarity).toBeLessThan(1.0); // Decay for old
    });
  });

  describe("truncation", () => {
    it("should not truncate short text", () => {
      const text = "Hello";
      const result = (service as any).truncate(text, 100);
      expect(result).toBe("Hello");
    });

    it("should truncate long text", () => {
      const text = "a".repeat(1000);
      const result = (service as any).truncate(text, 100);
      expect(result.length).toBe(103); // 100 + "..."
      expect(result.endsWith("...")).toBe(true);
    });
  });
});
