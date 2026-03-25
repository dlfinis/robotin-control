# Alfrederix: Análisis de Potenciación Incremental

> **Enfoque**: Evolucionar el sistema existente, no reescribirlo. Identificar qué se conserva, qué se mejora y qué se añade.

---

## 1. Estado Actual del Sistema (Inventario)

### ✅ Componentes Sólidos (Conservar y Potenciar)

| Componente | Ubicación | Estado | Evaluación |
|------------|-----------|--------|------------|
| **IngestionService** | `src/core/ingestion.service.ts` | ✅ Producción | Arquitectura limpia, extensible |
| **QueryEngine** | `src/core/query/query-engine.ts` | ✅ Producción | Sequential reasoning implementado |
| **Chunking** | `src/core/chunking/*.ts` | ✅ Producción | Múltiples estrategias disponibles |
| **Embeddings** | `src/core/embeddings/*.ts` | ✅ Producción | Xenova + servicios API |
| **Storage** | `src/core/storage/*.ts` | ✅ Producción | SQLite + LanceDB funcionando |
| **Parsers** | `src/core/parser/*.ts` | ✅ Producción | 10+ formatos soportados |
| **LLM Service** | `src/core/llm/*.ts` | ✅ Producción | Múltiples providers |
| **LangGraph** | `src/core/langgraph/*.ts` | ✅ Producción | Workflow engine avanzado |
| **Knowledge** | `src/core/knowledge/*.ts` | ⚠️ Parcial | In-memory, necesita persistencia |
| **DI Container** | `src/core/container/*.ts` | ✅ Producción | Inyección de dependencias sólida |
| **Observability** | `src/core/observability/*.ts` | ✅ Producción | Langfuse integrado |

### 📊 Arquitectura Actual

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    ROBORAG ACTUAL (Base Sólida)                             │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                        INGESTIÓN                                      │   │
│  │  IngestionService → Parser → Chunking → Embeddings → Storage         │   │
│  │  ✅ Sólido, extensible                                                │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                    │                                        │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                      PROCESAMIENTO (Query)                            │   │
│  │  QueryEngine → Analyzer → Retrieval → LLM → Response                  │   │
│  │  ✅ Sequential Reasoner implementado                                  │   │
│  │  ✅ LangGraph workflow                                                │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                    │                                        │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                      ALMACENAMIENTO                                   │   │
│  │  SQLite (metadata) + LanceDB (vectores) + Memory (KG)                 │   │
│  │  ⚠️ KG en memoria, necesita Neo4j                                     │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                    │                                        │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                      FRONTEND (Vue.js)                                │   │
│  │  Integrado en mismo servidor                                          │   │
│  │  ⚠️ Acoplado, necesita desacoplamiento                                │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Estrategia de Potenciación

### Principio: "Evolution, not Revolution"

```
FASE 1: EXTENSIÓN (Semanas 1-2)
┌─────────────────────────────────────────────────────────────────┐
│  • Añadir sources de audio/video a IngestionService             │
│  • Implementar AudioProcessor (Groq Whisper)                    │
│  • Integrar YouTube (yt-dlp)                                    │
│  • Mínimos cambios a arquitectura existente                     │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
FASE 2: PROFUNDIZACIÓN (Semanas 3-4)
┌─────────────────────────────────────────────────────────────────┐
│  • Mejorar Knowledge Graph (Neo4j opcional)                     │
│  • Implementar Parent-Child chunking                            │
│  • Añadir Hybrid Retrieval (BM25 + Vector)                      │
│  • Anti-hallucination stack (CoVe)                              │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
FASE 3: DESACOPLAMIENTO (Semanas 5-6)
┌─────────────────────────────────────────────────────────────────┐
│  • Extraer API REST pura (sin serveStatic)                      │
│  • Frontend como SPA independiente                              │
│  • Configuración CORS para múltiples orígenes                   │
│  • Modo standalone para CLI                                     │
└─────────────────────────────────────────────────────────────────┘
```

---

## 3. Plan Detallado de Potenciación

### 3.1 EXTENSIÓN - Nuevas Fuentes de Datos

#### A) Audio Source (Nuevo)

```typescript
// src/core/ingestion/sources/audio.source.ts (NUEVO)
export class AudioSource implements IngestionSource {
  constructor(
    private audioProcessor: AudioProcessor,  // Groq Whisper
  ) {}

  async ingest(params: AudioIngestParams): Promise<IngestResult> {
    // 1. Descarga local (si es URL)
    const audioPath = await this.downloadIfNeeded(params);
    
    // 2. Procesamiento por API
    const processed = await this.audioProcessor.process(audioPath, {
      transcribe: true,
      diarize: params.enableDiarization,
      language: params.language,
    });
    
    // 3. Convertir a formato Document para reusar pipeline existente
    const document = this.convertToDocument(processed);
    
    // 4. Reusar IngestionService existente
    return this.ingestionService.ingestDocument(params.projectId, document);
  }
}
```

**Cambios mínimos al existente**:
- Añadir `AudioSource` como nuevo source
- Extender `IngestionService` para soportar audio
- Reusar todo el pipeline de chunking/embeddings existente

#### B) YouTube Source (Nuevo)

```typescript
// src/core/ingestion/sources/youtube.source.ts (NUEVO)
export class YouTubeSource extends AudioSource {
  async ingest(params: YouTubeIngestParams): Promise<IngestResult> {
    // 1. yt-dlp local (sin API de Google)
    const extraction = await this.ytDlp.extract(params.url);
    
    // 2. Procesar como audio (reusa AudioSource)
    const result = await super.ingest({
      ...params,
      audioPath: extraction.audioPath,
      metadata: extraction.metadata,  // título, descripción, etc.
    });
    
    // 3. Enriquecer con metadatos de video
    await this.enrichWithVideoMetadata(result.documentId, extraction);
    
    return result;
  }
}
```

#### C) Modificaciones a IngestionService (Mínimas)

```typescript
// src/core/ingestion.service.ts (MODIFICADO)
export class IngestionService {
  // ... existing code ...

  // NUEVO: Entry point para fuentes multimedia
  async ingestFromSource(
    projectId: ProjectId,
    source: IngestionSource,
    params: SourceParams,
  ): Promise<IngestResult> {
    return source.ingest({ projectId, ...params });
  }

  // NUEVO: Procesar transcript de audio como documento
  async ingestTranscript(
    projectId: ProjectId,
    transcript: AudioTranscript,
    metadata: AudioMetadata,
  ): Promise<IngestResult> {
    // Convertir transcript a formato Document
    const document = this.createDocumentFromTranscript(transcript, metadata);
    
    // Reusar lógica existente
    return this.ingestDocument(projectId, document.fileName, document.content);
  }
}
```

### 3.2 PROFUNDIZACIÓN - Mejoras RAG 2.0

#### A) Parent-Child Chunking (Extensión)

```typescript
// src/core/chunking/parent-child.chunker.ts (NUEVO)
// Extiende la estrategia existente sin romper nada

export class ParentChildChunker implements ChunkingStrategy {
  constructor(
    private parentSize: number = 512,
    private childSize: number = 140,
  ) {}

  chunk(content: string): ParentChildChunk[] {
    // 1. Crear parent chunks (contexto amplio)
    const parents = this.createParentChunks(content);
    
    // 2. Crear child chunks dentro de cada parent (búsqueda precisa)
    return parents.flatMap(parent => {
      const children = this.createChildChunks(parent);
      return children.map(child => ({
        ...child,
        parentId: parent.id,      // Referencia al parent
        parentContent: parent.content, // Contexto completo
      }));
    });
  }
}

// Uso en embedding service existente:
// - Embeddings solo en child chunks
// - Retrieval devuelve child + parent content
```

**Integración con existente**:
```typescript
// src/core/embeddings/embedding-service.ts (MODIFICADO)
export class EmbeddingService {
  async embedChunks(chunks: Chunk[]): Promise<Embedding[]> {
    // Si son ParentChildChunk, solo embeddear children
    const chunksToEmbed = chunks.map(c => 
      isParentChildChunk(c) ? { ...c, content: c.content } : c
    );
    
    // Reusar lógica existente
    return this.generateEmbeddings(chunksToEmbed);
  }
}
```

#### B) Hybrid Retrieval (Extensión)

```typescript
// src/core/retrieval/hybrid-retrieval.ts (NUEVO)
// Añade BM25 a la búsqueda existente sin romperla

export class HybridRetrievalService {
  constructor(
    private vectorRetrieval: RetrievalService,  // Existente
    private bm25Index: BM25Index,               // Nuevo
  ) {}

  async retrieve(query: string, options: RetrieveOptions): Promise<RetrievedChunk[]> {
    // 1. Búsqueda vectorial (existente)
    const vectorResults = await this.vectorRetrieval.retrieve(query, options);
    
    // 2. Búsqueda BM25 (nueva)
    const bm25Results = await this.bm25Index.search(query);
    
    // 3. Fusión RRF (Reciprocal Rank Fusion)
    return this.reciprocalRankFusion(vectorResults, bm25Results);
  }
}
```

#### C) Knowledge Graph Persistente (Opcional)

```typescript
// src/core/knowledge/neo4j-knowledge-graph.ts (NUEVO)
// Reemplaza/memoria el KG en memoria actual

export class Neo4jKnowledgeGraph implements KnowledgeGraph {
  constructor(private neo4j: Neo4jDriver) {}

  // Implementa la misma interfaz que el actual KG en memoria
  async addEntity(entity: Entity): Promise<void> {
    await this.neo4j.run(/* Cypher query */);
  }

  async findRelations(entityId: string): Promise<Relation[]> {
    return this.neo4j.run(/* Cypher query */);
  }

  // ... resto de métodos de la interfaz existente
}

// En configuración:
// Si NEO4J_URI está definido → usar Neo4j
// Si no → mantener KG en memoria (comportamiento actual)
```

### 3.3 DESACOPLAMIENTO - API Standalone

#### A) Separar Servidor HTTP de Lógica

```typescript
// src/api/server.ts (REFACTORIZADO - ya existe pero simplificar)
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { cors } from 'hono/cors';

// Solo HTTP, sin lógica de negocio
export function createAPIServer(config: ServerConfig) {
  const app = new Hono();

  // Middleware
  app.use(cors({
    origin: config.corsOrigins || ['http://localhost:5173'],
    credentials: true,
  }));

  // Routes
  app.route('/api/projects', projectsRouter);
  app.route('/api/documents', documentsRouter);
  app.route('/api/query', queryRouter);
  app.route('/api/ingest', ingestRouter);  // Nuevo: ingestión multimedia

  // Health check
  app.get('/health', (c) => c.json({ status: 'ok' }));

  // Error handling
  app.onError((err, c) => {
    console.error('API Error:', err);
    return c.json({ error: err.message }, 500);
  });

  return app;
}

// Entry point para modo API standalone
export function startAPIServer(port: number, config: ServerConfig) {
  const app = createAPIServer(config);
  serve({ fetch: app.fetch, port });
  console.log(`🚀 API server running on port ${port}`);
}
```

#### B) Entry Points Separados

```typescript
// src/entrypoints/api.ts (NUEVO)
// Solo API, sin static files
import { startAPIServer } from '../api/server';

startAPIServer(Number(process.env.PORT) || 3000, {
  corsOrigins: process.env.CORS_ORIGINS?.split(','),
});
```

```typescript
// src/entrypoints/monolith.ts (NUEVO)
// Modo actual: API + static files
import { startAPIServer } from '../api/server';
import { serveStatic } from './static-handler';

const app = createAPIServer(config);

// Añadir static handler para modo monolito
app.get('*', serveStatic('../web/dist'));

serve({ fetch: app.fetch, port: 3456 });
```

#### C) Configuración por Modo

```typescript
// src/config/modes.ts (NUEVO)
export const APP_MODES = {
  // Modo actual - todo en uno
  monolith: {
    serveStatic: true,
    apiPort: 3456,
    database: 'local',
  },

  // Modo API - sin frontend
  api: {
    serveStatic: false,
    apiPort: Number(process.env.PORT) || 3000,
    database: process.env.DATABASE_URL || 'local',
    corsOrigins: process.env.CORS_ORIGINS?.split(','),
  },

  // Modo híbrido - API + conexión a API remota opcional
  hybrid: {
    serveStatic: true,
    apiPort: 3456,
    remoteApiUrl: process.env.REMOTE_API_URL,
  },
} as const;
```

---

## 4. Cambios Mínimos al Frontend

### 4.1 Configuración de API URL

```typescript
// web/src/services/api.config.ts (NUEVO)
export const API_BASE_URL = 
  localStorage.getItem('alfrederix_api_url') || 
  import.meta.env.VITE_API_URL || 
  'http://localhost:3456';

export function setApiUrl(url: string) {
  localStorage.setItem('alfrederix_api_url', url);
  window.location.reload();
}
```

### 4.2 Nuevos Componentes

```vue
<!-- web/src/components/ingestion/YouTubeInput.vue (NUEVO) -->
<template>
  <div class="youtube-input">
    <input 
      v-model="url" 
      placeholder="https://youtube.com/watch?v=..."
      @keyup.enter="submit"
    />
    <button @click="submit" :disabled="loading">
      {{ loading ? 'Procesando...' : 'Ingestar' }}
    </button>
    
    <div v-if="progress" class="progress">
      {{ progress.stage }}: {{ progress.percent }}%
    </div>
  </div>
</template>

<script setup>
const submit = async () => {
  await api.ingest.youtube({
    projectId: props.projectId,
    url: url.value,
    enableTranscription: true,
    enableDiarization: true,
  });
};
</script>
```

---

## 5. Resumen de Cambios

### 📁 Archivos Nuevos (Adiciones)

```
src/
├── core/
│   ├── ingestion/
│   │   └── sources/              # NUEVO
│   │       ├── audio.source.ts
│   │       ├── youtube.source.ts
│   │       └── url.source.ts
│   ├── processing/               # NUEVO
│   │   ├── audio-processor.ts    # Groq Whisper
│   │   └── diarization.ts        # Pyannote
│   ├── chunking/
│   │   └── parent-child.chunker.ts  # NUEVO
│   └── retrieval/
│       └── hybrid-retrieval.ts   # NUEVO
├── api/
│   └── routes/
│       └── ingest.ts             # NUEVO (endpoints multimedia)
└── entrypoints/                  # NUEVO
    ├── api.ts                    # Solo API
    └── monolith.ts               # Modo actual
```

### 📝 Archivos Modificados (Mínimos)

```
src/
├── core/
│   ├── ingestion.service.ts      # + métodos para multimedia
│   └── query/query-engine.ts     # + hybrid retrieval opcional
├── main.ts                       # Usar entrypoints
└── config/
    └── modes.ts                  # NUEVO (configuración)
```

### 🗑️ Archivos Sin Cambios (Reutilizar)

- Todo el sistema de parsers existente ✅
- QueryEngine base (sequential reasoning) ✅
- Storage layer (SQLite + LanceDB) ✅
- LLM Service y providers ✅
- LangGraph workflows ✅
- Observability (Langfuse) ✅
- Frontend base (solo añadir componentes) ✅

---

## 6. Plan de Implementación (6 Semanas)

### Semana 1-2: EXTENSIÓN (Audio/Video)

| Día | Tarea | Archivos |
|-----|-------|----------|
| 1-2 | Implementar AudioProcessor (Groq) | `processing/audio-processor.ts` |
| 3-4 | Implementar YouTubeSource (yt-dlp) | `ingestion/sources/youtube.source.ts` |
| 5-7 | Integrar con IngestionService | `ingestion.service.ts` |
| 8-10 | Endpoints API para ingestión | `api/routes/ingest.ts` |
| 11-14 | Componente YouTube en frontend | `YouTubeInput.vue` |

### Semana 3-4: PROFUNDIZACIÓN (RAG 2.0)

| Día | Tarea | Archivos |
|-----|-------|----------|
| 15-17 | Parent-Child chunking | `chunking/parent-child.chunker.ts` |
| 18-21 | Hybrid Retrieval (BM25) | `retrieval/hybrid-retrieval.ts` |
| 22-24 | Anti-hallucination (CoVe) | `query/chain-of-verification.ts` |
| 25-28 | Mejoras KG (Neo4j opcional) | `knowledge/neo4j-*.ts` |

### Semana 5-6: DESACOPLAMIENTO

| Día | Tarea | Archivos |
|-----|-------|----------|
| 29-31 | Entry points separados | `entrypoints/*.ts` |
| 32-35 | Configuración por modo | `config/modes.ts` |
| 36-38 | Frontend modo API | `api.config.ts` |
| 39-42 | Tests y documentación | - |

---

## 7. Conclusión

### ✅ Lo que YA TENEMOS (No tocar)

- **Ingestion pipeline**: Sólido, extensible
- **QueryEngine**: Sequential reasoning, LangGraph
- **Storage**: SQLite + LanceDB funcionando
- **Parsers**: 10+ formatos soportados
- **LLM**: Múltiples providers configurados
- **Observability**: Langfuse integrado

### 🆕 Lo que AÑADIMOS (Extensiones)

- **Fuentes**: YouTube, audio URLs, archivos de audio
- **Procesamiento**: Transcripción (Groq), diarización (Pyannote)
- **RAG 2.0**: Parent-child chunks, hybrid retrieval, CoVe
- **Desacoplamiento**: API standalone, SPA independiente

### 📊 Estimación

- **Código nuevo**: ~2,000 líneas (fuentes multimedia, RAG 2.0)
- **Código modificado**: ~500 líneas (integraciones mínimas)
- **Código reutilizado**: ~15,000 líneas (todo el sistema existente)
- **Tiempo estimado**: 6 semanas (3 desarrolladores)

### 🎯 Resultado Final

```
┌─────────────────────────────────────────────────────────────────┐
│                 ALFREDERIX (Evolución de RoboRAG)               │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ✅ RoboRAG base completamente funcional                        │
│  ✅ Nuevas fuentes: YouTube, Audio, Video                       │
│  ✅ RAG 2.0: Parent-child, Hybrid retrieval, Anti-hallucination │
│  ✅ Desacoplamiento opcional: API standalone o monolito         │
│                                                                 │
│  BASE EXISTENTE + EXTENSIONES = ALFREDERIX                      │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

**Recomendación**: Proceder con esta estrategia de potenciación incremental. Aprovecha la base sólida existente y añade las capacidades de Alfrederix como extensiones naturales, no como un reemplazo.
