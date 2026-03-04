/**
 * Simple Indexing Validation Test
 * 
 * This test validates that the indexing pipeline works correctly
 * using the proper ingestion service directly (no API server needed).
 * 
 * Run: INCLUDE_VALIDATION=true bun test tests/validation/simple-indexing
 */

import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { skipValidation } from "../utils/test-config";
import {
  ingestDocumentDirect,
  checkDocumentStatus,
  getDocumentChunks,
  createTestProjectDirect,
  deleteTestProjectDirect,
  cleanupIngestionService,
} from "../utils/ingestion-helper";

// Test content generators
function generateTopicContent(topic: string, details: string): string {
  return `
# ${topic}

This document contains information about ${topic}.

## Overview

${topic} is an important concept in software development. ${details}

## Key Features

- Feature 1: Primary functionality of ${topic}
- Feature 2: Secondary capabilities and integrations
- Feature 3: Advanced use cases and optimizations

## Implementation Details

When implementing ${topic}, consider the following:

1. Architecture patterns and best practices
2. Performance implications and optimization strategies
3. Security considerations and access controls
4. Integration with existing systems

## Examples

Here are some practical examples of ${topic} in action:

Example 1: Basic usage scenario
Example 2: Advanced configuration
Example 3: Integration patterns

## Conclusion

${topic} provides significant value when properly implemented and maintained.
Understanding the core concepts is essential for effective utilization.
`;
}

describe.skipIf(skipValidation())("Simple Indexing Validation", () => {
  
  let projectId: string;
  
  beforeAll(async () => {
    console.log("\n📦 Setting up simple indexing test...\n");
    const project = await createTestProjectDirect(`Simple Indexing Test ${Date.now()}`);
    projectId = project.id;
    console.log(`✅ Created project: ${projectId}\n`);
  }, 30000);
  
  afterAll(async () => {
    console.log("\n🧹 Cleaning up...");
    await deleteTestProjectDirect(projectId);
    await cleanupIngestionService();
    console.log("✅ Cleanup complete\n");
  }, 30000);
  
  describe("Document Ingestion", () => {
    
    it("should ingest a document and create chunks", async () => {
      // Generate test content about a topic
      const content = generateTopicContent(
        "API Design",
        "API design is crucial for building scalable and maintainable software systems."
      );
      
      console.log("📄 Ingesting document...");
      
      // Use the proper ingestion method
      const result = await ingestDocumentDirect(
        projectId,
        "api-design-guide.txt",
        content,
        "txt"
      );
      
      console.log(`\n✅ Document ingested:`);
      console.log(`   ID: ${result.id}`);
      console.log(`   Status: ${result.status}`);
      console.log(`   Chunks: ${result.chunkCount}`);
      
      // Verify document was indexed
      expect(result.status).toBe("indexed");
      expect(result.chunkCount).toBeGreaterThan(0);
      
      // Double-check by querying the metadata store
      const status = await checkDocumentStatus(result.id);
      console.log(`\n📊 Verification:`);
      console.log(`   Indexed: ${status.indexed}`);
      console.log(`   Status: ${status.status}`);
      console.log(`   Chunk count: ${status.chunkCount}`);
      
      expect(status.indexed).toBe(true);
      expect(status.chunkCount).toBe(result.chunkCount);
      
    }, 60000);
    
    it("should retrieve chunks for an ingested document", async () => {
      // First ingest a document
      const content = `
# Authentication Guide

This guide covers authentication methods for the API.

## JWT Tokens

JSON Web Tokens are the primary authentication method.

## API Keys

API keys can be used for service-to-service communication.

## OAuth 2.0

OAuth 2.0 is supported for third-party integrations.
`;
      
      const result = await ingestDocumentDirect(
        projectId,
        "auth-guide.txt",
        content,
        "txt"
      );
      
      expect(result.status).toBe("indexed");
      
      // Retrieve chunks
      const chunks = await getDocumentChunks(result.id);
      
      console.log(`\n📚 Retrieved ${chunks.length} chunks:`);
      
      for (let i = 0; i < Math.min(3, chunks.length); i++) {
        const chunk = chunks[i];
        console.log(`\n   Chunk ${i + 1}:`);
        console.log(`   ID: ${chunk.id}`);
        console.log(`   Position: ${chunk.positionStart}-${chunk.positionEnd}`);
        console.log(`   Content preview: ${chunk.content.substring(0, 80)}...`);
      }
      
      if (chunks.length > 3) {
        console.log(`   ... and ${chunks.length - 3} more chunks`);
      }
      
      expect(chunks.length).toBeGreaterThan(0);
      expect(chunks[0].content).toBeDefined();
      expect(chunks[0].content.length).toBeGreaterThan(0);
      
    }, 60000);
    
    it("should ingest multiple documents in the same project", async () => {
      const documents = [
        {
          name: "intro.txt",
          content: "Introduction to the system architecture and design principles.",
        },
        {
          name: "setup.txt",
          content: "Setup instructions for development environment and dependencies.",
        },
        {
          name: "deployment.txt",
          content: "Deployment guide for production environments with best practices.",
        },
      ];
      
      console.log("\n📄 Ingesting multiple documents...");
      
      const results = [];
      for (const doc of documents) {
        const result = await ingestDocumentDirect(
          projectId,
          doc.name,
          doc.content,
          "txt"
        );
        results.push(result);
        console.log(`   ✅ ${doc.name}: ${result.chunkCount} chunks`);
      }
      
      // Verify all documents were indexed
      for (const result of results) {
        expect(result.status).toBe("indexed");
        expect(result.chunkCount).toBeGreaterThan(0);
      }
      
      console.log(`\n✅ All ${results.length} documents indexed successfully`);
      
    }, 120000);
    
  });
  
  describe("Indexing Performance", () => {
    
    it("should index documents within reasonable time", async () => {
      const content = generateTopicContent(
        "Performance Testing",
        "Performance testing ensures systems can handle expected load."
      );
      
      const startTime = Date.now();
      
      const result = await ingestDocumentDirect(
        projectId,
        "performance-test.txt",
        content,
        "txt"
      );
      
      const duration = Date.now() - startTime;
      
      console.log(`\n⏱️  Indexing performance:`);
      console.log(`   Duration: ${duration}ms`);
      console.log(`   Chunks: ${result.chunkCount}`);
      console.log(`   Time per chunk: ${(duration / result.chunkCount).toFixed(1)}ms`);
      
      // Should complete within 30 seconds
      expect(duration).toBeLessThan(30000);
      expect(result.status).toBe("indexed");
      
    }, 60000);
    
  });
  
});

/**
 * Manual runner
 * Usage: bun run tests/validation/simple-indexing.test.ts
 */
if (import.meta.main) {
  console.log("🚀 Running simple indexing validation...\n");
  console.log("Set INCLUDE_VALIDATION=true to run full test suite\n");
  
  const quickTest = async () => {
    console.log("📦 Creating test project...");
    const project = await createTestProjectDirect(`Manual Test ${Date.now()}`);
    console.log(`✅ Project: ${project.id}\n`);
    
    console.log("📄 Ingesting document...");
    const content = generateTopicContent(
      "Manual Testing",
      "This is a manual test of the ingestion pipeline."
    );
    
    const result = await ingestDocumentDirect(
      project.id,
      "manual-test.txt",
      content,
      "txt"
    );
    
    console.log(`\n✅ Result:`);
    console.log(`   ID: ${result.id}`);
    console.log(`   Status: ${result.status}`);
    console.log(`   Chunks: ${result.chunkCount}`);
    
    // Cleanup
    await deleteTestProjectDirect(project.id);
    await cleanupIngestionService();
    console.log("\n✅ Test complete\n");
  };
  
  quickTest().catch(console.error);
}
