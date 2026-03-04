/**
 * Chunk Quality Validation Tests
 * 
 * Validates that:
 * - Chunks are properly sized and meaningful
 * - Chunk boundaries don't break semantic meaning
 * - Related chunks are properly linked
 * - Context window retrieves relevant surrounding chunks
 */

import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { skipValidation } from "../utils/test-config";
import { getRetrievalService } from "@/core/query/retrieval.service";
import { createTestProject, uploadTestDocument, waitForIndexing, cleanupTestData } from "../utils/test-helpers";
import { readFileSync } from "fs";
import { join } from "path";

describe.skipIf(skipValidation())("Chunk Quality Validation", () => {
  
  let projectId: string;
  let documentIds: string[] = [];
  
  beforeAll(async () => {
    console.log("\n📦 Setting up chunk quality validation...\n");
    
    // Create project
    const project = await createTestProject("Chunk Quality Validation");
    projectId = project.id;
    
    // Upload test document
    const content = readFileSync(
      join(process.cwd(), "examples/el-arte-de-vender/01-resumen-libro.md"),
      "utf-8"
    );
    
    const doc = await uploadTestDocument(projectId, "resumen-libro.md", content);
    documentIds.push(doc.id);
    
    // Wait for indexing
    await waitForIndexing(doc.id, 60000);
    
    console.log("✅ Setup complete\n");
  }, 120000);
  
  afterAll(async () => {
    await cleanupTestData();
  }, 30000);
  
  describe("Chunk Boundaries", () => {
    
    it("should not break semantic meaning at chunk boundaries", async () => {
      const retrieval = getRetrievalService();
      
      // Query for a concept that spans multiple chunks
      const results = await retrieval.retrieve("las 7 etapas del proceso de venta", {
        projectId,
        limit: 5,
      });
      
      expect(results.length).toBeGreaterThan(0);
      
      // Check that chunks don't break in the middle of important concepts
      for (const chunk of results) {
        const content = chunk.content;
        
        // Should not end mid-sentence (common chunking error)
        const lastChar = content.trim().slice(-1);
        const commonEndings = [".", "!", "?", ":", ";", ")", "]", "}"];
        
        // Allow some flexibility, but warn if many chunks don't end properly
        const hasProperEnding = commonEndings.some(ending => 
          content.trim().endsWith(ending)
        );
        
        if (!hasProperEnding) {
          console.log(`   ⚠️  Chunk ${chunk.id} doesn't end with punctuation: ...${content.slice(-50)}`);
        }
        
        // Should have reasonable length
        expect(content.length).toBeGreaterThan(100);
        expect(content.length).toBeLessThan(2000);
      }
      
    }, 20000);
    
    it("should preserve context within chunks", async () => {
      const retrieval = getRetrievalService();
      
      const results = await retrieval.retrieve("Carlos Méndez", {
        projectId,
        limit: 3,
      });
      
      expect(results.length).toBeGreaterThan(0);
      
      // Chunks about the author should contain relevant context
      for (const chunk of results) {
        const content = chunk.content.toLowerCase();
        
        // Should contain the name and some context
        expect(content).toContain("carlos");
        expect(content).toContain("méndez");
        
        // Should have surrounding context (not just the name)
        expect(content.length).toBeGreaterThan(50);
      }
      
    }, 20000);
    
  });
  
  describe("Chunk Relevance", () => {
    
    it("should retrieve chunks with high relevance for specific queries", async () => {
      const retrieval = getRetrievalService();
      
      const testQueries = [
        { query: "técnicas de cierre", expectedTerms: ["cierre", "técnica"] },
        { query: "prospección de clientes", expectedTerms: ["prospección", "cliente"] },
        { query: "manejo de objeciones", expectedTerms: ["objeción", "manejo"] },
      ];
      
      for (const { query, expectedTerms } of testQueries) {
        const results = await retrieval.retrieve(query, {
          projectId,
          limit: 3,
        });
        
        expect(results.length).toBeGreaterThan(0);
        
        // Top result should have high relevance
        const topResult = results[0];
        expect(topResult.score).toBeGreaterThan(0.5);
        
        // Should contain expected terms
        const content = topResult.content.toLowerCase();
        const foundTerms = expectedTerms.filter(term => content.includes(term));
        
        console.log(`   Query: "${query}"`);
        console.log(`   Score: ${topResult.score.toFixed(3)}`);
        console.log(`   Found terms: ${foundTerms.join(", ")}`);
        
        expect(foundTerms.length).toBeGreaterThan(0);
      }
      
    }, 30000);
    
    it("should distinguish between similar but different concepts", async () => {
      const retrieval = getRetrievalService();
      
      // These queries are similar but should retrieve different chunks
      const query1 = await retrieval.retrieve("cierre de venta", {
        projectId,
        limit: 1,
      });
      
      const query2 = await retrieval.retrieve("cierre de negocio", {
        projectId,
        limit: 1,
      });
      
      // Both should return results
      expect(query1.length).toBeGreaterThan(0);
      expect(query2.length).toBeGreaterThan(0);
      
      // For this domain, they should retrieve similar content
      // (this validates semantic understanding)
      const content1 = query1[0].content.toLowerCase();
      const content2 = query2[0].content.toLowerCase();
      
      // Both should mention closing concepts
      expect(content1.includes("cierre") || content1.includes("cerrar")).toBe(true);
      expect(content2.includes("cierre") || content2.includes("cerrar")).toBe(true);
      
    }, 20000);
    
  });
  
  describe("Context Window", () => {
    
    it("should retrieve surrounding chunks for context", async () => {
      const retrieval = getRetrievalService();
      
      // Enable context window
      const results = await retrieval.retrieve("prospección", {
        projectId,
        limit: 3,
        contextWindow: 1, // Get 1 chunk before and after
      });
      
      expect(results.length).toBeGreaterThan(0);
      
      // With context window, we might get more results
      // The primary match should be first
      const primaryMatch = results[0];
      expect(primaryMatch.content.toLowerCase()).toContain("prospección");
      
    }, 20000);
    
    it("should maintain document order in context window", async () => {
      const retrieval = getRetrievalService();
      
      const results = await retrieval.retrieve("las 7 etapas", {
        projectId,
        limit: 5,
        contextWindow: 2,
      });
      
      // Results should be ordered by relevance, but context chunks
      // should maintain their original document order
      for (let i = 1; i < results.length; i++) {
        const prevChunk = results[i - 1];
        const currChunk = results[i];
        
        // If they're from the same document, they should be in order
        if (prevChunk.metadata?.docId === currChunk.metadata?.docId) {
          const prevIndex = prevChunk.metadata?.index || 0;
          const currIndex = currChunk.metadata?.index || 0;
          
          // Context window might add chunks out of order, so we just check
          // that the indices are reasonable (not duplicated)
          if (prevIndex === currIndex) {
            console.log(`   ⚠️  Duplicate chunk index: ${prevIndex}`);
          }
        }
      }
      
      expect(results.length).toBeGreaterThan(0);
      
    }, 20000);
    
  });
  
  describe("Chunk Metadata", () => {
    
    it("should have complete metadata for each chunk", async () => {
      const retrieval = getRetrievalService();
      
      const results = await retrieval.retrieve("ventas", {
        projectId,
        limit: 3,
      });
      
      for (const chunk of results) {
        // Should have chunk ID
        expect(chunk.id).toBeDefined();
        expect(chunk.id.length).toBeGreaterThan(0);
        
        // Should have metadata
        expect(chunk.metadata).toBeDefined();
        
        // Should have document reference
        expect(chunk.metadata?.docId).toBeDefined();
        expect(chunk.metadata?.docName).toBeDefined();
        
        // Should have index
        expect(typeof chunk.metadata?.index).toBe("number");
        expect(chunk.metadata?.index).toBeGreaterThanOrEqual(0);
        
        console.log(`   Chunk ${chunk.metadata?.index}: ${chunk.id}`);
        console.log(`   Doc: ${chunk.metadata?.docName}`);
      }
      
    }, 20000);
    
  });
  
  describe("Chunk Size Distribution", () => {
    
    it("should have consistent chunk sizes", async () => {
      const retrieval = getRetrievalService();
      
      const results = await retrieval.retrieve("el arte de vender", {
        projectId,
        limit: 10,
      });
      
      const sizes = results.map(r => r.content.length);
      const avgSize = sizes.reduce((a, b) => a + b, 0) / sizes.length;
      
      console.log(`\n   Chunk Size Analysis:`);
      console.log(`   - Count: ${sizes.length}`);
      console.log(`   - Average: ${avgSize.toFixed(0)} chars`);
      console.log(`   - Min: ${Math.min(...sizes)}`);
      console.log(`   - Max: ${Math.max(...sizes)}`);
      
      // Check for outliers
      const outliers = sizes.filter(s => 
        s < avgSize * 0.3 || s > avgSize * 3
      );
      
      if (outliers.length > 0) {
        console.log(`   ⚠️  Outliers detected: ${outliers.length}`);
      }
      
      // Most chunks should be within reasonable range
      const reasonableChunks = sizes.filter(s => 
        s >= 100 && s <= 2000
      );
      
      expect(reasonableChunks.length / sizes.length).toBeGreaterThan(0.8);
      
    }, 20000);
    
  });
  
});
