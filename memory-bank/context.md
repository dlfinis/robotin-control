# Contexto del Proyecto - Alfrederix

## Overview

**Alfrederix** es la evolución del sistema RoboRAG existente hacia un motor de conocimiento multimodal con capacidades de procesamiento de audio, video y técnicas RAG 2.0.

**Enfoque**: Potenciación incremental (evolution, not revolution)

---

## Sistema Base (RoboRAG)

### Componentes Existentes Sólidos

| Componente | Ubicación | Estado | Complejidad |
|------------|-----------|--------|-------------|
| IngestionService | `src/core/ingestion.service.ts` | ✅ Producción | ~233 LOC |
| QueryEngine | `src/core/query/query-engine.ts` | ✅ Producción | ~592 LOC |
| Chunking | `src/core/chunking/*.ts` | ✅ Producción | 6 estrategias |
| Embeddings | `src/core/embeddings/*.ts` | ✅ Producción | Xenova + APIs |
| Storage | `src/core/storage/*.ts` | ✅ Producción | SQLite + LanceDB |
| Parsers | `src/core/parser/*.ts` | ✅ Producción | 10+ formatos |
| LLM Service | `src/core/llm/*.ts` | ✅ Producción | Múltiples providers |
| LangGraph | `src/core/langgraph/*.ts` | ✅ Producción | Workflows avanzados |
| DI Container | `src/core/container/*.ts` | ✅ Producción | Inyección dependencias |
| Observability | `src/core/observability/*.ts` | ✅ Producción | Langfuse |

### Arquitectura Base

```
┌─────────────────────────────────────────────────────────────┐
│                     ROBORAG (Base)                          │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  IngestionService                                           │
│  ├── ParserFactory (detecta tipo)                          │
│  ├── Chunking (múltiples estrategias)                      │
│  ├── Embeddings (Xenova/EmbeddingService)                  │
│  └── Storage (createChunksWithEmbeddings)                  │
│                                                             │
│  QueryEngine                                                │
│  ├── QueryAnalyzer                                         │
│  ├── RetrievalService                                      │
│  ├── SequentialReasoner (LangGraph)                        │
│  └── ResponseProcessor                                     │
│                                                             │
│  Storage                                                    │
│  ├── MetadataStore (SQLite)                                │
│  ├── VectorStore (LanceDB)                                 │
│  └── Knowledge (in-memory, extendible)                     │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## Extensión Alfrederix

### Fase 1: Multimedia (Actual)

**Objetivo**: Añadir procesamiento de audio y video de YouTube

**Componentes nuevos**:
- `AudioProcessor` - Transcripción con Groq Whisper
- `YouTubeSource` - Descarga local con yt-dlp
- `AudioSource` - Procesamiento de archivos de audio
- Endpoints API para ingestión multimedia
- Componentes Vue para UI

### Fases Futuras

```
Fase 2: RAG 2.0 Deep
├── Parent-Child chunking
├── Hybrid Retrieval (BM25 + Vector)
├── Neo4j Knowledge Graph (opcional)
└── Chain-of-Verification

Fase 3: Desacoplamiento
├── API standalone
├── Frontend SPA independiente
└── CLI con modo API/local
```

---

## Stack Tecnológico

### Core
- **Runtime**: Bun
- **Lenguaje**: TypeScript
- **Framework HTTP**: Hono
- **DI**: Container propio

### Base de Datos
- **Metadata**: SQLite (BetterSQLite3)
- **Vectores**: LanceDB
- **Knowledge Graph**: In-memory (fase 1) → Neo4j (fase 2)

### Procesamiento
- **Transcripción**: Groq Whisper API
- **Embeddings**: Xenova/transformers (local)
- **Diarización**: Pyannote (fase 2)

### Frontend
- **Framework**: Vue 3
- **Build**: Vite
- **State**: Pinia
- **HTTP**: Fetch API

---

## Convenciones

### Código
- TypeScript estricto
- Principios SOLID
- Inyección de dependencias
- Manejo de errores con logger

### Commits
- Conventional Commits
- Scope: `audio`, `youtube`, `ingestion`, `api`, `ui`

### Tests
- Unitarios: `tests/unit/`
- Integración: `tests/integration/`
- TDD cuando aplique

---

## Documentación Relacionada

- `docs/ALFREDERIX-FASE1-PLAN.md` - Plan detallado fase 1
- `docs/ALFREDERIX-POTENCIACION-ANALISIS.md` - Análisis de potenciación
- `memory-bank/active-features.md` - Estado actual
- `memory-bank/decisions.md` - Decisiones técnicas
- `memory-bank/progress.md` - Progreso por fase
