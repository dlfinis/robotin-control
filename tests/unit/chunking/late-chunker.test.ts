import { describe, expect, it, beforeEach } from "bun:test";
import {
	LateChunker,
	DEFAULT_LATE_CHUNKING_CONFIG,
	getLateChunker,
	resetLateChunker,
} from "../../../src/core/chunking/late-chunker";
import type { Chunk } from "../../../src/core/chunking/llamaindex-chunker";

describe("LateChunker", () => {
	let chunker: LateChunker;

	beforeEach(() => {
		resetLateChunker();
		chunker = new LateChunker();
	});

	describe("Configuration", () => {
		it("should use default configuration when none provided", () => {
			const config = chunker.getConfig();
			expect(config.enabled).toBe(DEFAULT_LATE_CHUNKING_CONFIG.enabled);
			expect(config.poolingStrategy).toBe(DEFAULT_LATE_CHUNKING_CONFIG.poolingStrategy);
			expect(config.maxContextLength).toBe(DEFAULT_LATE_CHUNKING_CONFIG.maxContextLength);
		});

		it("should allow custom configuration", () => {
			const customConfig = {
				enabled: false,
				poolingStrategy: "weighted" as const,
				maxContextLength: 4096,
			};
			chunker = new LateChunker(customConfig);
			const config = chunker.getConfig();
			expect(config.enabled).toBe(false);
			expect(config.poolingStrategy).toBe("weighted");
			expect(config.maxContextLength).toBe(4096);
		});

		it("should update configuration", () => {
			chunker.updateConfig({ enabled: false });
			expect(chunker.getConfig().enabled).toBe(false);
		});
	});

	describe("applyLateChunking", () => {
		const createMockChunks = (): Chunk[] => [
			{
				id: "doc1-chunk-0",
				content: "Berlin is the capital of Germany. It has a rich history.",
				metadata: {
					docId: "doc1",
					docName: "test.txt",
					index: 0,
					type: "text",
				},
			},
			{
				id: "doc1-chunk-1",
				content: "The city has over 3.6 million inhabitants.",
				metadata: {
					docId: "doc1",
					docName: "test.txt",
					index: 1,
					type: "text",
				},
			},
		];

		const mockEmbedFn = async (text: string): Promise<number[][]> => {
			// Return deterministic mock embeddings based on text length
			const dim = 384;
			const baseValue = text.length / 100;
			return [Array(dim).fill(0).map((_, i) => Math.sin(baseValue + i * 0.1))];
		};

		it("should return chunks with embeddings when enabled", async () => {
			const chunks = createMockChunks();
			const result = await chunker.applyLateChunking(chunks, mockEmbedFn);

			expect(result).toHaveLength(2);
			expect(result[0].embedding).toBeDefined();
			expect(result[0].embedding.length).toBeGreaterThan(0);
			expect(result[1].embedding).toBeDefined();
			expect(result[1].embedding.length).toBeGreaterThan(0);
		});

		it("should return empty embeddings when disabled", async () => {
			chunker.updateConfig({ enabled: false });
			const chunks = createMockChunks();
			const result = await chunker.applyLateChunking(chunks, mockEmbedFn);

			expect(result).toHaveLength(2);
			expect(result[0].embedding).toEqual([]);
			expect(result[1].embedding).toEqual([]);
		});

		it("should handle empty chunks array", async () => {
			const result = await chunker.applyLateChunking([], mockEmbedFn);
			expect(result).toHaveLength(0);
		});

		it("should preserve chunk metadata", async () => {
			const chunks = createMockChunks();
			const result = await chunker.applyLateChunking(chunks, mockEmbedFn);

			expect(result[0].id).toBe(chunks[0].id);
			expect(result[0].content).toBe(chunks[0].content);
			expect(result[0].metadata.docId).toBe(chunks[0].metadata.docId);
		});

		it("should fallback to empty embeddings on error", async () => {
			const failingEmbedFn = async (): Promise<number[][]> => {
				throw new Error("Embedding failed");
			};
			const chunks = createMockChunks();
			const result = await chunker.applyLateChunking(chunks, failingEmbedFn);

			expect(result).toHaveLength(2);
			expect(result[0].embedding).toEqual([]);
			expect(result[1].embedding).toEqual([]);
		});
	});

	describe("Pooling Strategies", () => {
		const createMockChunks = (): Chunk[] => [
			{
				id: "doc1-chunk-0",
				content: "First sentence. Second sentence. Third sentence.",
				metadata: {
					docId: "doc1",
					docName: "test.txt",
					index: 0,
					type: "text",
				},
			},
		];

		const mockEmbedFn = async (): Promise<number[][]> => {
			const dim = 384;
			// Return different embeddings for each call
			return [
				Array(dim).fill(0).map((_, i) => i * 0.01),
				Array(dim).fill(0).map((_, i) => (i + 100) * 0.01),
				Array(dim).fill(0).map((_, i) => (i + 200) * 0.01),
			];
		};

		it("should apply mean pooling by default", async () => {
			const chunks = createMockChunks();
			const result = await chunker.applyLateChunking(chunks, mockEmbedFn);

			expect(result[0].embedding).toBeDefined();
			expect(result[0].embedding.length).toBe(384);
		});

		it("should apply first_last pooling when configured", async () => {
			chunker.updateConfig({ poolingStrategy: "first_last" });
			const chunks = createMockChunks();
			const result = await chunker.applyLateChunking(chunks, mockEmbedFn);

			expect(result[0].embedding).toBeDefined();
			expect(result[0].embedding.length).toBe(384);
		});

		it("should apply weighted pooling with valid weights", async () => {
			chunker.updateConfig({
				poolingStrategy: "weighted",
				weights: [0.5, 0.3, 0.2],
			});
			const chunks = createMockChunks();
			const result = await chunker.applyLateChunking(chunks, mockEmbedFn);

			expect(result[0].embedding).toBeDefined();
			expect(result[0].embedding.length).toBe(384);
		});

		it("should fallback to mean pooling with invalid weights", async () => {
			chunker.updateConfig({
				poolingStrategy: "weighted",
				weights: [0.5, 0.5], // Wrong length (should be 3 for 3 sentences)
			});
			const chunks = createMockChunks();
			const result = await chunker.applyLateChunking(chunks, mockEmbedFn);

			expect(result[0].embedding).toBeDefined();
			expect(result[0].embedding.length).toBe(384);
		});
	});

	describe("Document Reconstruction", () => {
		it("should reconstruct document in correct order", async () => {
			const chunks: Chunk[] = [
				{
					id: "doc1-chunk-2",
					content: "Third paragraph.",
					metadata: { docId: "doc1", docName: "test.txt", index: 2, type: "text" },
				},
				{
					id: "doc1-chunk-0",
					content: "First paragraph.",
					metadata: { docId: "doc1", docName: "test.txt", index: 0, type: "text" },
				},
				{
					id: "doc1-chunk-1",
					content: "Second paragraph.",
					metadata: { docId: "doc1", docName: "test.txt", index: 1, type: "text" },
				},
			];

			const mockEmbedFn = async (text: string): Promise<number[][]> => {
				// Verify that text is reconstructed in correct order
				expect(text).toContain("First paragraph");
				expect(text.indexOf("First")).toBeLessThan(text.indexOf("Second"));
				expect(text.indexOf("Second")).toBeLessThan(text.indexOf("Third"));
				return [Array(384).fill(0)];
			};

			await chunker.applyLateChunking(chunks, mockEmbedFn);
		});
	});

	describe("Singleton Pattern", () => {
		it("should return same instance from getLateChunker", () => {
			const instance1 = getLateChunker();
			const instance2 = getLateChunker();
			expect(instance1).toBe(instance2);
		});

		it("should create new instance after reset", () => {
			const instance1 = getLateChunker();
			resetLateChunker();
			const instance2 = getLateChunker();
			expect(instance1).not.toBe(instance2);
		});
	});
});
