# Guía de Implementación - SOLID & Patrones de Diseño

## Manual Técnico para la Refactorización Arquitectónica

---

## 📖 Índice
1. [Fase 1: Contratos e Interfaces](#fase-1-contratos-e-interfaces)
2. [Fase 2: Strategy Pattern para LLM](#fase-2-strategy-pattern-para-llm)
3. [Fase 3: Inyección de Dependencias](#fase-3-inyección-de-dependencias)
4. [Fase 4: Pipeline Pattern](#fase-4-pipeline-pattern)
5. [Fase 5: Event Bus](#fase-5-event-bus)
6. [Guía de Refactorización](#guía-de-refactorización)
7. [Pruebas y Validación](#pruebas-y-validación)

---

## Fase 1: Contratos e Interfaces

### Objetivo
Definir todas las interfaces base que permitirán el desacoplamiento de componentes.

### Implementación

#### 1.1. Crear directorio de contratos
```bash
mkdir -p src/core/contracts
```

#### 1.2. Interfaces base

**`src/core/contracts/llm-contracts.ts`**
```typescript
export interface ILLMProvider {
  generate(prompt: string, options?: GenerateOptions): Promise<GenerationResult>;
  supports(model: string): boolean;
  validateConfig(config: LLMConfig): boolean;
  getName(): string;
}

export interface ILLMService {
  generateResponse(query: QueryRequest, context: Context): Promise<Response>;
  getCapabilities(): ProviderCapabilities;
  getProvider(): ILLMProvider;
}

export interface GenerateOptions {
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
}

export interface GenerationResult {
  content: string;
  usage?: TokenUsage;
  model: string;
  timestamp: Date;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}
```

**`src/core/contracts/storage-contracts.ts`**
```typescript
export interface IVectorStore {
  search(query: Vector, options: SearchOptions): Promise<SearchResult[]>;
  store(embedding: Embedding): Promise<string>;
  batchStore(embeddings: Embedding[]): Promise<string[]>;
  delete(id: string): Promise<void>;
  batchDelete(ids: string[]): Promise<void>;
  initialize(config: StoreConfig): Promise<void>;
}

export interface IKnowledgeRepository {
  storeKnowledge(knowledge: Knowledge): Promise<void>;
  getKnowledge(query: KnowledgeQuery): Promise<Knowledge[]>;
  updateKnowledge(id: string, knowledge: Knowledge): Promise<void>;
  deleteKnowledge(id: string): Promise<void>;
}

export interface IChunkRepository {
  storeChunk(chunk: Chunk): Promise<void>;
  getChunks(query: ChunkQuery): Promise<Chunk[]>;
  deleteChunks(documentId: string): Promise<void>;
}
```

**`src/core/contracts/parsing-contracts.ts`**
```typescript
export interface IParser {
  parse(input: Buffer | string, metadata?: DocumentMetadata): Promise<ParsedDocument>;
  canParse(input: Buffer | string, fileName?: string): boolean;
  getSupportedTypes(): DocumentType[];
  getCapabilities(): ParserCapabilities;
}

export interface IParserRegistry {
  registerParser(type: DocumentType, parser: IParser): void;
  getParser(type: DocumentType): IParser;
  getAllParsers(): Map<DocumentType, IParser>;
  detectParser(input: Buffer | string, fileName?: string): IParser;
}
```

**`src/core/contracts/retrieval-contracts.ts`**
```typescript
export interface IRetrievalService {
  retrieve(query: Query, options: RetrievalOptions): Promise<RetrievalResult>;
  getCapabilities(): RetrievalCapabilities;
  initialize(config: RetrievalConfig): Promise<void>;
}

export interface IQueryHandler {
  handle(request: QueryRequest, context: QueryContext): Promise<QueryResponse>;
  canHandle(request: QueryRequest): boolean;
  setNext(handler: IQueryHandler): IQueryHandler;
  getPriority(): number;
}

export interface IKnowledgeService {
  processQuery(query: KnowledgeQuery): Promise<KnowledgeResponse>;
  getCapabilities(): KnowledgeCapabilities;
  initialize(config: KnowledgeConfig): Promise<void>;
}
```

#### 1.3. Implementar base abstracta para handlers
**`src/core/contracts/handler-contracts.ts`**
```typescript
export abstract class AbstractQueryHandler implements IQueryHandler {
  protected nextHandler?: IQueryHandler;
  
  abstract handle(request: QueryRequest, context: QueryContext): Promise<QueryResponse>;
  abstract canHandle(request: QueryRequest): boolean;
  abstract getPriority(): number;
  
  setNext(handler: IQueryHandler): IQueryHandler {
    this.nextHandler = handler;
    return handler;
  }
  
  protected async passToNext(request: QueryRequest, context: QueryContext): Promise<QueryResponse> {
    if (this.nextHandler) {
      return this.nextHandler.handle(request, context);
    }
    throw new Error("End of chain - no handler could process the request");
  }
}
```

---

## Fase 2: Strategy Pattern para LLM

### Objetivo
Hacer extensible el sistema de LLM sin modificar código existente.

### Implementación

#### 2.1. Crear directorio para estrategias
```bash
mkdir -p src/core/strategies/llm
```

#### 2.2. Implementar el registry
**`src/core/strategies/llm/llm-provider-registry.ts`**
```typescript
import type { ILLMProvider, LLMConfig } from '../../contracts/llm-contracts';

export class LLMProviderRegistry {
  private providers: Map<string, ILLMProvider> = new Map();
  private defaultProvider?: ILLMProvider;
  
  registerProvider(name: string, provider: ILLMProvider): void {
    this.providers.set(name, provider);
    if (!this.defaultProvider) {
      this.defaultProvider = provider;
    }
  }
  
  unregisterProvider(name: string): void {
    this.providers.delete(name);
    if (this.defaultProvider?.getName() === name) {
      this.defaultProvider = Array.from(this.providers.values())[0];
    }
  }
  
  getProvider(name: string): ILLMProvider {
    const provider = this.providers.get(name);
    if (!provider) {
      throw new Error(`Provider not found: ${name}`);
    }
    return provider;
  }
  
  getDefaultProvider(): ILLMProvider {
    if (!this.defaultProvider) {
      throw new Error("No default provider configured");
    }
    return this.defaultProvider;
  }
  
  getProviderForModel(model: string): ILLMProvider {
    for (const provider of this.providers.values()) {
      if (provider.supports(model)) {
        return provider;
      }
    }
    return this.getDefaultProvider();
  }
  
  getAllProviders(): ILLMProvider[] {
    return Array.from(this.providers.values());
  }
  
  validateConfig(config: LLMConfig): boolean {
    const provider = this.getProviderForModel(config.model);
    return provider.validateConfig(config);
  }
}
```

#### 2.3. Adaptar proveedores existentes
**`src/core/strategies/llm/providers/deepseek-adapter.ts`**
```typescript
import type { ILLMProvider, GenerateOptions, GenerationResult } from '../../contracts/llm-contracts';
import { getDeepSeekProvider } from '../../../llm/providers/deepseek.provider';

export class DeepSeekProviderAdapter implements ILLMProvider {
  private readonly deepSeekProvider = getDeepSeekProvider();
  
  async generate(prompt: string, options?: GenerateOptions): Promise<GenerationResult> {
    // Adaptar interfaz de DeepSeekProvider a ILLMProvider
    const result = await this.deepSeekProvider.generate(prompt, options);
    return {
      content: result.content,
      usage: result.usage,
      model: result.model,
      timestamp: new Date(),
    };
  }
  
  supports(model: string): boolean {
    return model.toLowerCase().includes('deepseek');
  }
  
  validateConfig(config: any): boolean {
    return this.deepSeekProvider.validateConfig(config);
  }
  
  getName(): string {
    return 'deepseek';
  }
}
```

#### 2.4. Actualizar el servicio de LLM
**`src/core/llm/llm-service.ts`**
```typescript
import type { ILLMService, ILLMProvider, QueryRequest, Response } from '../contracts/llm-contracts';
import { LLMProviderRegistry } from '../strategies/llm/llm-provider-registry';

export class LLMService implements ILLMService {
  constructor(
    private providerRegistry: LLMProviderRegistry,
    private defaultModel: string = 'deepseek-chat'
  ) {}
  
  async generateResponse(query: QueryRequest, context: Context): Promise<Response> {
    const provider = this.providerRegistry.getProviderForModel(this.defaultModel);
    const result = await provider.generate(query.prompt, query.options);
    
    return {
      content: result.content,
      sources: context.sources,
      metadata: {
        provider: provider.getName(),
        model: result.model,
        usage: result.usage,
      },
    };
  }
  
  getCapabilities(): ProviderCapabilities {
    const provider = this.providerRegistry.getProviderForModel(this.defaultModel);
    return provider.getCapabilities?.() || {};
  }
  
  getProvider(): ILLMProvider {
    return this.providerRegistry.getProviderForModel(this.defaultModel);
  }
}
```

---

## Fase 3: Inyección de Dependencias

### Objetivo
Desacoplar servicios mediante inyección de dependencias.

### Implementación

#### 3.1. Crear contenedor de dependencias simple
**`src/composition/container.ts`**
```typescript
export interface DependencyToken<T> {
  id: string;
  type: 'singleton' | 'transient';
  factory: () => T;
}

export class DependencyContainer {
  private registrations = new Map<string, DependencyToken<any>>();
  private instances = new Map<string, any>();
  
  register<T>(token: DependencyToken<T>): void {
    this.registrations.set(token.id, token);
  }
  
  resolve<T>(id: string): T {
    const registration = this.registrations.get(id);
    if (!registration) {
      throw new Error(`Dependency not registered: ${id}`);
    }
    
    if (registration.type === 'singleton') {
      if (!this.instances.has(id)) {
        this.instances.set(id, registration.factory());
      }
      return this.instances.get(id);
    }
    
    // Transient: create new instance each time
    return registration.factory();
  }
  
  reset(): void {
    this.instances.clear();
  }
  
  isRegistered(id: string): boolean {
    return this.registrations.has(id);
  }
}
```

#### 3.2. Registrar servicios
**`src/composition/modules/core.module.ts`**
```typescript
import { DependencyContainer } from '../container';
import { LLMProviderRegistry } from '../../core/strategies/llm/llm-provider-registry';
import { LLMService } from '../../core/llm/llm-service';
import { DeepSeekProviderAdapter } from '../../core/strategies/llm/providers/deepseek-adapter';

export function registerCoreServices(container: DependencyContainer): void {
  // Registry
  container.register({
    id: 'llmProviderRegistry',
    type: 'singleton',
    factory: () => {
      const registry = new LLMProviderRegistry();
      registry.registerProvider('deepseek', new DeepSeekProviderAdapter());
      // Más providers se registran dinámicamente
      return registry;
    },
  });
  
  // Services
  container.register({
    id: 'llmService',
    type: 'singleton',
    factory: () => new LLMService(
      container.resolve('llmProviderRegistry'),
      'deepseek-chat'
    ),
  });
}
```

#### 3.3. Actualizar servicios para usar inyección
**`src/core/services/retrieval/retrieval-service.ts`**
```typescript
import type { IRetrievalService, IVectorStore, IKnowledgeService } from '../../contracts/retrieval-contracts';

export class RetrievalService implements IRetrievalService {
  constructor(
    private vectorStore: IVectorStore,
    private knowledgeService: IKnowledgeService,
    private config: RetrievalConfig
  ) {}
  
  async retrieve(query: Query, options: RetrievalOptions): Promise<RetrievalResult> {
    // Usar dependencias inyectadas
    const vector = await this.generateEmbedding(query.text);
    const results = await this.vectorStore.search(vector, options);
    
    if (this.config.enableKnowledgeInference) {
      const knowledgeResults = await this.knowledgeService.processQuery({
        query: query,
        context: results,
      });
      return this.combineResults(results, knowledgeResults);
    }
    
    return { chunks: results };
  }
  
  private async generateEmbedding(text: string): Promise<Vector> {
    // ... lógica de generación de embedding
    return [];
  }
  
  private combineResults(
    vectorResults: SearchResult[],
    knowledgeResults: KnowledgeResponse
  ): RetrievalResult {
    // ... lógica de combinación
    return { chunks: vectorResults, knowledge: knowledgeResults };
  }
  
  async initialize(config: RetrievalConfig): Promise<void> {
    this.config = config;
    await this.vectorStore.initialize(config.storeConfig);
  }
  
  getCapabilities(): RetrievalCapabilities {
    return {
      vectorSearch: true,
      knowledgeInference: this.config.enableKnowledgeInference,
      reranking: this.config.enableReranking,
      contextWindow: this.config.contextWindowSize > 0,
    };
  }
}
```

---

## Fase 4: Pipeline Pattern

### Objetivo
Convertir `QueryEngine` en un pipeline de handlers especializados.

### Implementación

#### 4.1. Crear handlers especializados
**`src/core/pipeline/handlers/analysis-handler.ts`**
```typescript
import { AbstractQueryHandler } from '../../contracts/handler-contracts';

export class AnalysisHandler extends AbstractQueryHandler {
  async handle(request: QueryRequest, context: QueryContext): Promise<QueryResponse> {
    // Análisis de la query
    const analysis = await this.analyzeQuery(request.query);
    context.analysis = analysis;
    
    return this.passToNext(request, context);
  }
  
  canHandle(request: QueryRequest): boolean {
    return !request.skipAnalysis;
  }
  
  getPriority(): number {
    return 100; // First in pipeline
  }
  
  private async analyzeQuery(query: string): Promise<QueryAnalysis> {
    // ... lógica de análisis
    return {
      intent: 'informational',
      entities: [],
      complexity: 'low',
      requiresReasoning: false,
    };
  }
}
```

**`src/core/pipeline/handlers/retrieval-handler.ts`**
```typescript
import { AbstractQueryHandler } from '../../contracts/handler-contracts';
import type { IRetrievalService } from '../../contracts/retrieval-contracts';

export class RetrievalHandler extends AbstractQueryHandler {
  constructor(private retrievalService: IRetrievalService) {
    super();
  }
  
  async handle(request: QueryRequest, context: QueryContext): Promise<QueryResponse> {
    const results = await this.retrievalService.retrieve(
      request.query,
      request.retrievalOptions
    );
    
    context.retrievalResults = results;
    
    return this.passToNext(request, context);
  }
  
  canHandle(request: QueryRequest): boolean {
    return !request.skipRetrieval;
  }
  
  getPriority(): number {
    return 200; // Second in pipeline
  }
}
```

**`src/core/pipeline/handlers/knowledge-handler.ts`**
```typescript
import { AbstractQueryHandler } from '../../contracts/handler-contracts';
import type { IKnowledgeService } from '../../contracts/retrieval-contracts';

export class KnowledgeHandler extends AbstractQueryHandler {
  constructor(private knowledgeService: IKnowledgeService) {
    super();
  }
  
  async handle(request: QueryRequest, context: QueryContext): Promise<QueryResponse> {
    if (context.analysis?.requiresReasoning) {
      const knowledgeResponse = await this.knowledgeService.processQuery({
        query: request.query,
        context: context.retrievalResults,
      });
      
      context.knowledgeResults = knowledgeResponse;
    }
    
    return this.passToNext(request, context);
  }
  
  canHandle(request: QueryRequest): boolean {
    return context.analysis?.requiresReasoning === true;
  }
  
  getPriority(): number {
    return 300; // Third in pipeline
  }
}
```

#### 4.2. Crear builder del pipeline
**`src/core/pipeline/query-pipeline-builder.ts`**
```typescript
import { IQueryHandler } from '../contracts/handler-contracts';

export class QueryPipelineBuilder {
  private handlers: IQueryHandler[] = [];
  
  addHandler(handler: IQueryHandler): QueryPipelineBuilder {
    this.handlers.push(handler);
    return this;
  }
  
  addHandlers(handlers: IQueryHandler[]): QueryPipelineBuilder {
    this.handlers.push(...handlers);
    return this;
  }
  
  build(): IQueryHandler {
    if (this.handlers.length === 0) {
      throw new Error("Pipeline must have at least one handler");
    }
    
    // Sort by priority
    this.handlers.sort((a, b) => a.getPriority() - b.getPriority());
    
    // Chain them together
    for (let i = 0; i < this.handlers.length - 1; i++) {
      this.handlers[i].setNext(this.handlers[i + 1]);
    }
    
    return this.handlers[0];
  }
  
  clear(): void {
    this.handlers = [];
  }
}
```

#### 4.3. Actualizar QueryEngine
**`src/core/query/query-engine.ts`**
```typescript
import type { IQueryHandler, QueryRequest, QueryResponse } from '../contracts/handler-contracts';
import { QueryPipelineBuilder } from '../pipeline/query-pipeline-builder';

export class QueryEngine {
  constructor(
    private pipeline: IQueryHandler,
    private defaultContext: QueryContext = {}
  ) {}
  
  async query(request: QueryRequest, context?: QueryContext): Promise<QueryResponse> {
    const executionContext = {
      ...this.defaultContext,
      ...context,
      startTime: new Date(),
    };
    
    return this.pipeline.handle(request, executionContext);
  }
  
  static createWithDefaults(
    retrievalService: IRetrievalService,
    knowledgeService: IKnowledgeService,
    llmService: ILLMService
  ): QueryEngine {
    const builder = new QueryPipelineBuilder();
    
    const pipeline = builder
      .addHandler(new AnalysisHandler())
      .addHandler(new RetrievalHandler(retrievalService))
      .addHandler(new KnowledgeHandler(knowledgeService))
      .addHandler(new SynthesisHandler(llmService))
      .build();
    
    return new QueryEngine(pipeline);
  }
}
```

---

## Fase 5: Event Bus

### Objetivo
Implementar comunicación desacoplada entre servicios.

### Implementación

#### 5.1. Crear Event Bus
**`src/core/events/event-bus.ts`**
```typescript
export interface IEventHandler<T = any> {
  handle(event: T): void | Promise<void>;
}

export interface IEventBus {
  emit<T>(eventName: string, data: T): void | Promise<void>;
  on<T>(eventName: string, handler: IEventHandler<T>): void;
  off<T>(eventName: string, handler: IEventHandler<T>): void;
  once<T>(eventName: string, handler: IEventHandler<T>): void;
}

export class EventBus implements IEventBus {
  private handlers: Map<string, Set<IEventHandler>> = new Map();
  
  emit<T>(eventName: string, data: T): void {
    const eventHandlers = this.handlers.get(eventName);
    if (eventHandlers) {
      for (const handler of eventHandlers) {
        try {
          handler.handle(data);
        } catch (error) {
          console.error(`Error in event handler for ${eventName}:`, error);
        }
      }
    }
  }
  
  async emitAsync<T>(eventName: string, data: T): Promise<void> {
    const eventHandlers = this.handlers.get(eventName);
    if (eventHandlers) {
      const promises = Array.from(eventHandlers).map(handler => {
        try {
          return Promise.resolve(handler.handle(data));
        } catch (error) {
          console.error(`Error in event handler for ${eventName}:`, error);
          return Promise.resolve();
        }
      });
      
      await Promise.all(promises);
    }
  }
  
  on<T>(eventName: string, handler: IEventHandler<T>): void {
    if (!this.handlers.has(eventName)) {
      this.handlers.set(eventName, new Set());
    }
    this.handlers.get(eventName)!.add(handler as IEventHandler);
  }
  
  off<T>(eventName: string, handler: IEventHandler<T>): void {
    const eventHandlers = this.handlers.get(eventName);
    if (eventHandlers) {
      eventHandlers.delete(handler as IEventHandler);
      if (eventHandlers.size === 0) {
        this.handlers.delete(eventName);
      }
    }
  }
  
  once<T>(eventName: string, handler: IEventHandler<T>): void {
    const onceHandler: IEventHandler<T> = {
      handle: (data: T) => {
        handler.handle(data);
        this.off(eventName, onceHandler);
      },
    };
    
    this.on(eventName, onceHandler);
  }
  
  clear(): void {
    this.handlers.clear();
  }
}
```

#### 5.2. Implementar eventos de dominio
**`src/core/events/domain-events.ts`**
```typescript
export interface DocumentIndexedEvent {
  documentId: string;
  projectId: string;
  timestamp: Date;
  chunkCount: number;
}

export interface QueryProcessedEvent {
  queryId: string;
  projectId: string;
  timestamp: Date;
  responseTimeMs: number;
  sourceCount: number;
}

export interface KnowledgeInferredEvent {
  inferenceId: string;
  queryId: string;
  statement: string;
  confidence: number;
  evidence: string[];
  timestamp: Date;
}
```

#### 5.3. Integrar con servicios
**`src/core/services/document-indexing-service.ts`**
```typescript
import type { IEventBus } from '../events/event-bus';
import type { DocumentIndexedEvent } from '../events/domain-events';

export class DocumentIndexingService {
  constructor(
    private eventBus: IEventBus,
    private storageService: IStorageService
  ) {}
  
  async indexDocument(document: Document): Promise<void> {
    const startTime = Date.now();
    
    try {
      const chunks = await this.chunkDocument(document);
      await this.storeChunks(chunks);
      await this.updateKnowledgeGraph(chunks);
      
      const duration = Date.now() - startTime;
      
      // Emitir evento
      const event: DocumentIndexedEvent = {
        documentId: document.id,
        projectId: document.projectId,
        timestamp: new Date(),
        chunkCount: chunks.length,
      };
      
      await this.eventBus.emitAsync('document.indexed', event);
      
    } catch (error) {
      await this.eventBus.emitAsync('document.indexing.failed', {
        documentId: document.id,
        error: error.message,
        timestamp: new Date(),
      });
      throw error;
    }
  }
  
  private async chunkDocument(document: Document): Promise<Chunk[]> {
    // ... lógica de chunking
    return [];
  }
  
  private async storeChunks(chunks: Chunk[]): Promise<void> {
    // ... lógica de almacenamiento
  }
  
  private async updateKnowledgeGraph(chunks: Chunk[]): Promise<void> {
    // ... lógica de actualización de grafo
  }
}
```

---

## Guía de Refactorización

### Orden de Implementación
1. **Interfaces** → Definir todos los contratos
2. **Registry** → Implementar sistemas de registro dinámico
3. **Inyección** → Crear contenedor y migrar servicios
4. **Pipeline** → Convertir QueryEngine
5. **Eventos** → Implementar comunicación desacoplada

### Buenas Prácticas
- **No romper APIs públicas** durante la migración
- **Mantener backward compatibility** con wrappers temporales
- **Testear exhaustivamente** cada fase
- **Documentar** nuevos patrones y uso

### Patrones de Migración
1. **Wrapper temporal**: 
   ```typescript
   // Nuevo servicio
   class NewRetrievalService implements IRetrievalService { ... }
   
   // Wrapper para mantener compatibilidad
   class RetrievalServiceWrapper {
     constructor(private newService: IRetrievalService) {}
     
     // Métodos antiguos que delegan al nuevo
     legacyMethod() {
       return this.newService.modernMethod();
     }
   }
   ```

2. **Feature flags**:
   ```typescript
   if (process.env.NEW_ARCHITECTURE_ENABLED) {
     return new QueryEngine(pipeline);
   } else {
     return legacyQueryEngine();
   }
   ```

---

## Pruebas y Validación

### Pruebas Unitarias
- Cada handler debe ser probado individualmente
- Cada servicio debe ser probado con mocks de sus dependencias
- Cada contrato debe tener pruebas de conformidad

### Pruebas de Integración
- Pipeline completo debe funcionar
- Inyección de dependencias debe resolver correctamente
- Eventos deben propagarse como se espera

### Pruebas de Regresión
- Funcionalidad existente debe seguir trabajando
- Performance no debe degradarse significativamente
- API pública debe mantener compatibilidad

---

**Guía creada**: 2026-03-05  
**Estado**: Lista para implementación
