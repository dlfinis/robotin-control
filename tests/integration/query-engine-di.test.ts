/**
 * Integration Tests: Query Engine with Dependency Injection
 * 
 * These tests verify that the new QueryEngineDI correctly integrates
 * with the SOLID architecture services.
 */

import { describe, it, expect, beforeEach } from "bun:test";
import { DIContainer, SERVICE_TOKENS } from "@/core/container/di-container";
import { QueryEngineDI, createQueryEngineDI } from "@/core/query";
import type {
  ILLMService,
  IRetrievalService,
  IKnowledgeService,
  Query,
  QueryResponse,
  RetrievalOptions,
  RetrievalResult,
  Knowledge,
  KnowledgeQuery,
  KnowledgeResponse,
  Response,
  Context,
  QueryRequest,
  Source,
} from "@/core/contracts";

// Mock LLM Service
class MockLLMService implements ILLMService {
  async generateResponse(request: QueryRequest, context: Context): Promise<Response> {
    return {
      content: `Mock response for: ${request.query}`,
      sources: [],
      metadata: {
        confidence: 0.9,
        processingTimeMs: 100,
      },
    };
  }

  async generateStream(
    request: QueryRequest,
    context: Context,
    onChunk: (chunk: string) => void
  ): Promise<Response> {
    onChunk("Mock ");
    onChunk("streaming ");
    onChunk("response");
    return {
      content: "Mock streaming response",
      sources: [],
      metadata: {},
    };
  }

  getAvailableModels(): string[] {
    return ["mock-model"];
  }

  async isAvailable(): Promise<boolean> {
    return true;
  }
}

// Mock Retrieval Service
class MockRetrievalService implements IRetrievalService {
  async query(query: Query, context?: import("@/core/contracts").RetrievalQueryContext): Promise<QueryResponse> {
    return {
      content: "Retrieved content",
      sources: [
        {
          id: "chunk-1",
          content: "Test content",
          documentId: "doc-1",
          documentName: "test.md",
          relevance: 0.85,
        } as Source,
      ],
      metadata: {
        queryTimeMs: 50,
        confidence: 0.85,
      },
    };
  }

  async retrieve(query: Query, options?: RetrievalOptions): Promise<RetrievalResult> {
    return {
      chunks: [
        {
          id: "chunk-1",
          content: "Test content",
          documentId: "doc-1",
          documentName: "test.md",
          score: 0.85,
          metadata: {
            documentType: "txt",
            chunkIndex: 0,
            totalChunks: 1,
          },
        },
      ],
      totalFound: 1,
      queryTimeMs: 50,
    };
  }

  async searchSimilar(query: string, limit?: number): Promise<RetrievalResult> {
    return {
      chunks: [],
      totalFound: 0,
      queryTimeMs: 10,
    };
  }

  getCapabilities() {
    return {
      supportsFiltering: true,
      supportsPagination: true,
      maxResultsPerQuery: 100,
    };
  }
}

// Mock Knowledge Service
class MockKnowledgeService implements IKnowledgeService {
  async queryKnowledge(query: KnowledgeQuery): Promise<KnowledgeResponse> {
    return {
      knowledge: [
        {
          id: "k-1",
          content: "Test knowledge",
          type: "fact",
          confidence: 0.9,
          source: "test",
        } as Knowledge,
      ],
      inferredConnections: [],
      metadata: {
        queryTimeMs: 30,
      },
    };
  }

  async getRelatedKnowledge(knowledgeId: string): Promise<Knowledge[]> {
    return [];
  }

  getCapabilities() {
    return {
      supportsInference: true,
      maxHops: 3,
    };
  }
}

describe("QueryEngineDI Integration", () => {
  let container: DIContainer;

  beforeEach(() => {
    container = new DIContainer();

    // Register mock services
    container.register<ILLMService>({
      token: SERVICE_TOKENS.LLM_SERVICE,
      useFactory: () => new MockLLMService(),
      lifecycle: "singleton",
    });

    container.register<IRetrievalService>({
      token: SERVICE_TOKENS.RETRIEVAL_SERVICE,
      useFactory: () => new MockRetrievalService(),
      lifecycle: "singleton",
    });

    container.register<IKnowledgeService>({
      token: SERVICE_TOKENS.KNOWLEDGE_SERVICE,
      useFactory: () => new MockKnowledgeService(),
      lifecycle: "singleton",
    });
  });

  describe("createQueryEngineDI", () => {
    it("should create QueryEngineDI with dependencies from container", () => {
      const engine = createQueryEngineDI(container);

      expect(engine).toBeDefined();
      expect(engine.query).toBeFunction();
      expect(engine.search).toBeFunction();
      expect(engine.isReady).toBeFunction();
    });

    it("should throw error if LLM service is not registered", () => {
      const emptyContainer = new DIContainer();

      expect(() => createQueryEngineDI(emptyContainer)).toThrow();
    });
  });

  describe("QueryEngineDI.query", () => {
    it("should execute standard query for simple questions", async () => {
      const engine = createQueryEngineDI(container);

      const result = await engine.query("What is this document about?", {
        projectId: "test-project",
        reasoningVisibility: "hidden",
      });

      expect(result.success).toBe(true);
      expect(result.answer).toBeTruthy();
      expect(result.sources).toBeArray();
      expect(result.metadata.chunksRetrieved).toBeGreaterThanOrEqual(0);
      expect(result.metadata.usedSequentialThinking).toBe(false);
    });

    it("should return reasoning steps when visibility is 'visible'", async () => {
      const engine = createQueryEngineDI(container);

      const result = await engine.query("Compare and contrast these approaches", {
        projectId: "test-project",
        reasoningVisibility: "visible",
        forceSequentialThinking: true,
      });

      expect(result.success).toBe(true);
      expect(result.metadata.usedSequentialThinking).toBe(true);
      expect(result.metadata.reasoningSteps).toBeDefined();
      expect(result.metadata.reasoningSteps!.length).toBeGreaterThan(0);
    });

    it("should include reasoning metadata when visibility is 'on_demand'", async () => {
      const engine = createQueryEngineDI(container);

      const result = await engine.query("Explain the architecture", {
        projectId: "test-project",
        reasoningVisibility: "on_demand",
        forceSequentialThinking: true,
      });

      expect(result.success).toBe(true);
      expect(result.metadata.usedSequentialThinking).toBe(true);
      expect(result.metadata.reasoningConfidence).toBeDefined();
    });

    it("should handle query errors gracefully", async () => {
      // Create a container with an LLM service that returns an error response
      const errorContainer = new DIContainer();
      errorContainer.register<ILLMService>({
        token: SERVICE_TOKENS.LLM_SERVICE,
        useFactory: () => ({
          generateResponse: async () => ({
            content: "",
            sources: [],
            metadata: { error: "Service unavailable" },
          }),
          generateStream: async () => ({
            content: "",
            sources: [],
            metadata: { error: "Service unavailable" },
          }),
          getAvailableModels: () => [],
          isAvailable: async () => false,
        }),
        lifecycle: "singleton",
      });
      errorContainer.register<IRetrievalService>({
        token: SERVICE_TOKENS.RETRIEVAL_SERVICE,
        useFactory: () => new MockRetrievalService(),
        lifecycle: "singleton",
      });

      const engine = createQueryEngineDI(errorContainer);

      // Test that the engine handles the unavailable service
      const ready = await engine.isReady();
      expect(ready).toBe(false);
    });
  });

  describe("QueryEngineDI.search", () => {
    it("should return chunks without LLM generation", async () => {
      const engine = createQueryEngineDI(container);

      const chunks = await engine.search("test query", "test-project", 5);

      expect(chunks).toBeArray();
      expect(chunks.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe("QueryEngineDI.isReady", () => {
    it("should return true when services are available", async () => {
      // Create a container with a properly configured LLM service
      const readyContainer = new DIContainer();
      readyContainer.register<ILLMService>({
        token: SERVICE_TOKENS.LLM_SERVICE,
        useFactory: () => ({
          generateResponse: async () => ({
            content: "Response",
            sources: [],
            metadata: {},
          }),
          generateStream: async () => ({
            content: "",
            sources: [],
            metadata: {},
          }),
          getAvailableModels: () => ["mock-model"],
          isAvailable: async () => true,
          getProvider: () => ({
            getName: () => "mock-provider",
          }),
        }),
        lifecycle: "singleton",
      });
      readyContainer.register<IRetrievalService>({
        token: SERVICE_TOKENS.RETRIEVAL_SERVICE,
        useFactory: () => new MockRetrievalService(),
        lifecycle: "singleton",
      });

      const engine = createQueryEngineDI(readyContainer);

      const ready = await engine.isReady();

      expect(ready).toBe(true);
    });
  });
});

describe("QueryEngineDI with Real Dependencies", () => {
  it("should use actual service implementations when registered", async () => {
    // This test demonstrates that the DI container can be configured
    // with real implementations for production use
    const container = new DIContainer();

    // In production, these would be real implementations
    let retrievalCalled = false;
    let llmCalled = false;

    container.register<IRetrievalService>({
      token: SERVICE_TOKENS.RETRIEVAL_SERVICE,
      useFactory: () => ({
        query: async () => {
          retrievalCalled = true;
          return {
            content: "Retrieved",
            sources: [],
            metadata: {},
          };
        },
        retrieve: async () => {
          retrievalCalled = true;
          return {
            chunks: [
              {
                id: "chunk-1",
                content: "Test content with enough text to pass validation",
                documentId: "doc-1",
                documentName: "test.md",
                score: 0.85,
                metadata: {
                  documentType: "txt",
                  chunkIndex: 0,
                  totalChunks: 1,
                },
              },
            ],
            totalFound: 1,
            queryTimeMs: 50,
          };
        },
        searchSimilar: async () => ({
          chunks: [],
          totalFound: 0,
          queryTimeMs: 0,
        }),
        getCapabilities: () => ({
          supportsFiltering: true,
          supportsPagination: true,
          maxResultsPerQuery: 100,
        }),
      }),
      lifecycle: "singleton",
    });

    container.register<ILLMService>({
      token: SERVICE_TOKENS.LLM_SERVICE,
      useFactory: () => ({
        generateResponse: async () => {
          llmCalled = true;
          return {
            content: "Generated",
            sources: [],
            metadata: {},
          };
        },
        generateStream: async () => ({
          content: "",
          sources: [],
          metadata: {},
        }),
        getAvailableModels: () => [],
        isAvailable: async () => true,
      }),
      lifecycle: "singleton",
    });

    const engine = createQueryEngineDI(container);
    await engine.query("Test", { projectId: "test" });

    expect(retrievalCalled).toBe(true);
    expect(llmCalled).toBe(true);
  });
});
