/**
 * Query Response Regression Tests
 * 
 * Validates that responses match expected snapshots.
 * Update snapshots intentionally when behavior changes.
 */

import { describe, it, expect } from "bun:test";
import { skipIntegration } from "../../utils/test-config";
import { createTestProject, uploadTestDocument, waitForIndexing, cleanupTestData } from "../../utils/test-helpers";

// Skip if not running integration tests
describe.skipIf(skipIntegration())("Query Response Regression", () => {
  const API_BASE = process.env.TEST_API_URL || "http://localhost:3456";
  
  // Test queries that should produce consistent responses
  const regressionQueries = [
    {
      name: "basic-definition",
      query: "What is artificial intelligence?",
      documentContent: `
        Artificial Intelligence (AI) is a branch of computer science focused on creating 
        intelligent machines that can perform tasks that typically require human intelligence.
        These tasks include learning, reasoning, problem-solving, perception, and language understanding.
      `,
    },
    {
      name: "process-explanation",
      query: "How does machine learning work?",
      documentContent: `
        Machine learning is a subset of AI that enables computers to learn and improve from experience
        without being explicitly programmed. It works by using algorithms to analyze data, learn from it,
        and then make determinations or predictions about new data.
      `,
    },
  ];
  
  describe("Response Structure", () => {
    for (const testCase of regressionQueries) {
      it(`should maintain consistent structure for: ${testCase.name}`, async () => {
        // Setup
        const project = await createTestProject(`Regression Test - ${testCase.name}`);
        
        try {
          const doc = await uploadTestDocument(
            project.id,
            `${testCase.name}.txt`,
            testCase.documentContent
          );
          
          await waitForIndexing(doc.id, 60000);
          
          // Execute query
          const response = await fetch(`${API_BASE}/api/query`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              projectId: project.id,
              query: testCase.query,
            }),
          });
          
          expect(response.status).toBe(200);
          
          const data = await response.json();
          
          // Validate structure (not content)
          expect(data).toHaveProperty("content");
          expect(data).toHaveProperty("sources");
          expect(Array.isArray(data.sources)).toBe(true);
          
          // Sources should have expected structure
          if (data.sources.length > 0) {
            const source = data.sources[0];
            expect(source).toHaveProperty("chunkId");
            expect(source).toHaveProperty("documentId");
            expect(source).toHaveProperty("documentName");
            expect(source).toHaveProperty("content");
            expect(source).toHaveProperty("relevance");
            expect(typeof source.relevance).toBe("number");
            expect(source.relevance).toBeGreaterThanOrEqual(0);
            expect(source.relevance).toBeLessThanOrEqual(1);
          }
          
          // Response should be reasonable length
          expect(data.content.length).toBeGreaterThan(20);
          expect(data.content.length).toBeLessThan(2000);
          
        } finally {
          // Cleanup
          await cleanupTestData();
        }
      }, 120000);
    }
  });
  
  describe("Source Attribution", () => {
    it("should correctly attribute sources to uploaded document", async () => {
      const project = await createTestProject("Source Attribution Test");
      
      try {
        const content = "This is a unique test document about quantum computing principles.";
        const doc = await uploadTestDocument(project.id, "quantum.txt", content);
        await waitForIndexing(doc.id, 60000);
        
        const response = await fetch(`${API_BASE}/api/query`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId: project.id,
            query: "What is this document about?",
          }),
        });
        
        const data = await response.json();
        
        // Should have sources
        expect(data.sources.length).toBeGreaterThan(0);
        
        // Sources should point to our document
        for (const source of data.sources) {
          expect(source.documentId).toBe(doc.id);
          expect(source.documentName).toBe("quantum.txt");
        }
        
      } finally {
        await cleanupTestData();
      }
    }, 120000);
  });
  
  describe("Error Handling", () => {
    it("should handle queries for non-existent projects gracefully", async () => {
      const response = await fetch(`${API_BASE}/api/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: "non-existent-project-id",
          query: "What is AI?",
        }),
      });
      
      // Should return error or fallback response
      expect([200, 404, 400]).toContain(response.status);
    });
    
    it("should handle empty queries gracefully", async () => {
      const project = await createTestProject("Empty Query Test");
      
      try {
        const response = await fetch(`${API_BASE}/api/query`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId: project.id,
            query: "",
          }),
        });
        
        // Should return error
        expect(response.status).toBeGreaterThanOrEqual(400);
        
      } finally {
        await cleanupTestData();
      }
    });
  });
});

/**
 * Performance regression tests
 */
describe("Performance Regression", () => {
  const API_BASE = process.env.TEST_API_URL || "http://localhost:3456";
  
  it.skipIf(skipIntegration())("query response time should be under threshold", async () => {
    const project = await createTestProject("Performance Test");
    
    try {
      // Upload a document
      const doc = await uploadTestDocument(
        project.id,
        "perf-test.txt",
        "This is a test document for performance testing. ".repeat(100)
      );
      
      await waitForIndexing(doc.id, 60000);
      
      // Measure query time
      const start = Date.now();
      
      const response = await fetch(`${API_BASE}/api/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          query: "What is this document about?",
        }),
      });
      
      const duration = Date.now() - start;
      
      expect(response.status).toBe(200);
      
      // Query should complete within 5 seconds
      expect(duration).toBeLessThan(5000);
      
    } finally {
      await cleanupTestData();
    }
  }, 120000);
});
