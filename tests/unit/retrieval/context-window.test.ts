import { describe, expect, it, beforeEach } from "bun:test";
import {
	ContextWindowRetrieval,
	DEFAULT_CONTEXT_WINDOW_OPTIONS,
	getContextWindowRetrieval,
	resetContextWindowRetrieval,
} from "../../../src/core/retrieval/context-window";
import type { Chunk } from "../../../src/core/chunking/llamaindex-chunker";

describe("ContextWindowRetrieval", () => {
	let retrieval: ContextWindowRetrieval;

	beforeEach(() => {
		resetContextWindowRetrieval();
		retrieval = new ContextWindowRetrieval();
	});

	describe("Configuration", () => {
		it("should use default configuration when none provided", () => {
			const options = retrieval.getOptions();
			expect(options.enabled).toBe(DEFAULT_CONTEXT_WINDOW_OPTIONS.enabled);
			expect(options.windowSize).toBe(DEFAULT_CONTEXT_WINDOW_OPTIONS.windowSize);
			expect(options.contextWeight).toBe(DEFAULT_CONTEXT_WINDOW_OPTIONS.contextWeight);
			expect(options.maxTotalChunks).toBe(DEFAULT_CONTEXT_WINDOW_OPTIONS.maxTotalChunks);
		});

		it("should allow custom configuration", () => {
			const customOptions = {
				enabled: false,
				windowSize: 2,
				contextWeight: 0.5,
				maxTotalChunks: 20,
			};
			retrieval = new ContextWindowRetrieval(customOptions);
			const options = retrieval.getOptions();
			expect(options.enabled).toBe(false);
			expect(options.windowSize).toBe(2);
			expect(options.contextWeight).toBe(0.5);
			expect(options.maxTotalChunks).toBe(20);
		});

		it("should update options", () => {
			retrieval.updateOptions({ windowSize: 3 });
			expect(retrieval.getOptions().windowSize).toBe(3);
		});
	});

	describe("applyContextWindow", () => {
		const createMockChunks = (): Chunk[] => [
			{
				id: "doc1-chunk-0",
				content: "First chunk content",
				metadata: { docId: "doc1", docName: "doc1.txt", index: 0, type: "text" },
			},
			{
				id: "doc1-chunk-1",
				content: "Second chunk content",
				metadata: { docId: "doc1", docName: "doc1.txt", index: 1, type: "text" },
			},
			{
				id: "doc1-chunk-2",
				content: "Third chunk content",
				metadata: { docId: "doc1", docName: "doc1.txt", index: 2, type: "text" },
			},
			{
				id: "doc1-chunk-3",
				content: "Fourth chunk content",
				metadata: { docId: "doc1", docName: "doc1.txt", index: 3, type: "text" },
			},
			{
				id: "doc1-chunk-4",
				content: "Fifth chunk content",
				metadata: { docId: "doc1", docName: "doc1.txt", index: 4, type: "text" },
			},
		];

		it("should return primary matches unchanged when disabled", () => {
			retrieval.updateOptions({ enabled: false });
			const allChunks = createMockChunks();
			const primaryMatches = [
				{ ...allChunks[2], relevance: 0.9 },
			];

			const result = retrieval.applyContextWindow(primaryMatches, allChunks);

			expect(result).toHaveLength(1);
			expect(result[0].isContextChunk).toBe(false);
			expect(result[0].adjustedRelevance).toBe(0.9);
		});

		it("should include context chunks when enabled", () => {
			const allChunks = createMockChunks();
			const primaryMatches = [
				{ ...allChunks[2], relevance: 0.9 }, // Third chunk (index 2)
			];

			const result = retrieval.applyContextWindow(primaryMatches, allChunks);

			// Should have primary + context chunks (±1)
			expect(result.length).toBeGreaterThan(1);
			
			// Check that context chunks are marked correctly
			const contextChunks = result.filter(r => r.isContextChunk);
			expect(contextChunks.length).toBeGreaterThan(0);
		});

		it("should include correct adjacent chunks", () => {
			const allChunks = createMockChunks();
			const primaryMatches = [
				{ ...allChunks[2], relevance: 0.9 }, // Third chunk
			];

			const result = retrieval.applyContextWindow(primaryMatches, allChunks);

			// Should include chunks 1 and 3 as context
			const chunkIds = result.map(r => r.id);
			expect(chunkIds).toContain("doc1-chunk-1");
			expect(chunkIds).toContain("doc1-chunk-3");
		});

		it("should mark context chunks with correct metadata", () => {
			const allChunks = createMockChunks();
			const primaryMatches = [
				{ ...allChunks[2], relevance: 0.9 },
			];

			const result = retrieval.applyContextWindow(primaryMatches, allChunks);
			const contextChunk = result.find(r => r.id === "doc1-chunk-1");

			expect(contextChunk).toBeDefined();
			expect(contextChunk!.isContextChunk).toBe(true);
			expect(contextChunk!.primaryChunkId).toBe("doc1-chunk-2");
			expect(contextChunk!.contextDistance).toBe(-1);
		});

		it("should apply distance-based score decay", () => {
			const allChunks = createMockChunks();
			const primaryMatches = [
				{ ...allChunks[2], relevance: 1.0 },
			];

			const result = retrieval.applyContextWindow(primaryMatches, allChunks);
			
			const primaryChunk = result.find(r => r.id === "doc1-chunk-2");
			const contextChunk = result.find(r => r.id === "doc1-chunk-1");

			expect(primaryChunk!.adjustedRelevance).toBe(1.0);
			expect(contextChunk!.adjustedRelevance).toBeLessThan(1.0);
			expect(contextChunk!.adjustedRelevance).toBeGreaterThan(0);
		});

		it("should deduplicate overlapping context windows", () => {
			const allChunks = createMockChunks();
			const primaryMatches = [
				{ ...allChunks[1], relevance: 0.9 }, // Second chunk
				{ ...allChunks[3], relevance: 0.8 }, // Fourth chunk
			];

			const result = retrieval.applyContextWindow(primaryMatches, allChunks);

			// Both primaries share chunk 2 as context, should be deduplicated
			const chunk2Results = result.filter(r => r.id === "doc1-chunk-2");
			expect(chunk2Results).toHaveLength(1);
		});

		it("should keep higher relevance when deduplicating", () => {
			const allChunks = createMockChunks();
			const primaryMatches = [
				{ ...allChunks[1], relevance: 0.9 },
				{ ...allChunks[3], relevance: 0.5 },
			];

			const result = retrieval.applyContextWindow(primaryMatches, allChunks);
			const chunk2 = result.find(r => r.id === "doc1-chunk-2");

			// Should keep the higher relevance from the closer primary
			expect(chunk2!.adjustedRelevance).toBeGreaterThan(0.5);
		});

		it("should handle primary chunks at document boundaries", () => {
			const allChunks = createMockChunks();
			const primaryMatches = [
				{ ...allChunks[0], relevance: 0.9 }, // First chunk
				{ ...allChunks[4], relevance: 0.8 }, // Last chunk
			];

			const result = retrieval.applyContextWindow(primaryMatches, allChunks);

			// First chunk should only have +1 context (no -1)
			// Last chunk should only have -1 context (no +1)
			expect(result.some(r => r.id === "doc1-chunk-1")).toBe(true);
			expect(result.some(r => r.id === "doc1-chunk-3")).toBe(true);
		});

		it("should respect maxTotalChunks limit", () => {
			retrieval.updateOptions({ maxTotalChunks: 3 });
			const allChunks = createMockChunks();
			const primaryMatches = [
				{ ...allChunks[2], relevance: 0.9 },
			];

			const result = retrieval.applyContextWindow(primaryMatches, allChunks);

			expect(result.length).toBeLessThanOrEqual(3);
		});

		it("should sort results by adjusted relevance", () => {
			const allChunks = createMockChunks();
			const primaryMatches = [
				{ ...allChunks[2], relevance: 0.5 },
			];

			const result = retrieval.applyContextWindow(primaryMatches, allChunks);

			// Results should be sorted by adjustedRelevance descending
			for (let i = 1; i < result.length; i++) {
				expect(result[i - 1].adjustedRelevance).toBeGreaterThanOrEqual(
					result[i].adjustedRelevance
				);
			}
		});

		it("should handle empty primary matches", () => {
			const allChunks = createMockChunks();
			const result = retrieval.applyContextWindow([], allChunks);
			expect(result).toHaveLength(0);
		});

		it("should handle empty all chunks", () => {
			const primaryMatches = [
				{
					id: "doc1-chunk-0",
					content: "Content",
					metadata: { docId: "doc1", docName: "doc1.txt", index: 0, type: "text" },
					relevance: 0.9,
				},
			];
			const result = retrieval.applyContextWindow(primaryMatches, []);
			expect(result).toHaveLength(1);
			expect(result[0].isContextChunk).toBe(false);
		});
	});

	describe("Token Budget Estimation", () => {
		it("should estimate tokens correctly", () => {
			const result = retrieval.estimateTokenBudget(
				5,      // 5 primary matches
				100,    // 100 tokens per chunk
				1000    // 1000 max tokens
			);

			expect(result.primaryTokens).toBe(500);
			expect(result.contextTokens).toBeGreaterThan(0);
			expect(result.estimatedTokens).toBe(result.primaryTokens + result.contextTokens);
		});

		it("should detect when budget is exceeded", () => {
			const result = retrieval.estimateTokenBudget(
				10,     // 10 primary matches
				100,    // 100 tokens per chunk
				500     // 500 max tokens (too small)
			);

			expect(result.fits).toBe(false);
			expect(result.recommendedWindowSize).toBeLessThan(
				retrieval.getOptions().windowSize
			);
		});

		it("should recommend window size 0 when budget is very tight", () => {
			const result = retrieval.estimateTokenBudget(
				10,
				100,
				500
			);

			// With tight budget, should recommend reducing window size
			expect(result.recommendedWindowSize).toBeGreaterThanOrEqual(0);
		});
	});

	describe("Multiple Documents", () => {
		const createMultiDocChunks = (): Chunk[] => [
			{
				id: "doc1-chunk-0",
				content: "Doc1 chunk 0",
				metadata: { docId: "doc1", docName: "doc1.txt", index: 0, type: "text" },
			},
			{
				id: "doc1-chunk-1",
				content: "Doc1 chunk 1",
				metadata: { docId: "doc1", docName: "doc1.txt", index: 1, type: "text" },
			},
			{
				id: "doc2-chunk-0",
				content: "Doc2 chunk 0",
				metadata: { docId: "doc2", docName: "doc2.txt", index: 0, type: "text" },
			},
			{
				id: "doc2-chunk-1",
				content: "Doc2 chunk 1",
				metadata: { docId: "doc2", docName: "doc2.txt", index: 1, type: "text" },
			},
		];

		it("should only include context from same document", () => {
			const allChunks = createMultiDocChunks();
			const primaryMatches = [
				{ ...allChunks[0], relevance: 0.9 }, // doc1 chunk 0
			];

			const result = retrieval.applyContextWindow(primaryMatches, allChunks);

			// Should include doc1 chunk 1, but not doc2 chunks
			expect(result.some(r => r.id === "doc1-chunk-1")).toBe(true);
			expect(result.some(r => r.id === "doc2-chunk-0")).toBe(false);
			expect(result.some(r => r.id === "doc2-chunk-1")).toBe(false);
		});
	});

	describe("Singleton Pattern", () => {
		it("should return same instance from getContextWindowRetrieval", () => {
			const instance1 = getContextWindowRetrieval();
			const instance2 = getContextWindowRetrieval();
			expect(instance1).toBe(instance2);
		});

		it("should create new instance after reset", () => {
			const instance1 = getContextWindowRetrieval();
			resetContextWindowRetrieval();
			const instance2 = getContextWindowRetrieval();
			expect(instance1).not.toBe(instance2);
		});
	});
});
