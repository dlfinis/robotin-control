/**
 * Test Helpers
 * 
 * Common utilities for tests.
 * 
 * IMPORTANT: These helpers use the API endpoints and direct service calls.
 * For document indexing, use ingestTestDocument() which properly triggers
 * the ingestion pipeline via IngestionService.
 */

import { config } from "dotenv";

// Load test environment
config({ path: ".env.test" });

import { expect } from "bun:test";

/**
 * Wait for a condition to be true
 */
export async function waitFor(
  condition: () => boolean | Promise<boolean>,
  timeout: number = 5000,
  interval: number = 100
): Promise<void> {
  const startTime = Date.now();
  
  while (Date.now() - startTime < timeout) {
    if (await condition()) {
      return;
    }
    await new Promise(resolve => setTimeout(resolve, interval));
  }
  
  throw new Error(`Timeout waiting for condition after ${timeout}ms`);
}

/**
 * Create a test project
 */
export async function createTestProject(name?: string): Promise<{ id: string; name: string }> {
  const API_BASE = process.env.TEST_API_URL || "http://localhost:3456";
  
  const response = await fetch(`${API_BASE}/api/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: name || `Test Project ${Date.now()}`,
      description: "Created by test suite",
    }),
  });
  
  if (!response.ok) {
    throw new Error(`Failed to create project: ${response.statusText}`);
  }
  
  return response.json();
}

/**
 * Delete a test project
 */
export async function deleteTestProject(projectId: string): Promise<void> {
  const API_BASE = process.env.TEST_API_URL || "http://localhost:3456";
  
  const response = await fetch(`${API_BASE}/api/projects/${projectId}`, {
    method: "DELETE",
  });
  
  if (!response.ok) {
    console.warn(`Failed to delete project ${projectId}: ${response.statusText}`);
  }
}

/**
 * Upload a test document via API
 * 
 * NOTE: This only uploads the document. For indexing, use ingestTestDocument()
 * which properly triggers the ingestion pipeline.
 */
export async function uploadTestDocument(
  projectId: string,
  filename: string,
  content: string
): Promise<{ id: string; name: string; status: string }> {
  const API_BASE = process.env.TEST_API_URL || "http://localhost:3456";
  
  const blob = new Blob([content], { type: "text/plain" });
  const formData = new FormData();
  formData.append("file", blob, filename);
  
  const response = await fetch(`${API_BASE}/api/projects/${projectId}/documents`, {
    method: "POST",
    body: formData,
  });
  
  if (!response.ok) {
    throw new Error(`Failed to upload document: ${response.statusText}`);
  }
  
  return response.json();
}

/**
 * Ingest a test document using the ingestion service directly
 * 
 * This is the RECOMMENDED way to index documents in tests because it:
 * 1. Creates the document record
 * 2. Chunks the content
 * 3. Generates embeddings
 * 4. Stores in vector database
 * 5. Updates document status to 'indexed'
 * 
 * @returns The document ID and chunk count
 */
export async function ingestTestDocument(
  projectId: string,
  filename: string,
  content: string,
  documentType: "txt" | "openapi" | "plantuml" | "code" = "txt"
): Promise<{ id: string; chunkCount: number; status: string }> {
  // Import services dynamically to avoid loading issues
  const { IngestionService } = await import("../../src/core/ingestion/ingestion.service");
  const { MetadataStore } = await import("../../src/core/storage/metadata.store");
  const { VectorStore } = await import("../../src/core/storage/vector.store");
  const { ChunkingService } = await import("../../src/core/chunking/chunking.service");
  const { EmbedderService } = await import("../../src/core/embeddings/embedder.service");
  const { getConfig } = await import("../../src/config");
  
  const config = getConfig();
  
  // Initialize stores and services
  const metadataStore = new MetadataStore(config.databasePath);
  const vectorStore = await VectorStore.create(config.lanceDbPath);
  const chunkingService = new ChunkingService();
  const embedderService = new EmbedderService();
  
  const ingestionService = new IngestionService(
    metadataStore,
    vectorStore,
    chunkingService,
    embedderService
  );
  
  try {
    // Create document using ingestion service
    const result = await ingestionService.ingestDocument({
      projectId,
      fileName: filename,
      content,
      type: documentType,
    });
    
    return {
      id: result.documentId,
      chunkCount: result.chunkCount,
      status: result.status,
    };
  } finally {
    // Cleanup
    await vectorStore.close();
  }
}

/**
 * Wait for document to be indexed via API polling
 * 
 * This polls the API until the document status is 'indexed'.
 * Use this after uploadTestDocument() if not using ingestTestDocument().
 */
export async function waitForIndexing(
  documentId: string,
  timeout: number = 30000
): Promise<void> {
  const API_BASE = process.env.TEST_API_URL || "http://localhost:3456";
  
  await waitFor(async () => {
    const response = await fetch(`${API_BASE}/api/documents/${documentId}`);
    if (!response.ok) return false;
    
    const doc = await response.json();
    return doc.status === "indexed";
  }, timeout);
}

/**
 * Check if a document has been indexed by querying the metadata store directly
 */
export async function checkDocumentIndexed(documentId: string): Promise<{
  indexed: boolean;
  status: string;
  chunkCount: number;
}> {
  const { MetadataStore } = await import("../../src/core/storage/metadata.store");
  const { getConfig } = await import("../../src/config");
  
  const config = getConfig();
  const metadataStore = new MetadataStore(config.databasePath);
  
  const doc = metadataStore.getDocumentById(documentId);
  
  if (!doc) {
    return { indexed: false, status: "not_found", chunkCount: 0 };
  }
  
  return {
    indexed: doc.status === "indexed",
    status: doc.status,
    chunkCount: doc.chunkCount || 0,
  };
}

/**
 * Get chunks for a document from the metadata store
 */
export async function getDocumentChunks(documentId: string): Promise<
  Array<{
    id: string;
    content: string;
    positionStart: number;
    positionEnd: number;
  }>
> {
  const { MetadataStore } = await import("../../src/core/storage/metadata.store");
  const { getConfig } = await import("../../src/config");
  
  const config = getConfig();
  const metadataStore = new MetadataStore(config.databasePath);
  
  return metadataStore.getChunksByDocument(documentId);
}

/**
 * Clean up all test data
 */
export async function cleanupTestData(): Promise<void> {
  const API_BASE = process.env.TEST_API_URL || "http://localhost:3456";
  
  // Get all projects
  const response = await fetch(`${API_BASE}/api/projects`);
  if (!response.ok) return;
  
  const projects = await response.json();
  
  // Delete projects created by tests
  for (const project of projects) {
    if (project.name?.includes("Test Project")) {
      await deleteTestProject(project.id);
    }
  }
}

/**
 * Assert that two dates are close
 */
export function expectDatesClose(
  actual: Date | string,
  expected: Date | string,
  toleranceMs: number = 1000
): void {
  const actualDate = actual instanceof Date ? actual : new Date(actual);
  const expectedDate = expected instanceof Date ? expected : new Date(expected);
  
  const diff = Math.abs(actualDate.getTime() - expectedDate.getTime());
  expect(diff).toBeLessThan(toleranceMs);
}

/**
 * Generate random test content
 */
export function generateTestContent(paragraphs: number = 3): string {
  const lorem = [
    "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
    "Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
    "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.",
    "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum.",
    "Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia.",
  ];
  
  return Array(paragraphs)
    .fill(null)
    .map(() => lorem[Math.floor(Math.random() * lorem.length)])
    .join("\n\n");
}

/**
 * Generate test content about a specific topic for knowledge testing
 */
export function generateTopicContent(topic: string, details: string): string {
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

/**
 * Measure execution time
 */
export async function measureTime<T>(
  fn: () => Promise<T>
): Promise<{ result: T; duration: number }> {
  const start = Date.now();
  const result = await fn();
  const duration = Date.now() - start;
  
  return { result, duration };
}

/**
 * Retry a function with exponential backoff
 */
export async function retry<T>(
  fn: () => Promise<T>,
  maxAttempts: number = 3,
  delayMs: number = 1000
): Promise<T> {
  let lastError: Error;
  
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      
      if (attempt < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, delayMs * attempt));
      }
    }
  }
  
  throw lastError!;
}
