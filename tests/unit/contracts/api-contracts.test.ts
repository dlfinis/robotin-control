/**
 * API Contract Tests
 * 
 * Validates that API endpoints conform to expected schemas.
 * These tests ensure frontend-backend compatibility.
 */

import { describe, it, expect, beforeAll } from "bun:test";
import { z } from "zod";

// API Response Schemas
const ProjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

const DocumentSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  name: z.string(),
  type: z.string(),
  size: z.number(),
  createdAt: z.string().datetime(),
  indexed: z.boolean(),
});

const SourceSchema = z.object({
  chunkId: z.string(),
  documentId: z.string(),
  documentName: z.string(),
  content: z.string(),
  relevance: z.number(),
});

const QueryResponseSchema = z.object({
  content: z.string(),
  sources: z.array(SourceSchema),
  confidence: z.enum(["high", "medium", "low", "insufficient"]).optional(),
  thinking: z.string().optional(),
});

const KnowledgeQueryResponseSchema = z.object({
  answer: z.string(),
  sources: z.array(z.any()),
  inferredSources: z.array(z.any()).optional(),
  reasoningPaths: z.array(z.any()).optional(),
  confidence: z.number(),
  metadata: z.object({
    processingTime: z.number(),
    inferenceEnabled: z.boolean(),
  }),
});

const SessionSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  name: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

describe("API Contracts", () => {
  const API_BASE = process.env.TEST_API_URL || "http://localhost:3456";
  
  // Check if server is available
  let serverAvailable = false;
  
  beforeAll(async () => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1000);
      const response = await fetch(`${API_BASE}/api/health`, { 
        signal: controller.signal 
      });
      clearTimeout(timeout);
      serverAvailable = response.ok;
    } catch {
      serverAvailable = false;
    }
    
    if (!serverAvailable) {
      console.log("⚠️  Server not available, skipping API contract tests");
    }
  });
  
  // Skip if no server available or explicitly skipped
  const itIfServer = (name: string, fn: () => Promise<void>) => {
    it(name, async () => {
      if (!serverAvailable || process.env.SKIP_API_CONTRACTS) {
        console.log(`Skipping: ${name}`);
        return;
      }
      await fn();
    });
  };
  
  describe("Projects API", () => {
    itIfServer("GET /api/projects should match schema", async () => {
      const response = await fetch(`${API_BASE}/api/projects`);
      
      expect(response.status).toBe(200);
      
      const data = await response.json();
      
      // Should be an array
      expect(Array.isArray(data)).toBe(true);
      
      // Each item should match project schema
      if (data.length > 0) {
        const parseResult = ProjectSchema.safeParse(data[0]);
        expect(parseResult.success).toBe(true);
      }
    });
    
    itIfServer("POST /api/projects should create and return project", async () => {
      const response = await fetch(`${API_BASE}/api/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `Test Project ${Date.now()}`,
          description: "Test description",
        }),
      });
      
      expect(response.status).toBe(201);
      
      const data = await response.json();
      const parseResult = ProjectSchema.safeParse(data);
      expect(parseResult.success).toBe(true);
    });
  });
  
  describe("Documents API", () => {
    itIfServer("GET /api/projects/:id/documents should match schema", async () => {
      // First get a project
      const projectsRes = await fetch(`${API_BASE}/api/projects`);
      const projects = await projectsRes.json();
      
      if (projects.length === 0) {
        console.log("Skipping: No projects available");
        return;
      }
      
      const response = await fetch(`${API_BASE}/api/projects/${projects[0].id}/documents`);
      
      expect(response.status).toBe(200);
      
      const data = await response.json();
      expect(Array.isArray(data)).toBe(true);
      
      if (data.length > 0) {
        const parseResult = DocumentSchema.safeParse(data[0]);
        expect(parseResult.success).toBe(true);
      }
    });
  });
  
  describe("Query API", () => {
    itIfServer("POST /api/query should match response schema", async () => {
      // First get a project
      const projectsRes = await fetch(`${API_BASE}/api/projects`);
      const projects = await projectsRes.json();
      
      if (projects.length === 0) {
        console.log("Skipping: No projects available");
        return;
      }
      
      const response = await fetch(`${API_BASE}/api/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: projects[0].id,
          query: "What is this document about?",
        }),
      });
      
      // Should return 200 even if no documents (uses fallback)
      expect(response.status).toBe(200);
      
      const data = await response.json();
      const parseResult = QueryResponseSchema.safeParse(data);
      
      if (!parseResult.success) {
        console.log("Schema validation errors:", parseResult.error.format());
      }
      
      expect(parseResult.success).toBe(true);
    });
  });
  
  describe("Knowledge API", () => {
    itIfServer("POST /api/knowledge/query should match schema", async () => {
      const projectsRes = await fetch(`${API_BASE}/api/projects`);
      const projects = await projectsRes.json();
      
      if (projects.length === 0) {
        console.log("Skipping: No projects available");
        return;
      }
      
      const response = await fetch(`${API_BASE}/api/knowledge/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: "What is AI?",
          context: { projectId: projects[0].id },
          options: { maxDepth: 2 },
        }),
      });
      
      expect(response.status).toBe(200);
      
      const data = await response.json();
      const parseResult = KnowledgeQueryResponseSchema.safeParse(data);
      
      if (!parseResult.success) {
        console.log("Schema validation errors:", parseResult.error.format());
      }
      
      expect(parseResult.success).toBe(true);
    });
  });
  
  describe("Sessions API", () => {
    itIfServer("GET /api/sessions should match schema", async () => {
      const projectsRes = await fetch(`${API_BASE}/api/projects`);
      const projects = await projectsRes.json();
      
      if (projects.length === 0) {
        console.log("Skipping: No projects available");
        return;
      }
      
      const response = await fetch(`${API_BASE}/api/sessions?projectId=${projects[0].id}`);
      
      expect(response.status).toBe(200);
      
      const data = await response.json();
      expect(Array.isArray(data)).toBe(true);
      
      if (data.length > 0) {
        const parseResult = SessionSchema.safeParse(data[0]);
        expect(parseResult.success).toBe(true);
      }
    });
  });
});

/**
 * Validate schema without running HTTP requests
 * Useful for unit testing schema definitions
 */
describe("Schema Definitions", () => {
  it("ProjectSchema should validate correct data", () => {
    const validProject = {
      id: "proj-123",
      name: "Test Project",
      description: "A test project",
      createdAt: "2024-01-01T00:00:00Z",
      updatedAt: "2024-01-01T00:00:00Z",
    };
    
    const result = ProjectSchema.safeParse(validProject);
    expect(result.success).toBe(true);
  });
  
  it("ProjectSchema should reject invalid data", () => {
    const invalidProject = {
      id: "proj-123",
      // missing name
      createdAt: "not-a-date",
    };
    
    const result = ProjectSchema.safeParse(invalidProject);
    expect(result.success).toBe(false);
  });
  
  it("QueryResponseSchema should validate correct data", () => {
    const validResponse = {
      content: "This is the answer",
      sources: [
        {
          chunkId: "chunk-1",
          documentId: "doc-1",
          documentName: "test.txt",
          content: "Source content",
          relevance: 0.95,
        },
      ],
      confidence: "high",
    };
    
    const result = QueryResponseSchema.safeParse(validResponse);
    expect(result.success).toBe(true);
  });
  
  it("KnowledgeQueryResponseSchema should validate correct data", () => {
    const validResponse = {
      answer: "AI is a field of computer science",
      sources: [],
      confidence: 0.85,
      metadata: {
        processingTime: 1500,
        inferenceEnabled: true,
      },
    };
    
    const result = KnowledgeQueryResponseSchema.safeParse(validResponse);
    expect(result.success).toBe(true);
  });
});
