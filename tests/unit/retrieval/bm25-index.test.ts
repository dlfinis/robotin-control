/**
 * Unit tests for BM25 Index
 */

import { describe, it, expect, beforeEach } from "bun:test";
import {
  BM25Index,
  type BM25Document,
  type BM25Parameters,
  DEFAULT_BM25_PARAMS,
} from "@/core/retrieval/bm25-index";

describe("BM25Index", () => {
  let index: BM25Index;

  beforeEach(() => {
    index = new BM25Index();
  });

  describe("basic indexing", () => {
    it("should add a document", () => {
      const doc: BM25Document = {
        id: "doc1",
        content: "The quick brown fox jumps over the lazy dog",
      };

      index.addDocument(doc);
      index.build();

      expect(index.hasDocument("doc1")).toBe(true);
    });

    it("should add multiple documents", () => {
      const docs: BM25Document[] = [
        { id: "doc1", content: "The quick brown fox" },
        { id: "doc2", content: "The lazy dog sleeps" },
        { id: "doc3", content: "The cat meows loudly" },
      ];

      index.addDocuments(docs);
      index.build();

      expect(index.getDocumentIds()).toHaveLength(3);
    });

    it("should throw when adding document after build", () => {
      const doc: BM25Document = { id: "doc1", content: "Test content" };
      index.addDocument(doc);
      index.build();

      expect(() => {
        index.addDocument({ id: "doc2", content: "More content" });
      }).toThrow("Cannot add documents after index is built");
    });
  });

  describe("search", () => {
    beforeEach(() => {
      const docs: BM25Document[] = [
        {
          id: "doc1",
          content: "The quick brown fox jumps over the lazy dog",
          metadata: { topic: "animals" },
        },
        {
          id: "doc2",
          content: "Machine learning is a subset of artificial intelligence",
          metadata: { topic: "technology" },
        },
        {
          id: "doc3",
          content: "The fox and the hound are friends",
          metadata: { topic: "animals" },
        },
        {
          id: "doc4",
          content: "Deep learning uses neural networks for machine learning tasks",
          metadata: { topic: "technology" },
        },
      ];

      index.addDocuments(docs);
      index.build();
    });

    it("should return results for a query", () => {
      const results = index.search("fox", 10);

      expect(results.length).toBeGreaterThan(0);
      // Either doc1 or doc3 could be first (both contain "fox")
      expect(["doc1", "doc3"]).toContain(results[0].documentId);
    });

    it("should rank by relevance", () => {
      const results = index.search("machine learning", 10);

      expect(results.length).toBe(2);
      // doc2 mentions both terms, should be higher
      expect(results[0].documentId).toBe("doc2");
      expect(results[1].documentId).toBe("doc4");
    });

    it("should respect limit parameter", () => {
      const results = index.search("learning", 2);

      // Should return at most 2 results (docs 2 and 4 contain "learning")
      expect(results.length).toBeLessThanOrEqual(2);
    });

    it("should return empty results for unknown terms", () => {
      const results = index.search("xyzabc123", 10);

      expect(results.length).toBe(0);
    });

    it("should include content in results", () => {
      const results = index.search("fox", 10);

      expect(results[0].content).toBeDefined();
      expect(results[0].content).toContain("fox");
    });

    it("should include metadata in results", () => {
      const results = index.search("fox", 10);

      expect(results[0].metadata).toBeDefined();
      expect(results[0].metadata?.topic).toBe("animals");
    });

    it("should handle empty query", () => {
      const results = index.search("", 10);

      expect(results.length).toBe(0);
    });

    it("should handle queries with only stop words", () => {
      const results = index.search("the and", 10);

      // Stop words should be filtered out
      expect(results.length).toBe(0);
    });
  });

  describe("scoring", () => {
    it("should give higher scores to documents with more term frequency", () => {
      const docs: BM25Document[] = [
        { id: "doc1", content: "fox" },
        { id: "doc2", content: "fox fox fox" },
      ];

      index.addDocuments(docs);
      index.build();

      const results = index.search("fox", 10);

      expect(results[0].documentId).toBe("doc2");
      expect(results[0].score).toBeGreaterThan(results[1].score);
    });

    it("should handle IDF properly (rare terms score higher)", () => {
      const docs: BM25Document[] = [
        { id: "doc1", content: "common common common" },
        { id: "doc2", content: "common rare" },
        { id: "doc3", content: "common rare" },
        { id: "doc4", content: "common rare" },
      ];

      index.addDocuments(docs);
      index.build();

      const results = index.search("rare", 10);

      // All docs with "rare" should have same score (same TF, same IDF)
      expect(results.length).toBe(3);
    });
  });

  describe("BM25 parameters", () => {
    it("should use custom k1 parameter", () => {
      const customIndex = new BM25Index({ k1: 2.0, b: 0.75 });
      const docs: BM25Document[] = [
        { id: "doc1", content: "term term term" },
        { id: "doc2", content: "term" },
      ];

      customIndex.addDocuments(docs);
      customIndex.build();

      const results = customIndex.search("term", 10);
      expect(results.length).toBe(2);
    });

    it("should use custom b parameter", () => {
      const customIndex = new BM25Index({ k1: 1.5, b: 0.5 });
      const docs: BM25Document[] = [{ id: "doc1", content: "test content" }];

      customIndex.addDocument(docs[0]);
      customIndex.build();

      const results = customIndex.search("test", 10);
      expect(results.length).toBe(1);
    });
  });

  describe("serialization", () => {
    it("should serialize and deserialize index", () => {
      const docs: BM25Document[] = [
        { id: "doc1", content: "The quick brown fox" },
        { id: "doc2", content: "The lazy dog" },
      ];

      index.addDocuments(docs);
      index.build();

      const serialized = index.serialize();
      expect(typeof serialized).toBe("string");

      const newIndex = new BM25Index();
      newIndex.deserialize(serialized);

      expect(newIndex.hasDocument("doc1")).toBe(true);
      expect(newIndex.hasDocument("doc2")).toBe(true);

      const results = newIndex.search("fox", 10);
      expect(results.length).toBe(1);
      expect(results[0].documentId).toBe("doc1");
    });
  });

  describe("statistics", () => {
    it("should return correct statistics", () => {
      const docs: BM25Document[] = [
        { id: "doc1", content: "The quick brown fox" },
        { id: "doc2", content: "The lazy dog sleeps" },
      ];

      index.addDocuments(docs);
      index.build();

      const stats = index.getStats();

      expect(stats.documentCount).toBe(2);
      expect(stats.avgDocumentLength).toBeGreaterThan(0);
      expect(stats.totalTerms).toBeGreaterThan(0);
      expect(stats.indexSizeBytes).toBeGreaterThan(0);
    });

    it("should handle empty index stats", () => {
      index.build();

      const stats = index.getStats();

      expect(stats.documentCount).toBe(0);
      expect(stats.avgDocumentLength).toBe(0);
      expect(stats.totalTerms).toBe(0);
    });
  });

  describe("document access", () => {
    beforeEach(() => {
      index.addDocument({ id: "doc1", content: "Test content", metadata: { foo: "bar" } });
      index.build();
    });

    it("should get document by ID", () => {
      const doc = index.getDocument("doc1");

      expect(doc).toBeDefined();
      expect(doc?.id).toBe("doc1");
      expect(doc?.content).toBe("Test content");
      expect(doc?.metadata?.foo).toBe("bar");
    });

    it("should return undefined for unknown document", () => {
      const doc = index.getDocument("unknown");

      expect(doc).toBeUndefined();
    });

    it("should check if document exists", () => {
      expect(index.hasDocument("doc1")).toBe(true);
      expect(index.hasDocument("unknown")).toBe(false);
    });

    it("should return all document IDs", () => {
      const ids = index.getDocumentIds();

      expect(ids).toContain("doc1");
      expect(ids).toHaveLength(1);
    });
  });

  describe("clear", () => {
    it("should clear all data", () => {
      index.addDocument({ id: "doc1", content: "Test" });
      index.build();

      index.clear();

      expect(index.hasDocument("doc1")).toBe(false);
      expect(index.getDocumentIds()).toHaveLength(0);
    });
  });

  describe("tokenization", () => {
    it("should handle case insensitivity", () => {
      index.addDocument({ id: "doc1", content: "FOX Fox fox" });
      index.build();

      const results1 = index.search("fox", 10);
      const results2 = index.search("FOX", 10);

      expect(results1.length).toBe(1);
      expect(results2.length).toBe(1);
      expect(results1[0].documentId).toBe(results2[0].documentId);
    });

    it("should remove punctuation", () => {
      index.addDocument({ id: "doc1", content: "Hello, world! How are you?" });
      index.build();

      const results = index.search("hello", 10);

      expect(results.length).toBe(1);
    });

    it("should filter stop words", () => {
      index.addDocument({ id: "doc1", content: "the and of in on" });
      index.build();

      // All words are stop words, should not find anything
      const results = index.search("the and", 10);

      expect(results.length).toBe(0);
    });
  });

  describe("edge cases", () => {
    it("should handle very long documents", () => {
      const longContent = "word ".repeat(10000);
      index.addDocument({ id: "doc1", content: longContent });
      index.build();

      const results = index.search("word", 10);

      expect(results.length).toBe(1);
    });

    it("should handle documents with special characters", () => {
      index.addDocument({ id: "doc1", content: "Test @#$%^&*() content" });
      index.build();

      const results = index.search("test", 10);

      expect(results.length).toBe(1);
    });

    it("should handle documents with numbers", () => {
      index.addDocument({ id: "doc1", content: "Version 2.0 release 2024" });
      index.build();

      const results = index.search("2024", 10);

      expect(results.length).toBe(1);
    });

    it("should handle empty documents", () => {
      index.addDocument({ id: "doc1", content: "" });
      index.build();

      const results = index.search("test", 10);

      expect(results.length).toBe(0);
    });

    it("should handle documents with only whitespace", () => {
      index.addDocument({ id: "doc1", content: "   \n\n   " });
      index.build();

      const results = index.search("test", 10);

      expect(results.length).toBe(0);
    });
  });
});
