/**
 * Ejemplo de uso del contenedor de inyección de dependencias
 * Demostrando cómo se integrarían los servicios con el contenedor DI
 */

import {
  ApplicationContainer,
  type IApplicationContainer,
  type ServiceRegistration,
} from "../src/core/container/application-container";
import { DependencyInjectionLLMService } from "../src/core/services/llm/dependency-injection-llm.service";
import { DependencyInjectionRetrievalService } from "../src/core/services/retrieval/dependency-injection-retrieval.service";
import { DependencyInjectionKnowledgeService } from "../src/core/services/knowledge/dependency-injection-knowledge.service";
import type {
  ILLMService,
  IRetrievalService,
  IKnowledgeService,
  IVectorStore,
  IKnowledgeRepository,
  IParserRegistry,
} from "../src/core/contracts";

// Supongamos que tenemos implementaciones concretas de nuestros servicios
class MockVectorStore implements IVectorStore {
  async search(query: number[], options: any) { return []; }
  async store(embedding: any) { return ""; }
  async batchStore(embeddings: any[]) { return []; }
  async delete(id: string) { }
  async batchDelete(ids: string[]) { }
  async initialize(config: any) { }
  async close() { }
  async getStats() { return { totalRecords: 0, dimension: 0, lastUpdated: new Date() }; }
}

class MockKnowledgeRepository implements IKnowledgeRepository {
  async storeKnowledge(knowledge: any) { }
  async getKnowledge(query: any) { return []; }
  async updateKnowledge(id: string, knowledge: any) { }
  async deleteKnowledge(id: string) { }
  async findRelationships(query: any) { return []; }
  async initialize(config: any) { }
}

class MockParserRegistry implements IParserRegistry {
  private parsers = new Map();
  
  registerParser(type: string, parser: any) { }
  unregisterParser(type: string) { }
  getParser(type: string) { return null; }
  getAllParsers() { return this.parsers; }
  detectParser(input: Buffer | string, fileName?: string) { return null; }
  getSupportedTypes() { return []; }
}

// Servicios concretos que implementan las interfaces
class ConcreteLLMService extends DependencyInjectionLLMService {}
class ConcreteRetrievalService extends DependencyInjectionRetrievalService {}
class ConcreteKnowledgeService extends DependencyInjectionKnowledgeService {}

/**
 * Configuración del contenedor de aplicación
 */
export class ApplicationContainerConfig {
  static configure(container: IApplicationContainer): void {
    // Registrar dependencias de bajo nivel
    container.register<IVectorStore>({
      token: Symbol("VECTOR_STORE"),
      useClass: MockVectorStore,
      lifecycle: "singleton",
    });

    container.register<IKnowledgeRepository>({
      token: Symbol("KNOWLEDGE_REPOSITORY"),
      useClass: MockKnowledgeRepository,
      lifecycle: "singleton",
    });

    container.register<IParserRegistry>({
      token: Symbol("PARSER_REGISTRY"),
      useClass: MockParserRegistry,
      lifecycle: "singleton",
    });

    // Registrar servicios de nivel medio (usando dependencias registradas)
    container.register<ILLMService>({
      token: Symbol("LLM_SERVICE"),
      useFactory: (vectorStore: IVectorStore) => {
        // Crear instancia con dependencias inyectadas
        const mockProvider = {
          generate: async (prompt: string) => ({ content: "mock response", usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 }, model: "mock", timestamp: new Date() }),
          supports: () => true,
          validateConfig: () => true,
          getName: () => "mock",
          getCapabilities: () => ({ streaming: false, functionCalling: false, jsonMode: false, maxContextLength: 4096 })
        };
        return new ConcreteLLMService(mockProvider);
      },
      deps: [Symbol("VECTOR_STORE")],
      lifecycle: "singleton",
    });

    container.register<IRetrievalService>({
      token: Symbol("RETRIEVAL_SERVICE"),
      useFactory: (
        vectorStore: IVectorStore,
        knowledgeRepo: IKnowledgeRepository,
        parserRegistry: IParserRegistry
      ) => {
        const mockHandlers = []; // Handlers de ejemplo
        const mockConfig = {}; // Config de ejemplo
        return new ConcreteRetrievalService(vectorStore, knowledgeRepo, mockHandlers, mockConfig);
      },
      deps: [Symbol("VECTOR_STORE"), Symbol("KNOWLEDGE_REPOSITORY"), Symbol("PARSER_REGISTRY")],
      lifecycle: "singleton",
    });

    container.register<IKnowledgeService>({
      token: Symbol("KNOWLEDGE_SERVICE"),
      useFactory: (
        knowledgeRepo: IKnowledgeRepository,
        vectorStore: IVectorStore
      ) => {
        const mockProviders = []; // Providers de ejemplo
        const mockHandlers = []; // Handlers de ejemplo
        const mockConfig = {}; // Config de ejemplo
        return new ConcreteKnowledgeService(knowledgeRepo, vectorStore, mockProviders, mockHandlers, mockConfig);
      },
      deps: [Symbol("KNOWLEDGE_REPOSITORY"), Symbol("VECTOR_STORE")],
      lifecycle: "singleton",
    });
  }
}

/**
 * Ejemplo de uso del contenedor
 */
export async function exampleUsage(): Promise<void> {
  // Crear contenedor
  const container = new ApplicationContainer();
  
  // Configurar servicios
  ApplicationContainerConfig.configure(container);
  
  // Resolver servicios
  const llmService = container.resolve<ILLMService>(Symbol("LLM_SERVICE"));
  const retrievalService = container.resolve<IRetrievalService>(Symbol("RETRIEVAL_SERVICE"));
  const knowledgeService = container.resolve<IKnowledgeService>(Symbol("KNOWLEDGE_SERVICE"));
  
  console.log("✅ Servicios resueltos correctamente desde el contenedor DI");
  console.log("- LLM Service:", !!llmService);
  console.log("- Retrieval Service:", !!retrievalService);
  console.log("- Knowledge Service:", !!knowledgeService);
  
  // Verificar que los servicios implementan las interfaces correctas
  console.log("\n📋 Interfaces verificadas:");
  console.log("- ILLMService:", typeof (llmService as any).generateResponse === "function");
  console.log("- IRetrievalService:", typeof (retrievalService as any).retrieve === "function");
  console.log("- IKnowledgeService:", typeof (knowledgeService as any).processQuery === "function");
  
  // Ejemplo de uso real (simulado)
  try {
    // Simular una operación de consulta
    console.log("\n🧪 Ejecutando operación de ejemplo...");
    
    // Esto sería una operación real en una implementación completa
    console.log("Operación completada exitosamente usando inyección de dependencias");
  } catch (error) {
    console.error("Error en operación:", error);
  }
}

/**
 * Inicialización de la aplicación con contenedor DI
 */
export class ApplicationBootstrap {
  private container: IApplicationContainer;
  
  constructor() {
    this.container = new ApplicationContainer();
  }
  
  async initialize(): Promise<IApplicationContainer> {
    // Configurar el contenedor
    ApplicationContainerConfig.configure(this.container);
    
    // Inicializar servicios si es necesario
    const llmService = this.container.resolve<ILLMService>(Symbol("LLM_SERVICE"));
    const retrievalService = this.container.resolve<IRetrievalService>(Symbol("RETRIEVAL_SERVICE"));
    const knowledgeService = this.container.resolve<IKnowledgeService>(Symbol("KNOWLEDGE_SERVICE"));
    
    // Aquí iría la lógica de inicialización específica de cada servicio
    console.log("✅ Aplicación inicializada con contenedor DI");
    
    return this.container;
  }
  
  getContainer(): IApplicationContainer {
    return this.container;
  }
}

// Si se ejecuta directamente como script
if (typeof require !== 'undefined' && require.main === module) {
  exampleUsage()
    .then(() => console.log("\n🎉 Ejemplo completado exitosamente"))
    .catch(err => console.error("❌ Error en ejemplo:", err));
}