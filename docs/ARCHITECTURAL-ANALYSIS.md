# Análisis Arquitectural - RoboRAG

## 📋 Resumen Ejecutivo

Este documento analiza la arquitectura actual de RoboRAG identificando violaciones a los principios SOLID y proponiendo refactorizaciones basadas en patrones de diseño establecidos.

**Fecha del análisis**: 2026-03-05  
**Archivos analizados**: 83 archivos TypeScript  
**Estado**: Deuda técnica acumulada, necesita refactorización estructural

---

## 🎯 Principios SOLID - Estado Actual

### S - Single Responsibility Principle (SRP)
**Estado**: ⚠️ VIOLADO en múltiples clases

**Problemas identificados**:

1. **QueryEngine** (`src/core/query/query-engine.ts`)
   - Hace: retrieval, reasoning, prompt building, response processing
   - Debería: Orquestar, no implementar todo

2. **KnowledgeIntegrationService** (`src/core/knowledge/knowledge-integration.ts`)
   - Hace: 6 responsabilidades diferentes (analysis, retrieval, inference, synthesis, response, feedback)
   - Líneas: ~540 líneas

3. **RetrievalService** (`src/core/query/retrieval.service.ts`)
   - Hace: vector search, reranking, deduplication, knowledge inference, context window
   - Violación clara de SRP

### O - Open/Closed Principle (OCP)
**Estado**: ❌ FUERTEMENTE VIOLADO

**Problemas identificados**:

1. **ParserFactory** (`src/core/parser/parser.factory.ts`)
   ```typescript
   // Para agregar un parser nuevo, hay que MODIFICAR la clase
   static getParser(type: DocumentType): DocumentParser {
     switch (type) {
       case "code": return new SemanticCodeParser(); // MODIFICACIÓN
       // ... más cases
     }
   }
   ```

2. **LLM Service** (`src/core/llm/llm.service.ts`)
   - Agregar un nuevo provider requiere modificar el servicio
   - No hay registro dinámico de providers

3. **Chunking Strategies**
   - `DocumentProcessor` tiene lógica de selección de chunker hardcodeada
   - Agregar nueva estrategia requiere modificar el procesador

### L - Liskov Substitution Principle (LSP)
**Estado**: ✅ GENERALMENTE CUMPLIDO

**Observaciones**:
- Los parsers implementan `DocumentParser` correctamente
- Los providers de LLM siguen una interfaz común
- ⚠️ **Problema**: `SemanticCodeParser` vs `CodeParser` - duplicación de responsabilidades

### I - Interface Segregation Principle (ISP)
**Estado**: ⚠️ VIOLADO

**Problemas**:

1. **DocumentParser interface**
   ```typescript
   interface DocumentParser {
     parse(input: Buffer | string, fileName?: string): Promise<ParsedDocument>;
     canParse(input: Buffer | string, fileName?: string): boolean;
   }
   ```
   - Todos los parsers deben implementar `canParse` aunque no lo usen
   - `canParse` debería ser responsabilidad de un `ParserDetector`

2. **KnowledgeResponse** tiene demasiados campos opcionales
   - Muchos consumidores no necesitan todos los campos

### D - Dependency Inversion Principle (DIP)
**Estado**: ❌ FUERTEMENTE VIOLADO

**Problemas críticos**:

1. **Dependencias directas a implementaciones concretas**:
   ```typescript
   // En RetrievalService
   private knowledgeService = getKnowledgeIntegrationService(); // Concreto
   private vectorStorePromise = getVectorStore(); // Concreto
   ```

2. **No hay inyección de dependencias** - Todo usa singletons globales

3. **Acoplamiento alto**:
   - `QueryEngine` depende de `RetrievalService` concreto
   - `RetrievalService` depende de `VectorStore` concreto
   - No se pueden mockear fácilmente para tests

---

## 🔍 Análisis de Patrones de Diseño

### Patrones Actuales (Bien implementados)

1. **Factory Method** - `ParserFactory` ✅
2. **Singleton** - Todos los servicios ✅ (aunque excesivo)
3. **Strategy** - Chunking strategies ✅ (parcialmente)

### Patrones Faltantes (Necesarios)

1. **Strategy** - No aplicado en:
   - LLM Providers (usa switch/case)
   - Embedding Providers
   - Retrieval Strategies

2. **Chain of Responsibility** - No aplicado en:
   - Pipeline de procesamiento de queries
   - Pipeline de ingestión de documentos

3. **Decorator** - No aplicado en:
   - Enriquecimiento de retrieval (podría ser decorador)
   - Logging de servicios

4. **Observer** - No aplicado en:
   - Eventos del sistema (settings cambiados, documento indexado)
   - Notificaciones entre componentes

5. **Adapter** - No aplicado en:
   - Abstracción sobre LanceDB/SQLite
   - Abstracción sobre LLM providers

---

## 🚨 Problemas Arquitectónicos Críticos

### 1. God Classes

| Clase | Líneas | Responsabilidades | Severidad |
|-------|--------|-------------------|-----------|
| `KnowledgeIntegrationService` | ~540 | 6+ | 🔴 Crítica |
| `QueryEngine` | ~412 | 5+ | 🔴 Crítica |
| `RetrievalService` | ~350 | 5+ | 🔴 Crítica |
| `DocumentProcessor` | ~280 | 4 | 🟠 Alta |

### 2. Acoplamiento Circular

```
QueryEngine → RetrievalService → KnowledgeIntegrationService
      ↑                                    ↓
      └────── PromptBuilder ←──────────────┘
```

### 3. Duplicación de Código

- **Parsing de código**: `CodeParser` vs `SemanticCodeParser`
- **Logging**: Patrones similares repetidos en múltiples servicios
- **Manejo de errores**: Try/catch con logging idéntico en muchos lugares

### 4. Dificultad para Testing

- No se pueden mockear dependencias (acoplamiento a concretos)
- Singletons dificultan tests paralelos
- Tests de integración requieren toda la infraestructura

---

## 💡 Propuesta de Refactorización

### Fase 1: Inyección de Dependencias (DIP)

**Objetivo**: Desacoplar servicios mediante interfaces e inyección

```typescript
// ANTES (acoplado)
class RetrievalService {
  private vectorStore = getVectorStore();
  private knowledgeService = getKnowledgeIntegrationService();
}

// DESPUÉS (desacoplado)
interface IVectorStore {
  search(query: Vector, options: SearchOptions): Promise<SearchResult[]>;
}

interface IKnowledgeService {
  processQuery(query: KnowledgeQuery): Promise<KnowledgeResponse>;
}

class RetrievalService {
  constructor(
    private vectorStore: IVectorStore,
    private knowledgeService: IKnowledgeService,
    private config: RetrievalConfig
  ) {}
}
```

### Fase 2: Strategy Pattern (OCP)

**Objetivo**: Permitir extensión sin modificación

```typescript
// Estrategia de LLM
interface LLMProvider {
  generate(prompt: string, options: GenerateOptions): Promise<string>;
  supports(model: string): boolean;
}

class LLMProviderRegistry {
  private providers: LLMProvider[] = [];
  
  register(provider: LLMProvider): void {
    this.providers.push(provider);
  }
  
  getProvider(model: string): LLMProvider {
    return this.providers.find(p => p.supports(model)) 
      ?? throw new Error(`No provider for ${model}`);
  }
}

// Uso
const registry = new LLMProviderRegistry();
registry.register(new DeepSeekProvider());
registry.register(new OpenAIProvider());
// Nuevo provider = solo registrar, sin modificar código existente
```

### Fase 3: Chain of Responsibility (SRP)

**Objetivo**: Pipeline de procesamiento desacoplado

```typescript
interface QueryHandler {
  setNext(handler: QueryHandler): QueryHandler;
  handle(request: QueryRequest): Promise<QueryResponse>;
}

abstract class AbstractQueryHandler implements QueryHandler {
  private nextHandler?: QueryHandler;
  
  setNext(handler: QueryHandler): QueryHandler {
    this.nextHandler = handler;
    return handler;
  }
  
  async handle(request: QueryRequest): Promise<QueryResponse> {
    if (this.nextHandler) {
      return this.nextHandler.handle(request);
    }
    throw new Error("End of chain");
  }
}

// Handlers específicos
class AnalysisHandler extends AbstractQueryHandler { }
class RetrievalHandler extends AbstractQueryHandler { }
class KnowledgeEnrichmentHandler extends AbstractQueryHandler { }
class SynthesisHandler extends AbstractQueryHandler { }

// Pipeline
const pipeline = new AnalysisHandler();
pipeline
  .setNext(new RetrievalHandler())
  .setNext(new KnowledgeEnrichmentHandler())
  .setNext(new SynthesisHandler());
```

### Fase 4: Observer Pattern (Desacoplamiento)

**Objetivo**: Comunicación entre componentes sin acoplamiento directo

```typescript
interface EventBus {
  emit(event: string, data: unknown): void;
  on(event: string, handler: (data: unknown) => void): void;
}

// Uso
class DocumentIndexingService {
  constructor(private eventBus: EventBus) {}
  
  async indexDocument(doc: Document) {
    // ... indexar
    this.eventBus.emit('document:indexed', { docId: doc.id });
  }
}

class KnowledgeGraphService {
  constructor(private eventBus: EventBus) {
    this.eventBus.on('document:indexed', this.onDocumentIndexed.bind(this));
  }
  
  private onDocumentIndexed(data: { docId: string }) {
    // Actualizar grafo
  }
}
```

---

## 📁 Estructura de Directorios Propuesta

```
src/
├── core/
│   ├── contracts/           # Interfaces (DIP)
│   │   ├── IVectorStore.ts
│   │   ├── ILLMProvider.ts
│   │   ├── IKnowledgeService.ts
│   │   └── ...
│   │
│   ├── strategies/          # Implementaciones intercambiables (OCP)
│   │   ├── llm/
│   │   │   ├── deepseek.provider.ts
│   │   │   ├── openai.provider.ts
│   │   │   └── registry.ts
│   │   ├── chunking/
│   │   ├── embeddings/
│   │   └── retrieval/
│   │
│   ├── pipeline/            # Chain of Responsibility (SRP)
│   │   ├── handlers/
│   │   │   ├── analysis.handler.ts
│   │   │   ├── retrieval.handler.ts
│   │   │   └── synthesis.handler.ts
│   │   └── pipeline.builder.ts
│   │
│   ├── services/            # Servicios concretos (inyectados)
│   │   ├── query/
│   │   ├── retrieval/
│   │   └── knowledge/
│   │
│   └── events/              # Observer pattern
│       ├── event-bus.ts
│       └── handlers/
│
├── infrastructure/          # Adaptadores (Adapter pattern)
│   ├── persistence/
│   │   ├── lancedb.adapter.ts
│   │   └── sqlite.adapter.ts
│   └── external/
│       ├── unstructured.adapter.ts
│       └── llamaindex.adapter.ts
│
└── composition/             # Wiring/Dependency Injection
    ├── container.ts
    └── modules/
```

---

## 🎯 Plan de Refactorización Gradual

### Sprint A: Interfaces y Contratos (1 semana)
- [ ] Crear `src/core/contracts/` con todas las interfaces
- [ ] Definir `ILLMProvider`, `IVectorStore`, `IKnowledgeService`
- [ ] No cambiar implementaciones todavía

### Sprint B: Strategy Pattern para LLM (3-4 días)
- [ ] Crear `LLMProviderRegistry`
- [ ] Refactorizar providers existentes a la nueva interfaz
- [ ] Migrar `LLMService` a usar el registry

### Sprint C: Inyección de Dependencias (1 semana)
- [ ] Crear container DI simple
- [ ] Refactorizar `RetrievalService` con inyección
- [ ] Refactorizar `QueryEngine` con inyección

### Sprint D: Pipeline Pattern (1 semana)
- [ ] Crear base de `QueryHandler`
- [ ] Migrar lógica de `QueryEngine` a handlers
- [ ] Implementar chain de procesamiento

### Sprint E: Event Bus (3-4 días)
- [ ] Implementar `EventBus`
- [ ] Migrar comunicación entre servicios a eventos
- [ ] Eliminar dependencias circulares

**Total estimado**: 4-5 semanas de refactorización gradual

---

## ✅ Beneficios Esperados

1. **Testabilidad**: Podemos mockear cualquier dependencia
2. **Extensibilidad**: Nuevos features sin tocar código existente
3. **Mantenibilidad**: Cada clase tiene una responsabilidad clara
4. **Paralelización**: Desarrollo independiente por módulos
5. **Debugging**: Flujo de datos claro y trazable

---

## 📚 Referencias

- [SOLID Principles](https://en.wikipedia.org/wiki/SOLID)
- [Strategy Pattern](https://refactoring.guru/design-patterns/strategy)
- [Chain of Responsibility](https://refactoring.guru/design-patterns/chain-of-responsibility)
- [Dependency Injection](https://martinfowler.com/articles/injection.html)

---

*Análisis creado: 2026-03-05*  
*Próximo paso: Decidir si comenzamos refactorización antes de FASE 4*
