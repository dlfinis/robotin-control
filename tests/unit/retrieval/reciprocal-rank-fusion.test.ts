/**
 * Unit tests for Reciprocal Rank Fusion (RRF)
 */

import { describe, it, expect } from "bun:test";
import {
  fuseRankings,
  calculateRRFScore,
  createEqualWeights,
  createWeightedConfig,
  normalizeScores,
  type RankedResult,
  type RRFFusionConfig,
  DEFAULT_RRF_K,
} from "@/core/retrieval/reciprocal-rank-fusion";

describe("ReciprocalRankFusion", () => {
  describe("fuseRankings", () => {
    it("should fuse two rankings", () => {
      const vectorResults: RankedResult<string>[] = [
        { id: "doc1", score: 0.95, rank: 1, data: "content1" },
        { id: "doc2", score: 0.85, rank: 2, data: "content2" },
        { id: "doc3", score: 0.75, rank: 3, data: "content3" },
      ];

      const bm25Results: RankedResult<string>[] = [
        { id: "doc2", score: 12.5, rank: 1, data: "content2" },
        { id: "doc1", score: 10.2, rank: 2, data: "content1" },
        { id: "doc4", score: 8.5, rank: 3, data: "content4" },
      ];

      const fused = fuseRankings({ vector: vectorResults, bm25: bm25Results });

      // Should have all unique documents
      expect(fused.length).toBe(4);

      // Top result should be one of the docs that appears in both rankings
      // doc1: rank 1 in vector, rank 2 in BM25 -> RRF = 1/61 + 1/62 = 0.0325
      // doc2: rank 2 in vector, rank 1 in BM25 -> RRF = 1/62 + 1/61 = 0.0325 (same!)
      // They have equal scores, so either could be first
      expect(["doc1", "doc2"]).toContain(fused[0].id);

      // All should have rankings info
      const doc2Result = fused.find((r) => r.id === "doc2")!;
      expect(doc2Result.rankings).toHaveLength(2);
      expect(doc2Result.rankings.find((r) => r.method === "vector")?.rank).toBe(2);
      expect(doc2Result.rankings.find((r) => r.method === "bm25")?.rank).toBe(1);
    });

    it("should sort by fused score descending", () => {
      const results1: RankedResult<string>[] = [
        { id: "doc1", score: 1.0, rank: 1, data: "a" },
        { id: "doc2", score: 0.5, rank: 2, data: "b" },
      ];

      const results2: RankedResult<string>[] = [
        { id: "doc2", score: 1.0, rank: 1, data: "b" },
        { id: "doc1", score: 0.5, rank: 2, data: "a" },
      ];

      const fused = fuseRankings({ r1: results1, r2: results2 });

      // Both have same RRF score, order may vary
      expect(fused[0].fusedScore).toBeGreaterThanOrEqual(fused[1].fusedScore);
    });

    it("should handle documents that appear in only one ranking", () => {
      const results1: RankedResult<string>[] = [
        { id: "doc1", score: 1.0, rank: 1, data: "a" },
      ];

      const results2: RankedResult<string>[] = [
        { id: "doc2", score: 1.0, rank: 1, data: "b" },
      ];

      const fused = fuseRankings({ r1: results1, r2: results2 });

      expect(fused.length).toBe(2);
      expect(fused.find((r) => r.id === "doc1")).toBeDefined();
      expect(fused.find((r) => r.id === "doc2")).toBeDefined();
    });

    it("should exclude single-method documents when configured", () => {
      const results1: RankedResult<string>[] = [
        { id: "doc1", score: 1.0, rank: 1, data: "a" },
      ];

      const results2: RankedResult<string>[] = [
        { id: "doc2", score: 1.0, rank: 1, data: "b" },
      ];

      const fused = fuseRankings(
        { r1: results1, r2: results2 },
        { includeSingleMethodDocs: false },
      );

      // No document appears in both rankings
      expect(fused.length).toBe(0);
    });

    it("should apply method weights correctly", () => {
      const results1: RankedResult<string>[] = [
        { id: "doc1", score: 1.0, rank: 1, data: "a" },
      ];

      const results2: RankedResult<string>[] = [
        { id: "doc1", score: 1.0, rank: 1, data: "a" },
      ];

      // Equal weights
      const fusedEqual = fuseRankings(
        { r1: results1, r2: results2 },
        { methodWeights: new Map([["r1", 1.0], ["r2", 1.0]]) },
      );

      // Double weight for r1
      const fusedWeighted = fuseRankings(
        { r1: results1, r2: results2 },
        { methodWeights: new Map([["r1", 2.0], ["r2", 1.0]]) },
      );

      // Weighted should have higher score
      expect(fusedWeighted[0].fusedScore).toBeGreaterThan(fusedEqual[0].fusedScore);
    });

    it("should handle empty rankings", () => {
      const fused = fuseRankings({});

      expect(fused.length).toBe(0);
    });

    it("should handle single ranking", () => {
      const results: RankedResult<string>[] = [
        { id: "doc1", score: 1.0, rank: 1, data: "a" },
        { id: "doc2", score: 0.8, rank: 2, data: "b" },
      ];

      const fused = fuseRankings({ only: results });

      expect(fused.length).toBe(2);
      expect(fused[0].id).toBe("doc1");
      expect(fused[1].id).toBe("doc2");
    });

    it("should use custom RRF k value", () => {
      const results1: RankedResult<string>[] = [
        { id: "doc1", score: 1.0, rank: 1, data: "a" },
      ];

      const results2: RankedResult<string>[] = [
        { id: "doc1", score: 1.0, rank: 10, data: "a" },
      ];

      // With k=60 (default)
      const fusedDefault = fuseRankings({ r1: results1, r2: results2 }, { k: 60 });

      // With k=10 (smaller k means ranks matter more)
      const fusedSmallK = fuseRankings({ r1: results1, r2: results2 }, { k: 10 });

      // Both should have same document
      expect(fusedDefault[0].id).toBe("doc1");
      expect(fusedSmallK[0].id).toBe("doc1");
    });
  });

  describe("calculateRRFScore", () => {
    it("should calculate correct RRF score for single rank", () => {
      const score = calculateRRFScore([1], DEFAULT_RRF_K);

      // 1 / (60 + 1) = 1/61 ≈ 0.0164
      expect(score).toBeCloseTo(1 / 61, 4);
    });

    it("should calculate correct RRF score for multiple ranks", () => {
      const score = calculateRRFScore([1, 2], DEFAULT_RRF_K);

      // 1/(60+1) + 1/(60+2) = 1/61 + 1/62 ≈ 0.0164 + 0.0161
      const expected = 1 / 61 + 1 / 62;
      expect(score).toBeCloseTo(expected, 4);
    });

    it("should apply weights correctly", () => {
      const score = calculateRRFScore([1, 2], DEFAULT_RRF_K, [2.0, 1.0]);

      // 2/(60+1) + 1/(60+2) = 2/61 + 1/62
      const expected = 2 / 61 + 1 / 62;
      expect(score).toBeCloseTo(expected, 4);
    });

    it("should handle empty ranks", () => {
      const score = calculateRRFScore([], DEFAULT_RRF_K);

      expect(score).toBe(0);
    });

    it("should use default k when not provided", () => {
      const score = calculateRRFScore([1]);

      expect(score).toBeCloseTo(1 / (DEFAULT_RRF_K + 1), 4);
    });
  });

  describe("createEqualWeights", () => {
    it("should create equal weights for all methods", () => {
      const weights = createEqualWeights(["method1", "method2", "method3"]);

      expect(weights.size).toBe(3);
      expect(weights.get("method1")).toBe(1.0);
      expect(weights.get("method2")).toBe(1.0);
      expect(weights.get("method3")).toBe(1.0);
    });

    it("should handle empty array", () => {
      const weights = createEqualWeights([]);

      expect(weights.size).toBe(0);
    });
  });

  describe("createWeightedConfig", () => {
    it("should create config with weights", () => {
      const config = createWeightedConfig({ method1: 2.0, method2: 1.0 });

      expect(config.methodWeights.get("method1")).toBe(2.0);
      expect(config.methodWeights.get("method2")).toBe(1.0);
      expect(config.k).toBe(DEFAULT_RRF_K);
      expect(config.includeSingleMethodDocs).toBe(true);
    });

    it("should use custom k value", () => {
      const config = createWeightedConfig({ method1: 1.0 }, 100);

      expect(config.k).toBe(100);
    });
  });

  describe("normalizeScores", () => {
    it("should normalize scores to [0, 1] range", () => {
      const results: RankedResult<string>[] = [
        { id: "doc1", score: 100, rank: 1, data: "a" },
        { id: "doc2", score: 50, rank: 2, data: "b" },
        { id: "doc3", score: 0, rank: 3, data: "c" },
      ];

      const normalized = normalizeScores(results);

      expect(normalized[0].score).toBe(1.0);
      expect(normalized[1].score).toBe(0.5);
      expect(normalized[2].score).toBe(0.0);
    });

    it("should handle all same scores", () => {
      const results: RankedResult<string>[] = [
        { id: "doc1", score: 50, rank: 1, data: "a" },
        { id: "doc2", score: 50, rank: 2, data: "b" },
      ];

      const normalized = normalizeScores(results);

      expect(normalized[0].score).toBe(1.0);
      expect(normalized[1].score).toBe(1.0);
    });

    it("should handle empty array", () => {
      const normalized = normalizeScores([]);

      expect(normalized.length).toBe(0);
    });

    it("should handle single result", () => {
      const results: RankedResult<string>[] = [
        { id: "doc1", score: 100, rank: 1, data: "a" },
      ];

      const normalized = normalizeScores(results);

      expect(normalized[0].score).toBe(1.0);
    });
  });

  describe("RRF properties", () => {
    it("should give higher scores to documents ranked higher", () => {
      // Document at rank 1 vs rank 2
      const score1 = calculateRRFScore([1], DEFAULT_RRF_K);
      const score2 = calculateRRFScore([2], DEFAULT_RRF_K);

      expect(score1).toBeGreaterThan(score2);
    });

    it("should give diminishing returns for lower ranks", () => {
      // Difference between rank 1 and 2 should be larger than between 99 and 100
      const diff1 = calculateRRFScore([1], DEFAULT_RRF_K) - calculateRRFScore([2], DEFAULT_RRF_K);
      const diff2 = calculateRRFScore([99], DEFAULT_RRF_K) - calculateRRFScore([100], DEFAULT_RRF_K);

      expect(diff1).toBeGreaterThan(diff2);
    });

    it("should be symmetric (document order doesn't matter)", () => {
      const vectorResults: RankedResult<string>[] = [
        { id: "doc1", score: 0.9, rank: 1, data: "a" },
      ];

      const bm25Results: RankedResult<string>[] = [
        { id: "doc1", score: 10, rank: 2, data: "a" },
      ];

      // Order of methods shouldn't matter
      const fused1 = fuseRankings({ v: vectorResults, b: bm25Results });
      const fused2 = fuseRankings({ b: bm25Results, v: vectorResults });

      expect(fused1[0].fusedScore).toBeCloseTo(fused2[0].fusedScore, 4);
    });
  });

  describe("edge cases", () => {
    it("should handle very large ranks", () => {
      const results: RankedResult<string>[] = [
        { id: "doc1", score: 1.0, rank: 10000, data: "a" },
      ];

      const fused = fuseRankings({ r: results });

      expect(fused.length).toBe(1);
      expect(fused[0].fusedScore).toBeGreaterThan(0);
    });

    it("should handle many methods", () => {
      const results: RankedResult<string>[] = [
        { id: "doc1", score: 1.0, rank: 1, data: "a" },
      ];

      const fused = fuseRankings({
        m1: results,
        m2: results,
        m3: results,
        m4: results,
        m5: results,
      });

      expect(fused.length).toBe(1);
      // Should have score from all 5 methods
      expect(fused[0].rankings).toHaveLength(5);
    });

    it("should handle documents with same rank in different methods", () => {
      const results1: RankedResult<string>[] = [
        { id: "doc1", score: 1.0, rank: 1, data: "a" },
        { id: "doc2", score: 0.9, rank: 1, data: "b" }, // Same rank!
      ];

      const results2: RankedResult<string>[] = [
        { id: "doc1", score: 1.0, rank: 2, data: "a" },
        { id: "doc2", score: 0.9, rank: 1, data: "b" },
      ];

      const fused = fuseRankings({ r1: results1, r2: results2 });

      // Both documents should be present
      expect(fused.length).toBe(2);
    });
  });
});
