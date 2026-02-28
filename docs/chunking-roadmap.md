# Roadmap de Mejoras de Chunking

**Versión**: 1.0  
**Fecha**: 2026-02-27  
**Estado**: En progreso

---

## Visión General

Transformar el sistema de chunking de nivel 3 (Document-Specific) a nivel 4+ (Semantic + Agentic) mediante implementaciones incrementales con entregables medibles.

---

## FASE 1: Late Chunking + Context Window
**Duración**: 2 semanas  
**Objetivo**: +10-15% mejora en retrieval accuracy con cambios mínimos de arquitectura

### 1.1 Late Chunking
**Descripción**: Técnica 2024 donde se generan embeddings de oraciones completas y luego se promedian para chunks, en lugar de embedding directo del chunk.

#### Requerimientos Funcionales
- [ ] Crear `LateChunker` service que:
  - Divide chunk en oraciones
  - Genera embedding por oración
  - Promedia ponderadamente por posición
  - Retorna embedding "enriquecido" del chunk
- [ ] Modificar `chunk-embedder.ts` para usar LateChunker opcionalmente
- [ ] Feature flag `USE_LATE_CHUNKING` en configuración
- [ ] Benchmark comparativo: antes vs después

#### Requerimientos Técnicos
```typescript
// Nueva interfaz
interface LateChunkingConfig {
  enabled: boolean;
  sentenceSplitter: string; // "nltk" | "compromise" | "regex"
  poolingStrategy: "mean" | "weighted" | "first_last";
  weights?: number[]; // para weighted pooling
}

// Servicio principal
class LateChunker {
  async embedChunkWithContext(
    chunk: Chunk,
    config: LateChunkingConfig
  ): Promise<Embedding>;
}
```

#### Criterios de Aceptación
- [ ] Tests unitarios con >80% coverage
- [ ] Benchmark muestra mejora ≥5% en NDCG@5
- [ ] No incrementa tiempo de indexing >20%
- [ ] Documentación técnica actualizada

### 1.2 Context Window Retrieval
**Descripción**: Incluir chunks adyacentes (anterior y posterior) de los matches top-k para mejorar coherencia.

#### Requerimientos Funcionales
- [ ] Modificar `retrieval.service.ts` para:
  - Detectar chunks adyacentes por índice
  - Incluir ±N chunks de contexto
  - Marcar chunks como "primary" vs "context"
  - Ajustar scores (context tiene peso menor)
- [ ] Configuración: `CONTEXT_WINDOW_SIZE` (default: 1)
- [ ] Deduplicación inteligente (evitar duplicados de ventanas superpuestas)

#### Requerimientos Técnicos
```typescript
interface RetrievalOptions {
  // ... existing options
  includeContextWindow?: boolean;
  contextWindowSize?: number; // ±N chunks
  contextWeight?: number; // 0.0-1.0, default 0.5
}

interface RetrievedChunk {
  // ... existing fields
  isContextChunk?: boolean; // true si es de ventana
  primaryChunkId?: string;  // referencia al chunk principal
}
```

#### Criterios de Aceptación
- [ ] Los chunks de contexto se marcan visualmente en UI
- [ ] No más de 30% de incremento en tokens de contexto
- [ ] Mejora en métricas de coherencia (evaluación manual)
- [ ] Tests de integración con ventanas superpuestas

### 1.3 Chunk Explorer UI
**Descripción**: Panel para visualizar chunks individuales, su contenido, metadata y relaciones.

#### Requerimientos Funcionales
- [ ] Nuevo endpoint `GET /api/documents/:id/chunks`
- [ ] Vista de lista de chunks en Document Detail
- [ ] Vista individual de chunk con:
  - Contenido completo
  - Metadata (índice, tipo, header)
  - Embedding preview (primeros 10 valores)
  - Chunks adyacentes (navegación)
- [ ] Búsqueda de texto dentro de chunks del documento

#### Requerimientos Técnicos
```typescript
// Endpoint response
interface DocumentChunksResponse {
  documentId: string;
  documentName: string;
  totalChunks: number;
  chunks: ChunkDetail[];
}

interface ChunkDetail {
  id: string;
  index: number;
  content: string;
  contentLength: number;
  metadata: ChunkMetadata;
  embedding?: number[]; // truncated
  neighbors: {
    prev: string | null;
    next: string | null;
  };
}
```

#### Criterios de Aceptación
- [ ] UI responsive y consistente con diseño actual
- [ ] Navegación prev/next funciona correctamente
- [ ] Búsqueda en chunks <500ms para docs <100 chunks
- [ ] Tests E2E con Playwright

### Entregables Fase 1
1. PR con Late Chunking + tests + benchmark
2. PR con Context Window + tests
3. PR con Chunk Explorer UI
4. Documentación de usuario actualizada
5. Métricas de baseline vs mejoras

---

## FASE 2: Semantic Chunking + Re-ranking
**Duración**: 4 semanas  
**Objetivo**: +15-25% mejora en precision@5 con semantic chunking y re-ranking

### 2.1 Semantic Chunker
**Descripción**: Chunking basado en similitud semántica entre oraciones, no en tamaño fijo.

#### Requerimientos Funcionales
- [ ] Nuevo `SemanticChunker` que:
  - Divide documento en oraciones
  - Calcula embeddings de cada oración
  - Detecta cambios de tema por caída de similitud
  - Agrupa oraciones relacionadas en chunks
- [ ] Umbral de similitud configurable
- [ ] Tamaño mínimo/máximo de chunk (guardrails)
- [ ] Fallback a sentence splitter si falla

#### Requerimientos Técnicos
```typescript
interface SemanticChunkingConfig {
  similarityThreshold: number; // default 0.85
  minChunkSize: number;        // caracteres
  maxChunkSize: number;        // caracteres
  embeddingProvider: "local" | "openai" | "mistral";
  windowSize: number;          // oraciones a comparar
}

class SemanticChunker {
  async chunkDocument(
    content: string,
    config: SemanticChunkingConfig
  ): Promise<Chunk[]>;
  
  private detectTopicBoundaries(
    sentenceEmbeddings: Embedding[]
  ): number[]; // índices de cortes
}
```

#### Criterios de Aceptación
- [ ] Chunks respetan límites semánticos (evaluación manual)
- [ ] 80% de chunks dentro de rangos de tamaño aceptables
- [ ] No más de 2x tiempo de procesamiento vs sentence splitter
- [ ] Benchmark vs sentence splitter: mejoría ≥10%

### 2.2 Cross-Encoder Re-ranking
**Descripción**: Segunda pasada de ranking usando modelo cruzado más preciso que embeddings.

#### Requerimientos Funcionales
- [ ] Integrar modelo cross-encoder (local o API)
  - Opción 1: `cross-encoder/ms-marco-MiniLM-L-6-v2` (local)
  - Opción 2: Cohere ReRank API
  - Opción 3: OpenAI embeddings large
- [ ] Re-rank top-k resultados del retrieval inicial
- [ ] Score de confianza por resultado
- [ ] Cache de re-ranking para queries repetidas

#### Requerimientos Técnicos
```typescript
interface RerankerConfig {
  provider: "local" | "cohere" | "openai";
  model?: string;
  topK: number;        // cuántos re-rankear
  batchSize: number;   // para procesamiento batch
}

interface RerankResult {
  chunkId: string;
  originalRank: number;
  newRank: number;
  relevanceScore: number; // 0-1
  crossEncoderScore: number;
}

class CrossEncoderReranker {
  async rerank(
    query: string,
    candidates: RetrievedChunk[],
    config: RerankerConfig
  ): Promise<RerankResult[]>;
}
```

#### Criterios de Aceptación
- [ ] Mejora ≥15% en precision@5 vs baseline
- [ ] Latencia <500ms para re-rank de 20 chunks
- [ ] Tests con diferentes tipos de queries
- [ ] Fallback si el servicio falla

### 2.3 MMR (Maximal Marginal Relevance)
**Descripción**: Balancear relevancia con diversidad para evitar chunks redundantes.

#### Requerimientos Funcionales
- [ ] Implementar algoritmo MMR:
  ```
  MMR = argmax[λ * Sim(query, doc) - (1-λ) * max(Sim(doc, selected_docs))]
  ```
- [ ] Parámetro λ configurable (relevancia vs diversidad)
- [ ] Integrar con retrieval service
- [ ] Visualización de diversidad en UI

#### Criterios de Aceptación
- [ ] Reducción de 30% en redundancia de chunks
- [ ] Sin pérdida significativa de relevancia
- [ ] λ configurable por proyecto

### Entregables Fase 2
1. Semantic Chunker con benchmarks
2. Cross-Encoder Re-ranking integrado
3. MMR implementation
4. Reporte de mejoras acumuladas
5. Guía de tuning de parámetros

---

## FASE 3: Graph RAG Integration
**Duración**: 6 semanas  
**Objetivo**: Usar el knowledge graph para mejorar retrieval y explicabilidad

### 3.1 Chunk Nodes en Knowledge Graph
**Descripción**: Convertir chunks en nodos de primer clase del grafo.

#### Requerimientos Funcionales
- [ ] Extender schema del knowledge graph:
  - Nodo tipo `Chunk` con: id, content, embedding, metadata
  - Relación `DOCUMENT_CONTAINS` (Document → Chunk)
  - Relación `CHUNK_RELATES` (Chunk → Chunk) por similitud
  - Relación `CHUNK_MENTIONS` (Chunk → Entity)
- [ ] Migración de datos existentes
- [ ] Indexación de nodos de chunk

#### Requerimientos Técnicos
```typescript
interface ChunkNode {
  id: string;
  type: "chunk";
  content: string;
  contentHash: string;
  embedding: number[];
  metadata: ChunkMetadata;
  documentId: string;
  projectId: string;
}

interface ChunkEdge {
  type: "contains" | "relates" | "mentions" | "adjacent";
  source: string;
  target: string;
  weight: number;
  metadata?: Record<string, any>;
}
```

### 3.2 Graph-based Retrieval
**Descripción**: Navegar el grafo para encontrar chunks relevantes.

#### Requerimientos Funcionales
- [ ] Algoritmos de retrieval:
  - Entity-centric: Query → Entities → Chunks que las mencionan
  - Similarity graph: Navegar por relaciones CHUNK_RELATES
  - Multi-hop: Encontrar chunks conectados indirectamente
- [ ] Scoring híbrido: vector similarity + graph centrality
- [ ] Explicación de por qué se seleccionó cada chunk

### 3.3 Visualización de Grafo de Chunks
**Descripción**: Vista del grafo mostrando chunks y sus relaciones.

#### Requerimientos Funcionales
- [ ] Nodos de chunks en el grafo visual
- [ ] Diferenciación visual (tamaño por relevancia, color por tipo)
- [ ] Filtrado por tipo de relación
- [ ] Click en chunk → ver contenido

### Entregables Fase 3
1. Schema extendido del knowledge graph
2. Graph RAG retrieval implementado
3. Visualización de chunks en grafo
4. Evaluación de mejora en cobertura temática

---

## FASE 4: Agentic Chunking
**Duración**: 8 semanas  
**Objetivo**: Sistema de chunking autónomo que aprende y se adapta

### 4.1 LLM-based Topic Segmentation
**Descripción**: Usar LLM para detectar boundaries semánticos.

#### Requerimientos Funcionales
- [ ] Prompt engineering para detección de boundaries
- [ ] Procesamiento por ventanas (streaming para docs largos)
- [ ] Validación de chunks generados
- [ ] Fallback a métodos tradicionales

### 4.2 Adaptive Chunking
**Descripción**: Sistema que aprende del feedback de retrieval.

#### Requerimientos Funcionales
- [ ] Métricas de calidad de chunks:
  - Retrieval rate (con qué frecuencia se recupera)
  - User rating (feedback explícito)
  - Answer relevance (evaluación automática)
- [ ] Re-chunking automático de documentos con bajo rendimiento
- [ ] Ajuste de parámetros basado en tipo de documento

### 4.3 Multi-modal Chunking
**Descripción**: Soportar imágenes, tablas complejas, código con diagramas.

#### Requerimientos Funcionales
- [ ] Extracción de texto de imágenes (OCR)
- [ ] Descripción de imágenes con vision LLM
- [ ] Chunking de tablas manteniendo estructura
- [ ] Cross-references entre texto y figuras

### Entregables Fase 4
1. Agentic chunking system
2. Adaptive learning pipeline
3. Multi-modal support
4. Paper técnico o blog post

---

## Métricas y KPIs

### Métricas de Retrieval
| Métrica | Baseline | Fase 1 | Fase 2 | Fase 3 | Fase 4 |
|---------|----------|--------|--------|--------|--------|
| NDCG@5 | ? | +10% | +20% | +25% | +30% |
| Precision@5 | ? | +5% | +20% | +25% | +30% |
| Recall@10 | ? | +8% | +15% | +25% | +35% |
| MRR | ? | +10% | +20% | +25% | +30% |

### Métricas de Sistema
| Métrica | Objetivo |
|---------|----------|
| Indexing time | <2x baseline |
| Query latency | <500ms p95 |
| Memory usage | <4GB para 100k chunks |
| Storage | <2GB para 100k chunks |

### Métricas de Usuario
| Métrica | Objetivo |
|---------|----------|
| Satisfacción | >4.0/5.0 |
| "No encontré" rate | <10% |
| Tiempo a respuesta | <30s |

---

## Dependencias y Riesgos

### Dependencias
- LanceDB para vector storage (Fase 1-2)
- LlamaIndex para chunking base (Todas)
- LLM API para agentic (Fase 4)

### Riesgos
| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|------------|
| Late chunking muy lento | Media | Alto | Benchmark antes de merge |
| Semantic chunking inestable | Media | Medio | Fallback robusto |
| Graph RAG complejidad | Alta | Medio | MVP primero |
| LLM costs (agentic) | Media | Medio | Rate limiting, caching |

---

## Recursos Necesarios

### Fase 1
- 1 developer full-time
- GPU para benchmarking (opcional)

### Fase 2
- 1-2 developers
- GPU para cross-encoder local
- Presupuesto para API calls (evaluación)

### Fase 3-4
- 2 developers
- GPU dedicado
- Presupuesto LLM API

---

## Timeline Visual

```
2026
Marzo                Abril                Mayo                Junio
├─ Fase 1 ─┤        ├──── Fase 2 ────┤   ├───── Fase 3 ─────┤  ├────── Fase 4 ────┤
Late Chunking       Semantic Chunk      Graph RAG            Agentic
Context Window      Re-ranking          Chunk Nodes          Adaptive
Chunk Explorer      MMR                 Visualización        Multi-modal
```

---

## Notas

- Cada fase debe tener demo funcional antes de pasar a la siguiente
- Las fases 1-2 son obligatorias, 3-4 opcionales según resultados
- Documentación continua en `memory-bank/`
