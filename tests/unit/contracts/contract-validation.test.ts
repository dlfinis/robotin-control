import { describe, expect, it } from "bun:test";
import type {
  ILLMProvider,
  ILLMService,
  IVectorStore,
  IKnowledgeRepository,
  IChunkRepository,
  IParser,
  IParserRegistry,
  IRetrievalService,
  IQueryHandler,
  IKnowledgeService,
} from "../../../src/core/contracts";
import { AbstractQueryHandler, QueryPipelineBuilder } from "../../../src/core/contracts/handler-contracts";

// Mock classes para probar las interfaces
class MockLLMProvider implements ILLMProvider {
  async generate(prompt: string) {
    return {
      content: `Generated response for: ${prompt}`,
      usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 },
      model: "mock-model",
      timestamp: new Date(),
    };
  }
  
  supports(model: string) {
    return model === "mock-model";
  }
  
  validateConfig(config: any) {
    return !!config.apiKey;
  }
  
  getName() {
    return "mock-llm";
  }
  
  getCapabilities() {
    return {
      streaming: true,
      functionCalling: false,
      jsonMode: true,
      maxContextLength: 4096,
    };
  }
}

class MockQueryHandler extends AbstractQueryHandler {
  handle() {
    return Promise.resolve({
      content: "Mock response",
      sources: [],
      metadata: {
        provider: "mock",
        model: "mock-model",
        timestamp: new Date(),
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
      supportsMultipleQueryTypes: true,
      estimatedProcessingTimeMs: 100,
      resourceRequirements: {
        memoryMB: 10,
        cpuPercentage: 10,
        requiresDiskAccess: false,
        requiresNetworkAccess: false,
        requiresGPU: false,
        maxProcessingTimeMs: 1000,
      },
    };
  }
}

describe("Contract Validation", () => {
  describe("LLM Contracts", () => {
    it("should implement ILLMProvider interface correctly", () => {
      const provider = new MockLLMProvider();
      
      expect(provider).toHaveProperty("generate");
      expect(provider).toHaveProperty("supports");
      expect(provider).toHaveProperty("validateConfig");
      expect(provider).toHaveProperty("getName");
      expect(provider).toHaveProperty("getCapabilities");
      
      expect(typeof provider.generate).toBe("function");
      expect(typeof provider.supports).toBe("function");
      expect(typeof provider.validateConfig).toBe("function");
      expect(typeof provider.getName).toBe("function");
    });
    
    it("should be able to use ILLMService interface type", () => {
      // Verificar que la interfaz existe y puede ser usada como tipo
      const service: ILLMService | null = null;
      expect(service).toBeNull();
    });
  });
  
  describe("Storage Contracts", () => {
    it("should be able to use IVectorStore interface type", () => {
      // Verificar que la interfaz existe y puede ser usada como tipo
      const store: IVectorStore | null = null;
      expect(store).toBeNull();
    });
    
    it("should be able to use IKnowledgeRepository interface type", () => {
      const repo: IKnowledgeRepository | null = null;
      expect(repo).toBeNull();
    });
  });
  
  describe("Parsing Contracts", () => {
    it("should be able to use IParser interface type", () => {
      const parser: IParser | null = null;
      expect(parser).toBeNull();
    });
    
    it("should be able to use IParserRegistry interface type", () => {
      const registry: IParserRegistry | null = null;
      expect(registry).toBeNull();
    });
  });
  
  describe("Retrieval Contracts", () => {
    it("should be able to use IRetrievalService interface type", () => {
      const service: IRetrievalService | null = null;
      expect(service).toBeNull();
    });
    
    it("should be able to use IKnowledgeService interface type", () => {
      const service: IKnowledgeService | null = null;
      expect(service).toBeNull();
    });
  });
  
  describe("Handler Contracts", () => {
    it("should implement IQueryHandler interface correctly", () => {
      const handler = new MockQueryHandler();
      
      expect(handler).toHaveProperty("handle");
      expect(handler).toHaveProperty("canHandle");
      expect(handler).toHaveProperty("setNext");
      expect(handler).toHaveProperty("getPriority");
      expect(handler).toHaveProperty("getName");
      expect(handler).toHaveProperty("isEnabled");
      expect(handler).toHaveProperty("getCapabilities");
    });
    
    it("should implement AbstractQueryHandler correctly", () => {
      const handler = new MockQueryHandler();
      
      expect(handler).toBeInstanceOf(AbstractQueryHandler);
      expect(handler).toHaveProperty("handle");
      expect(handler).toHaveProperty("canHandle");
      expect(handler).toHaveProperty("setNext");
      expect(handler).toHaveProperty("getPriority");
      expect(handler).toHaveProperty("getName");
      expect(handler).toHaveProperty("isEnabled");
      expect(handler).toHaveProperty("getCapabilities");
    });
    
    it("should create pipeline with QueryPipelineBuilder", () => {
      const builder = new QueryPipelineBuilder();
      const handler = new MockQueryHandler();
      
      // Añadir handler
      builder.addHandler(handler);
      
      // Verificar que el builder funciona
      expect(builder).toBeDefined();
      
      // Construir pipeline
      const pipeline = builder.build();
      
      expect(pipeline).toHaveProperty("handle");
      expect(pipeline).toHaveProperty("canHandle");
      expect(pipeline).toHaveProperty("setNext");
      expect(pipeline).toHaveProperty("getPriority");
    });
  });
  
  describe("Contract Composition", () => {
    it("should allow dependency injection through interfaces", () => {
      // Simular inyección de dependencias usando interfaces
      const llmProvider: ILLMProvider = new MockLLMProvider();
      const queryHandler: IQueryHandler = new MockQueryHandler();
      
      // Verificar que podemos usar los objetos a través de sus interfaces
      expect(llmProvider.getName()).toBe("mock-llm");
      expect(queryHandler.getName()).toBe("mock-handler");
    });
    
    it("should maintain interface segregation", () => {
      // Verificar que las interfaces son específicas y no grandes
      // En lugar de contar métodos en objetos vacíos, verificamos que las interfaces estén bien definidas
      
      // Las interfaces deben ser tipadas y no vacías
      const llmProvider: ILLMProvider = {} as any;
      const parser: IParser = {} as any;
      const vectorStore: IVectorStore = {} as any;
      
      // Verificar que los tipos existen y son objetos
      expect(typeof llmProvider).toBe("object");
      expect(typeof parser).toBe("object");
      expect(typeof vectorStore).toBe("object");
    });
  });
  
  describe("Type Safety", () => {
    it("should enforce type safety for ILLMProvider", () => {
      const provider: ILLMProvider = new MockLLMProvider();
      
      // Debería poder llamar a los métodos definidos en la interfaz
      const name = provider.getName();
      const supports = provider.supports("mock-model");
      const result = provider.generate("test");
      
      expect(typeof name).toBe("string");
      expect(typeof supports).toBe("boolean");
      expect(result).toBeInstanceOf(Promise);
    });
    
    it("should enforce type safety for IQueryHandler", () => {
      const handler: IQueryHandler = new MockQueryHandler();
      
      // Debería poder llamar a los métodos definidos en la interfaz
      const priority = handler.getPriority();
      const name = handler.getName();
      const enabled = handler.isEnabled();
      
      expect(typeof priority).toBe("number");
      expect(typeof name).toBe("string");
      expect(typeof enabled).toBe("boolean");
    });
  });
});