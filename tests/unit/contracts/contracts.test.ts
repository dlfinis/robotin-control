import { describe, expect, it } from "bun:test";
import type {
  ILLMProvider,
  IVectorStore,
  IParser,
  IRetrievalService,
  IQueryHandler,
  AbstractQueryHandler,
  QueryPipelineBuilder,
} from "../../src/core/contracts";

// Mock para probar interfaces
class MockLLMProvider implements ILLMProvider {
  async generate(prompt: string) {
    return {
      content: `Generated: ${prompt}`,
      model: "mock-model",
      timestamp: new Date(),
    };
  }
  
  supports(model: string) {
    return model === "mock-model";
  }
  
  validateConfig() {
    return true;
  }
  
  getName() {
    return "mock-provider";
  }
}

class MockVectorStore implements IVectorStore {
  async search() {
    return [];
  }
  
  async store() {
    return "mock-id";
  }
  
  async batchStore() {
    return ["mock-id"];
  }
  
  async delete() {
    return;
  }
  
  async batchDelete() {
    return;
  }
  
  async initialize() {
    return;
  }
  
  async close() {
    return;
  }
  
  async getStats() {
    return {
      totalRecords: 0,
      dimension: 0,
      lastUpdated: new Date(),
    };
  }
}

class MockParser implements IParser {
  async parse(input) {
    return {
      content: typeof input === "string" ? input : input.toString(),
      metadata: {
        language: "unknown",
        lineCount: 1,
        estimatedComplexity: "low",
        hasComments: false,
        hasTests: false,
      },
    };
  }
  
  canParse() {
    return true;
  }
  
  getSupportedTypes() {
    return ["txt"];
  }
  
  getCapabilities() {
    return {
      supportsStreaming: false,
      supportsMetadata: false,
      supportsStructure: false,
      maxFileSizeMB: 10,
      supportedEncodings: ["utf-8"],
      parsingSpeedMBPerSec: 1,
      errorHandling: {
        canRecoverFromErrors: true,
        providesDetailedErrors: false,
        fallbackStrategies: [],
      },
    };
  }
}

class MockRetrievalService implements IRetrievalService {
  async retrieve() {
    return {
      chunks: [],
      retrievalTimeMs: 0,
    };
  }
  
  getCapabilities() {
    return {
      vectorSearch: true,
      knowledgeInference: false,
      reranking: false,
      contextWindow: false,
      hybridSearch: false,
      multiHopRetrieval: false,
      semanticSearch: false,
    };
  }
  
  async initialize() {
    return;
  }
  
  async reset() {
    return;
  }
  
  async getStats() {
    return {
      totalQueries: 0,
      avgProcessingTimeMs: 0,
      successRate: 1,
      topKAccuracy: 1,
      lastUpdated: new Date(),
    };
  }
}

class MockHandler extends AbstractQueryHandler {
  handle() {
    return Promise.resolve({
      content: "handled",
      sources: [],
      metadata: {
        provider: "mock",
        model: "mock",
        timestamp: new Date(),
        processingTimeMs: 0,
      },
    });
  }
  
  canHandle() {
    return true;
  }
  
  getPriority() {
    return 100;
  }
  
  getName() {
    return "mock-handler";
  }
  
  isEnabled() {
    return true;
  }
  
  getCapabilities() {
    return {
      operationType: "analysis",
      supportsParallelExecution: false,
      supportsAsyncExecution: true,
      supportsMultipleQueryTypes: false,
      estimatedProcessingTimeMs: 10,
      resourceRequirements: {
        memoryMB: 10,
        cpuPercentage: 10,
        requiresDiskAccess: false,
        requiresNetworkAccess: false,
        requiresGPU: false,
        maxProcessingTimeMs: 1000,
      },
      canFailGracefully: true,
    };
  }
}

describe("Contratos SOLID", () => {
  describe("LLM Contracts", () => {
    it("should implement ILLMProvider interface", () => {
      const provider = new MockLLMProvider();
      
      expect(provider).toHaveProperty("generate");
      expect(provider).toHaveProperty("supports");
      expect(provider).toHaveProperty("validateConfig");
      expect(provider).toHaveProperty("getName");
      
      expect(typeof provider.generate).toBe("function");
      expect(typeof provider.supports).toBe("function");
      expect(typeof provider.validateConfig).toBe("function");
      expect(typeof provider.getName).toBe("function");
    });
  });

  describe("Storage Contracts", () => {
    it("should implement IVectorStore interface", () => {
      const store = new MockVectorStore();
      
      expect(store).toHaveProperty("search");
      expect(store).toHaveProperty("store");
      expect(store).toHaveProperty("batchStore");
      expect(store).toHaveProperty("delete");
      expect(store).toHaveProperty("batchDelete");
      expect(store).toHaveProperty("initialize");
      expect(store).toHaveProperty("close");
      expect(store).toHaveProperty("getStats");
      
      expect(typeof store.search).toBe("function");
      expect(typeof store.store).toBe("function");
      expect(typeof store.batchStore).toBe("function");
      expect(typeof store.delete).toBe("function");
      expect(typeof store.batchDelete).toBe("function");
      expect(typeof store.initialize).toBe("function");
      expect(typeof store.close).toBe("function");
      expect(typeof store.getStats).toBe("function");
    });
  });

  describe("Parsing Contracts", () => {
    it("should implement IParser interface", () => {
      const parser = new MockParser();
      
      expect(parser).toHaveProperty("parse");
      expect(parser).toHaveProperty("canParse");
      expect(parser).toHaveProperty("getSupportedTypes");
      expect(parser).toHaveProperty("getCapabilities");
      
      expect(typeof parser.parse).toBe("function");
      expect(typeof parser.canParse).toBe("function");
      expect(typeof parser.getSupportedTypes).toBe("function");
      expect(typeof parser.getCapabilities).toBe("function");
    });
  });

  describe("Retrieval Contracts", () => {
    it("should implement IRetrievalService interface", () => {
      const service = new MockRetrievalService();
      
      expect(service).toHaveProperty("retrieve");
      expect(service).toHaveProperty("getCapabilities");
      expect(service).toHaveProperty("initialize");
      expect(service).toHaveProperty("reset");
      expect(service).toHaveProperty("getStats");
      
      expect(typeof service.retrieve).toBe("function");
      expect(typeof service.getCapabilities).toBe("function");
      expect(typeof service.initialize).toBe("function");
      expect(typeof service.reset).toBe("function");
      expect(typeof service.getStats).toBe("function");
    });
  });

  describe("Handler Contracts", () => {
    it("should implement IQueryHandler interface", () => {
      const handler = new MockHandler();
      
      expect(handler).toHaveProperty("handle");
      expect(handler).toHaveProperty("canHandle");
      expect(handler).toHaveProperty("setNext");
      expect(handler).toHaveProperty("getPriority");
      expect(handler).toHaveProperty("getName");
      expect(handler).toHaveProperty("isEnabled");
      expect(handler).toHaveProperty("getCapabilities");
      
      expect(typeof handler.handle).toBe("function");
      expect(typeof handler.canHandle).toBe("function");
      expect(typeof handler.setNext).toBe("function");
      expect(typeof handler.getPriority).toBe("function");
      expect(typeof handler.getName).toBe("function");
      expect(typeof handler.isEnabled).toBe("function");
      expect(typeof handler.getCapabilities).toBe("function");
    });

    it("should create pipeline with QueryPipelineBuilder", () => {
      const builder = new QueryPipelineBuilder();
      const handler = new MockHandler();
      
      builder.addHandler(handler);
      const pipeline = builder.build();
      
      expect(pipeline).toBeDefined();
      expect(typeof pipeline.handle).toBe("function");
    });
  });

  describe("AbstractQueryHandler", () => {
    it("should extend AbstractQueryHandler properly", () => {
      const handler = new MockHandler();
      
      expect(handler).toBeInstanceOf(AbstractQueryHandler);
      expect(typeof handler.setNext).toBe("function");
      expect(typeof handler.getPriority).toBe("function");
      expect(typeof handler.getName).toBe("function");
    });
  });
});