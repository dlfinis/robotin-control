/**
 * Ingestion Helper for Tests
 * 
 * This module provides direct access to the ingestion pipeline for tests.
 * It uses relative imports to avoid path alias issues.
 * 
 * IMPORTANT: This file must be in sync with the actual service implementations.
 */

// Use the application's ingestion service singleton
import { getIngestionService } from "../../src/core/ingestion.service";
import { MetadataStore } from "../../src/core/storage/metadata.store";
import { getConfig } from "../../src/config";
import { randomUUID } from "node:crypto";

/**
 * Get the ingestion service singleton
 */
function getService() {
  return getIngestionService();
}

/**
 * Ingest a document directly using the ingestion service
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
export async function ingestDocumentDirect(
  projectId: string,
  filename: string,
  content: string,
  documentType: "txt" | "openapi" | "plantuml" | "code" = "txt"
): Promise<{ id: string; chunkCount: number; status: string }> {
  const service = getService();
  
  // Call with correct signature: (projectId, fileName, content, options)
  const result = await service.ingestDocument(
    projectId,
    filename,
    content,
    { chunkSize: 512, chunkOverlap: 50 }
  );
  
  return {
    id: result.documentId,
    chunkCount: result.chunkCount,
    status: "indexed",
  };
}

/**
 * Check if a document has been indexed
 */
export async function checkDocumentStatus(documentId: string): Promise<{
  indexed: boolean;
  status: string;
  chunkCount: number;
}> {
  const config = getConfig();
  const store = new MetadataStore(config.databasePath);
  
  const doc = store.getDocumentById(documentId);
  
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
 * Get chunks for a document
 */
export async function getDocumentChunks(documentId: string): Promise<
  Array<{
    id: string;
    content: string;
    positionStart: number;
    positionEnd: number;
  }>
> {
  const config = getConfig();
  const store = new MetadataStore(config.databasePath);
  
  return store.getChunksByDocument(documentId);
}

/**
 * Create a test project directly in the database
 */
export async function createTestProjectDirect(name: string): Promise<{ id: string; name: string }> {
  const config = getConfig();
  const store = new MetadataStore(config.databasePath);
  
  const projectId = randomUUID();
  const now = new Date();
  
  // Create project using the store
  store.createProject({
    id: projectId,
    name,
    description: "Created by test suite",
    config: {},
    createdAt: now,
    updatedAt: now,
  });
  
  return { id: projectId, name };
}

/**
 * Delete a test project directly
 */
export async function deleteTestProjectDirect(projectId: string): Promise<void> {
  const config = getConfig();
  const store = new MetadataStore(config.databasePath);
  
  store.deleteProject(projectId);
}

/**
 * Cleanup resources
 */
export async function cleanupIngestionService(): Promise<void> {
  // The ingestion service is a singleton managed by the application
  // No cleanup needed for tests
}
