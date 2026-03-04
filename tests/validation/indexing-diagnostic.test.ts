/**
 * Indexing Diagnostic Test
 * 
 * Diagnoses why documents are not being indexed properly.
 * Tests each step of the ingestion pipeline.
 * 
 * Run with: INCLUDE_VALIDATION=true bun test tests/validation/indexing-diagnostic
 */

import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { skipValidation } from "../utils/test-config";
import { createTestProject, uploadTestDocument, cleanupTestData } from "../utils/test-helpers";
import { getMetadataStore } from "@/core/storage/metadata.store";
import { getVectorStore } from "@/core/storage/vector.store";
import { getIngestionService } from "@/core/ingestion.service";
import { readFileSync } from "fs";
import { join } from "path";

describe.skipIf(skipValidation())("Indexing Diagnostic", () => {
  
  let projectId: string;
  let documentId: string;
  
  beforeAll(async () => {
    console.log("\n🔍 Starting indexing diagnostic...\n");
    
    const project = await createTestProject("Indexing Diagnostic");
    projectId = project.id;
  });
  
  afterAll(async () => {
    await cleanupTestData();
  });
  
  describe("Step 1: Document Upload", () => {
    
    it("should upload document to API", async () => {
      const content = "This is a test document about artificial intelligence and machine learning. " +
        "AI is a field of computer science. Machine learning is a subset of AI. " +
        "Deep learning is a subset of machine learning.".repeat(10);
      
      const doc = await uploadTestDocument(projectId, "test-ai.txt", content);
      documentId = doc.id;
      
      expect(doc).toBeDefined();
      expect(doc.id).toBeDefined();
      
      console.log(`   ✅ Document uploaded: ${doc.id}`);
    });
    
    it("should store document in metadata store", async () => {
      const metadataStore = getMetadataStore();
      
      // Try to find the document
      const documents = metadataStore.getDocumentsByProject(projectId);
      
      console.log(`   Documents found: ${documents.length}`);
      
      if (documents.length > 0) {
        console.log(`   Document status: ${documents[0].status}`);
        console.log(`   Document chunks: ${documents[0].chunkCount}`);
      }
      
      expect(documents.length).toBeGreaterThan(0);
    });
    
  });
  
  describe("Step 2: Ingestion Pipeline", () => {
    
    it("should have ingestion service available", () => {
      const ingestionService = getIngestionService();
      
      expect(ingestionService).toBeDefined();
      
      console.log("   ✅ Ingestion service available");
    });
    
    it("should manually ingest a document", async () => {
      const ingestionService = getIngestionService();
      const metadataStore = getMetadataStore();
      
      const content = readFileSync(
        join(process.cwd(), "examples/el-arte-de-vender/01-resumen-libro.md"),
        "utf-8"
      );
      
      console.log(`   Ingesting ${content.length} characters...`);
      
      try {
        const result = await ingestionService.ingestDocument(
          projectId,
          "01-resumen-libro.md",
          content,
          { chunkSize: 512, chunkOverlap: 50 }
        );
        
        console.log(`   ✅ Ingestion successful:`);
        console.log(`      Document ID: ${result.documentId}`);
        console.log(`      Chunks: ${result.chunkCount}`);
        console.log(`      Tokens: ${result.tokenCount}`);
        console.log(`      Time: ${result.processingTimeMs}ms`);
        
        documentId = result.documentId;
        
        expect(result.chunkCount).toBeGreaterThan(0);
        
      } catch (error) {
        console.error(`   ❌ Ingestion failed:`, error);
        throw error;
      }
      
    }, 60000);
    
    it("should update document status to indexed", async () => {
      const metadataStore = getMetadataStore();
      
      // Wait a bit for async operations
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      const documents = metadataStore.getDocumentsByProject(projectId);
      const doc = documents.find(d => d.id === documentId);
      
      if (doc) {
        console.log(`   Document status: ${doc.status}`);
        console.log(`   Chunk count: ${doc.chunkCount}`);
        console.log(`   Token count: ${doc.tokenCount}`);
        
        expect(doc.status).toBe("indexed");
        expect(doc.chunkCount).toBeGreaterThan(0);
      } else {
        console.log("   ⚠️  Document not found in metadata store");
      }
    });
    
  });
  
  describe("Step 3: Vector Store", () => {
    
    it("should have vector store available", () => {
      const vectorStore = getVectorStore();
      
      expect(vectorStore).toBeDefined();
      
      console.log("   ✅ Vector store available");
    });
    
    it("should store chunks in vector store", async () => {
      const vectorStore = getVectorStore();
      const metadataStore = getMetadataStore();
      
      // Get chunks from metadata store
      const chunks = metadataStore.getChunksByDocument(documentId);
      
      console.log(`   Chunks in metadata store: ${chunks.length}`);
      
      // Try to search in vector store
      try {
        const results = await vectorStore.search("artificial intelligence", {
          projectId,
          limit: 5,
        });
        
        console.log(`   Vector search results: ${results.length}`);
        
        if (results.length > 0) {
          console.log(`   Top result score: ${results[0].score}`);
          console.log(`   Top result content: ${results[0].content.substring(0, 100)}...`);
        }
        
      } catch (error) {
        console.error(`   ❌ Vector search failed:`, error);
      }
      
    }, 30000);
    
    it("should retrieve chunks by query", async () => {
      const vectorStore = getVectorStore();
      
      const queries = [
        "artificial intelligence",
        "machine learning",
        "proceso de venta",
        "Carlos Méndez",
      ];
      
      console.log("\n   Testing queries:");
      
      for (const query of queries) {
        try {
          const results = await vectorStore.search(query, {
            projectId,
            limit: 3,
          });
          
          console.log(`   - "${query}": ${results.length} results`);
          
        } catch (error) {
          console.log(`   - "${query}": ERROR - ${error}`);
        }
      }
      
    }, 30000);
    
  });
  
  describe("Step 4: Retrieval Service", () => {
    
    it("should retrieve using retrieval service", async () => {
      const { getRetrievalService } = await import("@/core/query/retrieval.service");
      const retrievalService = getRetrievalService();
      
      console.log("\n   Testing retrieval service:");
      
      const queries = [
        "What is artificial intelligence?",
        "¿Qué es la prospección?",
        "ventas",
      ];
      
      for (const query of queries) {
        try {
          const results = await retrievalService.retrieve(query, {
            projectId,
            limit: 3,
          });
          
          console.log(`   - "${query}": ${results.length} results`);
          
          if (results.length > 0) {
            console.log(`     Top score: ${results[0].score}`);
          }
          
        } catch (error) {
          console.log(`   - "${query}": ERROR - ${error}`);
        }
      }
      
    }, 30000);
    
  });
  
  describe("Diagnostic Summary", () => {
    
    it("should generate diagnostic report", async () => {
      const metadataStore = getMetadataStore();
      const vectorStore = getVectorStore();
      
      console.log("\n" + "=".repeat(60));
      console.log("🔍 INDEXING DIAGNOSTIC REPORT");
      console.log("=".repeat(60));
      
      // Document stats
      const documents = metadataStore.getDocumentsByProject(projectId);
      console.log(`\n📄 Documents: ${documents.length}`);
      
      for (const doc of documents) {
        console.log(`   - ${doc.fileName}`);
        console.log(`     Status: ${doc.status}`);
        console.log(`     Chunks: ${doc.chunkCount}`);
        console.log(`     Tokens: ${doc.tokenCount}`);
      }
      
      // Chunk stats
      let totalChunks = 0;
      for (const doc of documents) {
        const chunks = metadataStore.getChunksByDocument(doc.id);
        totalChunks += chunks.length;
      }
      
      console.log(`\n🧩 Total Chunks: ${totalChunks}`);
      
      // Vector store check
      try {
        const results = await vectorStore.search("test", { projectId, limit: 1 });
        console.log(`\n🔍 Vector Store: ${results.length > 0 ? '✅ Accessible' : '⚠️ Empty'}`);
      } catch (error) {
        console.log(`\n🔍 Vector Store: ❌ Error - ${error}`);
      }
      
      // Environment
      console.log("\n⚙️  Environment:");
      console.log(`   LLM Provider: ${process.env.LLM_PROVIDER || 'deepseek'}`);
      console.log(`   Embedding: ${process.env.EMBEDDING_PROVIDER || 'local'}`);
      console.log(`   Has Deepseek Key: ${!!process.env.DEEPSEEK_API_KEY}`);
      console.log(`   Has Mistral Key: ${!!process.env.MISTRAL_API_KEY}`);
      
      console.log("\n" + "=".repeat(60) + "\n");
      
      expect(true).toBe(true);
    }, 30000);
    
  });
  
});
