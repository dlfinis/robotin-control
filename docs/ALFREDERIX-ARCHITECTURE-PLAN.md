# Alfrederix: Plan de Arquitectura Desacoplada

## Análisis Ejecutivo

### Estado Actual del Sistema (RoboRAG)

El proyecto actual tiene una arquitectura monolítica con las siguientes características:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           MONOLITHO ACTUAL                                  │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌──────────────┐    ┌──────────────────────────────────────────────┐       │
│  │   Frontend   │───▶│         Backend API + CLI (main.ts)          │       │
│  │   (Vue.js)   │◀───│  ~2,500 LOC - Bun HTTP Server + Lógica       │       │
│  └──────────────┘    └──────────────────────────────────────────────┘       │
│                               │                                             │
│              ┌────────────────┼────────────────┐                            │
│              ▼                ▼                ▼                            │
│       ┌──────────┐    ┌───────────┐    ┌────────────┐                       │
│       │ SQLite   │    │ Vector    │    │ In-Memory  │                       │
│       │Metadata  │    │ LanceDB   │    │    KG      │                       │
│       └──────────┘    └───────────┘    └────────────┘                       │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

**Problemas identificados:**

1. **Acoplamiento UI-Negocio**: El archivo `main.ts` (2,500+ LOC) mezcla:
   - Servidor HTTP Bun (API REST)
   - Servidor de archivos estáticos (SPA)
   - Lógica de negocio completa (RAG, embeddings, knowledge graph)
   - Gestión de sesiones y proyectos

2. **Dependencia Frontend-Backend**: El frontend Vue (`web/`) asume que el backend sirve:
   - API REST en `/api/*`
   - Archivos estáticos de `web/dist/`
   - SPA fallback para rutas

3. **No hay separación de contextos**: El CLI y la API comparten estado en memoria

4. **Escalabilidad limitada**: No puede desplegarse como servicio independiente

---

## Visión de Alfrederix: Arquitectura Desacoplada

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                    ARQUITECTURA ALFREDERIX (Target)                                 │
├─────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                     │
│  ┌─────────────────────────────────────────────────────────────────────────────┐    │
│  │                         ALFREDERIX CORE (Backend)                           │    │
│  │                    ┌─────────────────────────────────┐                      │    │
│  │                    │      API Gateway (HTTP)         │                      │    │
│  │                    │   ┌─────────────────────────┐   │                      │    │
│  │                    │   │  REST / GraphQL / gRPC  │   │                      │    │
│  │                    │   │  Auth / Rate Limiting   │   │                      │    │
│  │                    │   └─────────────────────────┘   │                      │    │
│  │                    └──────────────┬──────────────────┘                      │    │
│  │                                   │                                         │    │
│  │         ┌─────────────────────────┼─────────────────────────┐               │    │
│  │         ▼                         ▼                         ▼               │    │
│  │  ┌──────────────┐        ┌────────────────┐        ┌────────────────┐       │    │
│  │  │  INGESTIÓN   │        │  PROCESSING    │        │   RETRIEVAL    │       │    │
│  │  │  ├─YouTube   │        │  ├─Chunking    │        │  ├─Vector       │       │    │
│  │  │  ├─Documents │───────▶│  ├─Embeddings  │───────▶│  ├─Graph        │       │    │
│  │  │  ├─Audio     │        │  ├─KG Build    │        │  ├─Hybrid       │       │    │
│  │  │  └─Video     │        │  ├─Multimodal  │        │  └─Reranking    │       │    │
│  │  └──────────────┘        └────────────────┘        └────────────────┘       │    │
│  │                                                                               │    │
│  │  ┌─────────────────────────────────────────────────────────────────────────┐  │    │
│  │  │                    GENERATION & REASONING                               │  │    │
│  │  │  ├─RAG 2.0 Pipeline (Recursive, Self-RAG, Agentic)                      │  │    │
│  │  │  ├─Sequential Reasoner                                                  │  │    │
│  │  │  ├─Anti-Hallucination Stack (CoVe, Grounding, Citations)               │  │    │
│  │  │  └─Multi-Modal Fusion (Text + Video + Audio)                           │  │    │
│  │  └─────────────────────────────────────────────────────────────────────────┘  │    │
│  │                                                                               │    │
│  │                    ┌─────────────────────────────────┐                      │    │
│  │                    │    MEMORY & PERSONALIZATION     │                      │    │
│  │                    │  ├─User Profiles (KG nodes)      │                      │    │
│  │                    │  ├─Conversation Memory           │                      │    │
│  │                    │  └─Adaptive Learning             │                      │    │
│  │                    └─────────────────────────────────┘                      │    │
│  └─────────────────────────────────────────────────────────────────────────────┘    │
│                                          ▲                                          │
│           ┌──────────────────────────────┼──────────────────────────────┐            │
│           │                              │                              │            │
│           ▼                              ▼                              ▼            │
│  ┌──────────────┐              ┌──────────────────┐            ┌──────────────┐       │
│  │   CLI Tool   │              │   Web Frontend   │            │  External    │       │
│  │   (Bun)      │              │   (Vue.js)       │            │  Agents/APIs │       │
│  │              │              │                  │            │              │       │
│  │  robotin     │              │  Independent     │            │  MCP/HTTP    │       │
│  │  alfrederix  │              │  Deployment      │            │              │       │
│  └──────────────┘              └──────────────────┘            └──────────────┘       │
│                                                                                       │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

---

## Análisis del Documento de Investigación

### Técnicas de RAG 2.0 identificadas en el documento que debemos implementar:

| Técnica | Estado en RoboRAG | Prioridad Alfrederix |
|---------|-------------------|---------------------|
| **Hybrid RAG** (Vector + BM25) | ✅ Parcial | Alta - Mejorar fusión RRF |
| **Recursive RAG** (Multi-hop) | ⚠️ Básico (Sequential) | Alta - Expandir iteraciones |
| **Self-RAG** (Decisión autónoma) | ❌ No existe | Media - Implementar |
| **Agentic RAG** (Orquestación) | ⚠️ LangGraph básico | Alta - Expandir |
| **Knowledge Graph** | ⚠️ En memoria simple | Alta - Neo4j real |
| **Parent-Child Chunks** | ❌ No existe | Alta - Implementar |
| **Multimodal** (Video/Audio) | ❌ No existe | Media - YouTube |
| **Contextual Embeddings** (CLM) | ❌ No existe | Media - Futuro |
| **Memory de Usuario** | ❌ Parcial (Sesiones) | Alta - KG profiles |

### Técnicas Anti-Alucinaciones del documento:

1. **Chain-of-Verification (CoVe)** - No implementado
2. **Citations obligatorias** - Parcial (falta estructura)
3. **Confidence scoring** - Básico
4. **Source trazability** - Parcial (falta grafo real)
5. **Temperature adaptativa** - No implementado
6. **Rejection por insuficiencia** - Parcial

---

## Estrategia de Desacoplamiento

### Fase 1: Extracción del Core de Negocio

**Objetivo**: Separar la lógica de negocio del servidor HTTP

```
Antes:
src/
├── main.ts (2,500 LOC - HTTP + Business)
├── api/
│   └── server.ts (Hono - no se usa actualmente)
└── cli/
    └── index.ts

Después:
src/
├── main.ts (entry point - 100 LOC)
├── alfrederix/           ← NUEVO: Core de Negocio
│   ├── index.ts          ← Exporta createAlfrederix()
│   ├── core/
│   │   ├── ingestion/
│   │   ├── processing/
│   │   ├── storage/
│   │   ├── retrieval/
│   │   └── generation/
│   └── types/
├── api/
│   └── server.ts         ← Solo HTTP, sin lógica
├── cli/
│   └── index.ts          ← Usa alfrederix/core
└── web/                  ← Sin cambios iniciales
```

### Fase 2: Interfaz Unificada (CLI + API)

**Patrón**: Command/Query Handler con Inyección de Dependencias

```typescript
// src/alfrederix/core/interfaces/alfrederix.interface.ts
export interface AlfrederixCore {
  // Ingestión
  ingestDocument(projectId: string, file: File): Promise<IngestionResult>;
  ingestYouTube(projectId: string, url: string): Promise<IngestionResult>;
  
  // Consulta
  query(request: QueryRequest): Promise<QueryResult>;
  streamQuery(request: QueryRequest, callbacks: StreamCallbacks): Promise<void>;
  
  // Gestión de conocimiento
  getKnowledgeGraph(projectId: string): Promise<KnowledgeGraph>;
  expandKnowledge(query: string, context: Context): Promise<ExpansionResult>;
  
  // Configuración
  setInferenceLevel(level: InferenceLevel): void;
  setPersonality(personality: PersonalityType): void;
}

// Implementación que puede usarse desde CLI y API
export function createAlfrederix(config: AlfrederixConfig): AlfrederixCore;
```

### Fase 3: Desacoplamiento Frontend-Backend

**Problema actual**: El frontend espera:
- API en el mismo origen (o configurable)
- Server-Sent Events para streaming
- WebSockets para logs (actualmente SSE)

**Solución**: API Contract independiente

```typescript
// shared/api-contract.ts - Usado por frontend y backend
export interface AlfrederixAPI {
  // Projects
  "GET /api/projects": () => Project[];
  "POST /api/projects": (body: CreateProject) => Project;
  
  // Query
  "POST /api/query": (body: QueryRequest) => QueryResponse;
  "POST /api/query/stream": (body: QueryRequest) => Stream<ResponseChunk>;
  
  // Knowledge
  "GET /api/knowledge/graph/:projectId": () => KnowledgeGraph;
  "POST /api/knowledge/query": (body: KnowledgeQuery) => KnowledgeResult;
}
```

### Fase 4: Preparación para Despliegue Independiente

**Configuración por entorno**:

```typescript
// config/modes.ts
export const ALFREDERIX_MODES = {
  // Modo actual: todo en uno
  monolith: {
    serveStatic: true,
    apiPort: 3456,
    database: 'local-sqlite',
  },
  
  // Modo API standalone
  api: {
    serveStatic: false,
    apiPort: Number(process.env.PORT) || 3000,
    database: process.env.DATABASE_URL || 'local-sqlite',
    cors: {
      origins: process.env.CORS_ORIGINS?.split(',') || ['http://localhost:5173'],
    },
  },
  
  // Modo CLI
  cli: {
    apiUrl: process.env.ALFREDERIX_API_URL, // Si se conecta a API remota
    localMode: !process.env.ALFREDERIX_API_URL, // Si es standalone
  },
};
```

---

## Plan de Implementación

### Sprint 1: Fundamentos de Desacoplamiento (2 semanas)

**Objetivos**:
1. Extraer `AlfrederixCore` del monolito
2. Crear interfaz unificada CLI/API
3. Mantener compatibilidad 100% con frontend actual

**Tareas**:

```
├── Crear src/alfrederix/
│   ├── core/
│   │   ├── ingestion/        ← Mover lógica de main.ts
│   │   ├── retrieval/        ← QueryEngine + RetrievalService
│   │   ├── generation/       ← LLM + PromptBuilder
│   │   └── knowledge/        ← Knowledge Graph
│   ├── interfaces/
│   │   └── alfrederix.interface.ts
│   └── factory.ts            ← createAlfrederix()
│
├── Refactor src/main.ts
│   └── Usar AlfrederixCore en lugar de lógica inline
│
├── Refactor src/cli/index.ts
│   └── Usar AlfrederixCore
│
└── Tests de regresión
    └── Verificar que todo funciona igual
```

### Sprint 2: Knowledge Graph Real (2 semanas)

**Objetivos**: Implementar KG con Neo4j como propone el documento Alfrederix

**Tareas**:
- Integrar Neo4j (community edition o AuraDB)
- Implementar schema: Source → Parent → Child → Entity
- Migrar KG en memoria a Neo4j
- Implementar navegación de grafo para retrieval

### Sprint 3: RAG 2.0 - Técnicas Avanzadas (3 semanas)

**Objetivos**: Implementar técnicas del documento

**Tareas**:
1. **Parent-Child Chunks**
   - Chunking jerárquico (512/140 chars)
   - Embeddings solo en child
   - Recuperación con contexto amplio

2. **Hybrid Retrieval Mejorado**
   - Reciprocal Rank Fusion (RRF)
   - BM25 + Vector con pesos ajustables
   - Cross-encoder reranking

3. **Recursive RAG**
   - Multi-hop reasoning
   - Query decomposition
   - Iterative retrieval

4. **Anti-Alucinaciones Stack**
   - Chain-of-Verification
   - Citations estructuradas
   - Temperature adaptativa
   - Confidence scoring mejorado

### Sprint 4: Multimodal YouTube (2 semanas)

**Objetivos**: Procesamiento de video como fuente primaria

**Tareas**:
- Integrar yt-dlp para descarga
- Transcripción Whisper
- Frame extraction
- Indexación multimodal (texto + frames)

### Sprint 5: Memoria y Personalización (2 semanas)

**Objetivos**: Implementar sistema de memoria del documento

**Tareas**:
- User profiles en KG
- Extracción de preferencias
- Memoria de conversación atómica
- Personalización de respuestas

### Sprint 6: API Standalone y Deploy (2 semanas)

**Objetivos**: Preparar para despliegue independiente

**Tareas**:
- Modo API sin frontend
- Docker container
- Documentación API (OpenAPI)
- Autenticación JWT
- Rate limiting

---

## Diseño de Interfaces

### Core Interface (TypeScript)

```typescript
// src/alfrederix/types/index.ts

export interface AlfrederixConfig {
  // Storage
  database: {
    type: 'sqlite' | 'postgres' | 'neo4j';
    url: string;
  };
  vectorStore: {
    type: 'lancedb' | 'pinecone' | 'weaviate';
    url: string;
  };
  
  // LLM
  llm: {
    provider: 'deepseek' | 'openai' | 'mistral' | 'kimi';
    apiKey: string;
    model: string;
  };
  
  // Embeddings
  embedding: {
    provider: 'local' | 'openai' | 'custom';
    model: string;
    dimensions: number;
  };
  
  // RAG Configuration
  rag: {
    chunkSize: number;
    chunkOverlap: number;
    topK: number;
    enableHybrid: boolean;
    enableGraphRAG: boolean;
    enableMultimodal: boolean;
  };
}

export interface QueryRequest {
  query: string;
  projectId: string;
  sessionId?: string;
  options?: {
    mode?: 'standard' | 'recursive' | 'agentic';
    temperature?: number;
    maxTokens?: number;
    includeSources?: boolean;
    reasoningVisibility?: 'hidden' | 'visible' | 'on_demand';
  };
}

export interface QueryResult {
  answer: string;
  sources: Source[];
  confidence: 'high' | 'medium' | 'low' | 'insufficient';
  citations: Citation[];
  metadata: {
    queryTimeMs: number;
    chunksRetrieved: number;
    modelUsed: string;
    reasoningSteps?: ReasoningStep[];
  };
}

export interface Source {
  id: string;
  documentId: string;
  documentName: string;
  content: string;
  relevance: number;
  metadata: {
    timestamp?: string;
    page?: number;
    chunkIndex?: number;
  };
}

export interface Citation {
  text: string;
  sourceId: string;
  confidence: number;
}
```

### API REST Contract

```yaml
# openapi.yaml (a generar)
openapi: 3.0.0
info:
  title: Alfrederix API
  version: 1.0.0
  description: Motor de Conocimiento Multimodal con RAG 2.0

paths:
  /health:
    get:
      summary: Health check
      responses:
        200:
          description: OK
          
  /api/v1/query:
    post:
      summary: Query the knowledge base
      requestBody:
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/QueryRequest'
      responses:
        200:
          description: Query result
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/QueryResult'
                
  /api/v1/query/stream:
    post:
      summary: Stream query response
      requestBody:
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/QueryRequest'
      responses:
        200:
          description: SSE stream of response chunks
          content:
            text/event-stream:
              schema:
                type: string
```

---

## Decisiones Clave de Arquitectura

### 1. Base de Datos: ¿Mantener SQLite o migrar?

**Opciones analizadas**:

| Opción | Pros | Contras |
|--------|------|---------|
| **SQLite** (actual) | Simple, file-based, cero config | No escala, sin concurrencia real |
| **PostgreSQL** | Robusto, escalable | Requiere servidor |
| **Neo4j** (propuesto doc) | Grafo nativo, queries complejas | Nuevo stack, curva aprendizaje |

**Decisión**: Arquitectura híbrida
- **SQLite** para metadatos simples (proyectos, documentos, sesiones)
- **Neo4j** para Knowledge Graph (entidades, relaciones)
- **LanceDB** (actual) para vectores (mantener por ahora)

### 2. Protocolo de Comunicación

**Opciones**:

| Opción | Latencia | Complejidad | Uso recomendado |
|--------|----------|-------------|-----------------|
| REST | Media | Baja | CRUD, queries simples |
| GraphQL | Media | Media | Queries complejas flexibles |
| gRPC | Baja | Alta | Comunicación interna |
| WebSocket | Muy baja | Media | Streaming, realtime |

**Decisión**:
- REST para API pública
- WebSocket/SSE para streaming
- Posible GraphQL en futuro

### 3. Despliegue Independiente

**Escenarios soportados**:

```
Escenario A: Monolito (desarrollo/local)
┌─────────────────────────────────────┐
│  Alfrederix (HTTP 3456)             │
│  ├── API REST                       │
│  └── Static Files (web/dist)        │
└─────────────────────────────────────┘

Escenario B: API Standalone (producción)
┌─────────────────────────────────────┐
│  Alfrederix API (HTTP 3000)         │
│  └── API REST                       │
└─────────────────────────────────────┘
         ▲
         │ HTTPS
         ▼
┌─────────────────────────────────────┐
│  Frontend Vue.js (Vercel/Netlify)   │
│  └── Static SPA                     │
└─────────────────────────────────────┘

Escenario C: CLI + API Remota
┌─────────────────────────────────────┐
│  CLI Tool                           │
│  └── HTTP Client ───────▶ API       │
└─────────────────────────────────────┘

Escenario D: Agent Integration (MCP)
┌─────────────────────────────────────┐
│  External Agent                     │
│  └── MCP Protocol ──────▶ API       │
└─────────────────────────────────────┘
```

---

## Riesgos y Mitigaciones

| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|------------|
| Breaking changes en frontend | Alta | Alto | Mantener API v0 compatible durante transición |
| Pérdida de datos en migración | Media | Alto | Backup completo antes de migraciones |
| Complejidad excesiva | Media | Medio | Iterar por fases, mantener MVP funcional |
| Performance regression | Media | Alto | Benchmarks antes/después de cada sprint |
| Curva Neo4j | Media | Medio | Capacitación, documentación, pruebas POC |

---

## Métricas de Éxito

### Técnicas
- Cobertura de tests > 80%
- Latencia p95 < 2s para queries simples
- Latencia p95 < 5s para queries complejas
- Precisión en benchmarks RAG > 85%

### Negocio
- Zero breaking changes en frontend
- CLI funciona de forma independiente
- API puede desplegarse en contenedor Docker
- Documentación API completa

---

## Próximos Pasos Inmediatos

1. **Aprobación de este plan** por stakeholders
2. **Setup de branch** `feat/alfrederix-core` para desarrollo
3. **Sprint 1**: Comenzar extracción del core
4. **POC Neo4j**: Validar integración con datos de prueba
5. **Benchmark actual**: Establecer baseline de performance

---

## Referencias

- Documento de investigación: `docs/Alfrederix_ Motor de Conocimiento Multimodal con RAG Avanzado y Supresión de Alucinaciones.pdf`
- Arquitectura actual: `src/main.ts` (2,500 LOC)
- Implementación de referencia: fantano-knowledge-graph (Neo4j)
- LangGraph docs: Para Agentic RAG
- LanceDB docs: Para multimodal retrieval
