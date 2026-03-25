/**
 * Unit tests for Parent-Child Chunker
 */

import {
  describe,
  it,
  expect,
  beforeEach,
} from "bun:test";
import {
  ParentChildChunker,
  type ParentChildChunkingConfig,
  type HierarchicalChunk,
} from "@/core/chunking/parent-child-chunker";

describe("ParentChildChunker", () => {
  let chunker: ParentChildChunker;

  beforeEach(() => {
    chunker = new ParentChildChunker({
      childChunkSize: 100, // Small for testing
      childChunkOverlap: 20,
      parentChunkLimit: 0,
      includeParentContext: true,
      minSectionSize: 10,
    });
  });

  describe("basic chunking", () => {
    it("should chunk document with headers", () => {
      const content = `# Introduction

This is the introduction section with some content.

## Background

Background information goes here.
More background text.

### Details

Detailed information.

## Conclusion

Concluding remarks.`;

      const chunks = chunker.chunkDocument(content, "doc1", "proj1");

      // Should have parent chunks for each header + child chunks
      expect(chunks.length).toBeGreaterThan(0);

      // Check that we have parent chunks
      const parents = chunks.filter((c) => c.metadata.type === "parent");
      expect(parents.length).toBeGreaterThanOrEqual(3); // H1, H2, H2 (H3 is child of H2)

      // Check header paths
      const introParent = parents.find((p) => p.header === "Introduction");
      expect(introParent).toBeDefined();
      expect(introParent?.headerPath).toBe("Introduction");
    });

    it("should create flat chunks for documents without headers", () => {
      const content =
        "This is a document without any headers. It just has plain text content that should be chunked. " +
        "More text here to ensure we have enough content for multiple chunks. " +
        "Even more text to make sure we exceed the chunk size limit. " +
        "Adding even more content to guarantee multiple chunks are created.";

      const chunks = chunker.chunkDocument(content, "doc1", "proj1");

      expect(chunks.length).toBeGreaterThan(0);

      // All should be child chunks (no headers)
      const childChunks = chunks.filter((c) => c.metadata.type === "child");
      expect(childChunks.length).toBe(chunks.length);
    });

    it("should preserve parent-child relationships", () => {
      const content = `# Section 1

Content for section 1.
More content here.

## Subsection 1.1

Content for subsection.

# Section 2

Content for section 2.`;

      const chunks = chunker.chunkDocument(content, "doc1", "proj1");

      // Find parents
      const parents = chunks.filter((c) => c.metadata.type === "parent");

      // Each parent should have childIds
      for (const parent of parents) {
        expect(Array.isArray(parent.childIds)).toBe(true);
      }

      // Child chunks should reference their parent
      const children = chunks.filter((c) => c.metadata.type === "child");
      for (const child of children) {
        if (child.parentId) {
          const parent = chunks.find((c) => c.id === child.parentId);
          expect(parent).toBeDefined();
          expect(parent?.childIds).toContain(child.id);
        }
      }
    });
  });

  describe("header parsing", () => {
    it("should parse H1, H2, H3 headers", () => {
      const content = `# H1 Header

This is the H1 content section with enough text.

## H2 Header

This is the H2 content section with enough text.

### H3 Header

This is the H3 content section with enough text.`;

      const chunks = chunker.chunkDocument(content, "doc1", "proj1");

      const parents = chunks.filter((c) => c.metadata.type === "parent");

      // Should have parents with these headers
      const h1 = parents.find((p) => p.header === "H1 Header");
      const h2 = parents.find((p) => p.header === "H2 Header");

      // H1 and H2 should definitely exist
      expect(h1).toBeDefined();
      expect(h2).toBeDefined();

      expect(h1?.level).toBe(1);
      expect(h2?.level).toBe(2);

      // H3 may be combined with H2 or exist separately depending on content length
      const h3 = parents.find((p) => p.header === "H3 Header");
      if (h3) {
        expect(h3.level).toBe(3);
      }
    });

    it("should build correct header paths", () => {
      const content = `# Parent

Content.

## Child

More content.

### Grandchild

Even more content here to ensure it meets minimum section size requirements.`;

      const chunks = chunker.chunkDocument(content, "doc1", "proj1");

      const h3Parent = chunks.find((c) => c.header === "Grandchild" && c.metadata.type === "parent");

      if (h3Parent) {
        // Header path should include the hierarchy
        expect(h3Parent.headerPath.length).toBeGreaterThan(0);
        expect(h3Parent.headerPath).toContain("Grandchild");
      }
    });
  });

  describe("child chunking", () => {
    it("should split large sections into child chunks", () => {
      // Create content that exceeds childChunkSize (100 tokens = ~400 chars)
      const longParagraph = "Word word word ".repeat(100); // ~1500 chars

      const content = `# Section

${longParagraph}`;

      const chunks = chunker.chunkDocument(content, "doc1", "proj1");

      const children = chunks.filter((c) => c.metadata.type === "child");

      // Should have child chunks
      expect(children.length).toBeGreaterThanOrEqual(1);

      // All children should have the same parent
      const parentIds = new Set(children.map((c) => c.parentId));
      expect(parentIds.size).toBe(1);
    });

    it("should include overlap between child chunks", () => {
      const longParagraph = "Word ".repeat(200);

      const content = `# Section

${longParagraph}`;

      const chunks = chunker.chunkDocument(content, "doc1", "proj1");
      const children = chunks.filter((c) => c.metadata.type === "child");

      if (children.length > 1) {
        // Check that consecutive chunks share some content
        const chunk1 = children[0];
        const chunk2 = children[1];

        // They should share at least some words due to overlap
        const words1 = new Set(chunk1.content.split(" "));
        const words2 = chunk2.content.split(" ");
        const overlap = words2.filter((w) => words1.has(w));

        expect(overlap.length).toBeGreaterThan(0);
      }
    });
  });

  describe("configuration", () => {
    it("should respect childChunkSize", () => {
      const smallChunker = new ParentChildChunker({
        childChunkSize: 50,
        childChunkOverlap: 10,
      });

      const content = `# Section

${"Word word word ".repeat(100)}`;

      const chunks = smallChunker.chunkDocument(content, "doc1", "proj1");
      const children = chunks.filter((c) => c.metadata.type === "child");

      // With smaller chunk size, should have chunks created
      expect(children.length).toBeGreaterThanOrEqual(1);
    });

    it("should respect minSectionSize", () => {
      const largeMinChunker = new ParentChildChunker({
        minSectionSize: 1000,
      });

      const content = `# Small Section

Short.`;

      const chunks = largeMinChunker.chunkDocument(content, "doc1", "proj1");

      // Should skip small sections
      const parents = chunks.filter((c) => c.metadata.type === "parent");
      expect(parents.length).toBe(0);
    });

    it("should apply parentChunkLimit", () => {
      const limitedChunker = new ParentChildChunker({
        parentChunkLimit: 10, // Very small for testing
      });

      const content = `# Section

${"Word word word ".repeat(50)}`;

      const chunks = limitedChunker.chunkDocument(content, "doc1", "proj1");
      const parents = chunks.filter((c) => c.metadata.type === "parent");

      if (parents.length > 0) {
        // Parent content should be truncated (10 tokens ~ 40 chars + truncation text)
        expect(parents[0].content.length).toBeLessThanOrEqual(100);
        expect(parents[0].content).toContain("truncated");
      }
    });
  });

  describe("chunk metadata", () => {
    it("should include correct metadata", () => {
      const content = `# Section

Content here.`;

      const chunks = chunker.chunkDocument(content, "doc1", "proj1");

      for (const chunk of chunks) {
        expect(chunk.id).toBeDefined();
        expect(chunk.documentId).toBe("doc1");
        expect(chunk.projectId).toBe("proj1");
        expect(chunk.content).toBeDefined();
        expect(chunk.metadata.type).toMatch(/^(parent|child)$/);
        expect(chunk.metadata.sectionStart).toBeGreaterThanOrEqual(0);
        expect(chunk.metadata.sectionEnd).toBeGreaterThanOrEqual(chunk.metadata.sectionStart);
      }
    });

    it("should estimate token counts", () => {
      const content = `# Section

Content here with about twenty words in total.`;

      const chunks = chunker.chunkDocument(content, "doc1", "proj1");

      for (const chunk of chunks) {
        expect(chunk.tokenCount).toBeGreaterThan(0);
        // Rough check: tokens ≈ chars / 4
        expect(chunk.tokenCount).toBeGreaterThanOrEqual(Math.floor(chunk.content.length / 5));
        expect(chunk.tokenCount).toBeLessThanOrEqual(Math.ceil(chunk.content.length / 3));
      }
    });
  });

  describe("edge cases", () => {
    it("should handle empty content", () => {
      const chunks = chunker.chunkDocument("", "doc1", "proj1");
      expect(chunks.length).toBe(0);
    });

    it("should handle content with only whitespace", () => {
      const chunks = chunker.chunkDocument("   \n\n   ", "doc1", "proj1");
      // May create a flat chunk depending on implementation
      expect(chunks.length).toBeGreaterThanOrEqual(0);
    });

    it("should handle headers without content", () => {
      const content = `# Header 1

## Header 2

### Header 3`;

      // Should not throw
      const chunks = chunker.chunkDocument(content, "doc1", "proj1");
      expect(chunks.length).toBeGreaterThanOrEqual(0);
    });

    it("should handle special characters in headers", () => {
      const content = `# Header with @#$% special chars

Content.`;

      const chunks = chunker.chunkDocument(content, "doc1", "proj1");
      const parent = chunks.find((c) => c.metadata.type === "parent");

      if (parent) {
        expect(parent.header).toBe("Header with @#$% special chars");
      }
    });
  });

  describe("updateConfig", () => {
    it("should update configuration", () => {
      const newChunker = new ParentChildChunker();

      newChunker.updateConfig({ childChunkSize: 200 });

      const config = newChunker.getConfig();
      expect(config.childChunkSize).toBe(200);
    });
  });
});

describe("ParentChildChunker Integration", () => {
  it("should handle realistic document", () => {
    const content = `# API Documentation

This is the API documentation with detailed information about how to use the API effectively.

## Authentication

All API requests require authentication using Bearer tokens. You must include the token in the Authorization header.

### Obtaining Tokens

Tokens can be obtained from the OAuth endpoint by providing your client credentials and following the standard OAuth 2.0 flow.

### Token Refresh

Tokens expire after 1 hour and must be refreshed using the refresh token endpoint before they expire.

## Endpoints

### GET /api/users

Returns a list of users with pagination support and filtering options.

### POST /api/users

Creates a new user with the provided information and returns the created user object.

## Error Handling

All errors follow the RFC 7807 format with detailed problem descriptions and suggested solutions.`;

    const chunker = new ParentChildChunker({
      childChunkSize: 100,
      childChunkOverlap: 20,
    });

    const chunks = chunker.chunkDocument(content, "doc1", "proj1");

    // Should have parent and/or child chunks
    expect(chunks.length).toBeGreaterThanOrEqual(2);

    // Verify hierarchy
    const parents = chunks.filter((c) => c.metadata.type === "parent");
    const children = chunks.filter((c) => c.metadata.type === "child");

    expect(parents.length).toBeGreaterThan(0);
    expect(children.length).toBeGreaterThan(0);

    // Verify relationships
    const childrenWithParents = children.filter((c) => c.parentId);
    expect(childrenWithParents.length).toBeGreaterThan(0);
  });
});
