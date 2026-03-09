# Análisis del Sistema de Chunking - RoboRAG

**Fecha**: 2026-02-27  
**Autor**: Análisis técnico del sistema RAG

---

## 📊 Resumen Ejecutivo

El sistema de chunking actual está **bien posicionado** (nivel 3 de 5) pero tiene **oportunidades significativas de mejora** para alcanzar estándares 2024-2025. La arquitectura base es sólida, pero faltan capacidades clave que distinguen a los sistemas RAG de clase enterprise.

**Nivel actual**: 3/5 (Document-Specific Splitting)  
**Nivel objetivo**: 4/5 (Semantic Splitting) con elementos de 5/5 (Agentic)

---

## 🏗️ Arquitectura Actual

### Componentes del Sistema

```
┌─────────────────────────────────────────────────────────────────┐
│                    DOCUMENT INGESTION FLOW                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  1. UNSTRUCTURED PARSER (document-processor.ts)                 │
│     ├── Extrae elementos estructurados (tablas, headers, etc)   │
│     └── Fallback a texto plano si falla                         │
│                                                                  │
│  2. LLAMAINDEX CHUNKER (llamaindex-chunker.ts)                  │
│     ├── Markdown → MarkdownNodeParser                            │
│     ├── Code → TokenTextSplitter                                 │
│     └── Text → SentenceSplitter (default)                        │
│                                                                  │
│  3. EMBEDDING & STORAGE                                         │
│     ├── chunk-embedder.ts → Genera embeddings                   │
│     ├── vector.store.ts → LanceDB storage                       │
│     └── projectKnowledgeGraphs → Grafo en memoria               │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### Estrategias de Chunking Implementadas

| Estrategia | Implementación | Estado |
|------------|----------------|--------|
| **Markdown** | `MarkdownNodeParser` de LlamaIndex | ✅ Activo |
| **Code** | `TokenTextSplitter` | ✅ Activo |
| **Texto general** | `SentenceSplitter` | ✅ Activo |
| **Semántica** | No implementado | ❌ Faltante |
| **Jerárquica** | No implementado | ❌ Faltante |
| **Agentic** | No implementado | ❌ Faltante |

### Parámetros Actuales

```typescript
// ChunkingOptions (llamaindex-chunker.ts)
{
  chunkSize: 1024,        // caracteres
  chunkOverlap: 200,      // caracteres (~20%)
  strategy: "sentence" | "token" | "markdown"
}
```

---

## 🔍 Análisis Detallado por Componente

### 1. Chunking (llamaindex-chunker.ts)

**Fortalezas:**
- ✅ Usa LlamaIndex (framework maduro y bien mantenido)
- ✅ Separadores específicos por tipo de documento
- ✅ Extracción de headers para metadata
- ✅ IDs deterministas (`${docId}-chunk-${index}`)

**Debilidades:**
- ❌ **Chunk size fijo** (1024 chars) - no adaptativo
- ❌ **No semantic chunking** - cortes por tamaño, no por significado
- ❌ **Overlap simple** - no considera límites semánticos
- ❌ **Sin chunking jerárquico** - padres/hijos para contexto multi-nivel
- ❌ **No late chunking** - técnica 2024 para embeddings más precisos

**Comparativa con mejores prácticas 2024-2025:**

| Métrica | Actual | NVIDIA Benchmark 2024 | Diferencia |
|---------|--------|----------------------|------------|
| Estrategia | Sentence-based | Page-level (ganador) | -9% accuracy |
| Chunk size | 1024 chars | 400-512 tokens | Subóptimo |
| Overlap | 20% | 10-20% | ✅ Correcto |
| Semantic | No | Recomendado | Faltante |

### 2. Embeddings (chunk-embedder.ts + embedding-service.ts)

**Fortalezas:**
- ✅ Múltiples providers (local, OpenAI, Mistral)
- ✅ Búsqueda híbrida (embeddings + keywords)
- ✅ Pesos configurables (80/20 por defecto)
- ✅ Caché de embeddings

**Debilidades:**
- ❌ **Sin late chunking** - embeddings de chunks largos pierden precisión
- ❌ **No hay re-ranking** con modelo cruzado (cross-encoder)
- ❌ **Umbral fijo** (0.25) - no adaptativo por query
- ❌ **Sin expansión de query** (hyde, multi-query)

### 3. Retrieval (retrieval.service.ts)

**Fortalezas:**
- ✅ Deduplicación de chunks
- ✅ Ranking por score combinado
- ✅ Filtros por tipo de documento
- ✅ Intent-aware boosting

**Debilidades:**
- ❌ **Sin contexto de ventana** - no incluye chunks adyacentes
- ❌ **Sin re-ranking** por relevancia contextual
- ❌ **No hay feedback loop** - no aprende de interacciones
- ❌ **Sin MMR** (Maximal Marginal Relevance) - diversidad vs relevancia

### 4. Prompt Building (prompt-builder.ts)

**Fortalezas:**
- ✅ Anti-hallucination instructions
- ✅ Citation requirements
- ✅ Intent-specific prompts
- ✅ Token budgeting (4000 max)

**Debilidades:**
- ❌ **Sin contexto de chunks relacionados** - solo los top-k
- ❌ **No hay chain-of-thought** para retrieval
- ❌ **Sin auto-corrección** si el contexto es insuficiente

### 5. Knowledge Graph (main.ts)

**Fortalezas:**
- ✅ Grafo por proyecto (aislamiento)
- ✅ Entidades con relevancia y timestamps
- ✅ Relaciones tipadas (contains, relates, analogy, weak)
- ✅ Off-topic tracking

**Debilidades:**
- ❌ **Los chunks NO son nodos del grafo** - solo documentos y entidades extraídas
- ❌ **Sin navegación chunk → chunk** - no hay relaciones entre chunks
- ❌ **Sin visualización de chunks** en el grafo
- ❌ **No hay graph RAG** - no usa el grafo para mejorar retrieval

---

## 🌐 Visualización de Chunks

### Estado Actual

Los chunks se visualizan de forma muy limitada:

```
┌────────────────────────────────────────┐
│         VISUALIZACIÓN ACTUAL           │
├────────────────────────────────────────┤
│                                        │
│  Documents.vue:                        │
│    - "{{ doc.chunkCount }} chunks"     │
│    - Lista de documentos con contador  │
│                                        │
│  KnowledgeGraph.vue:                   │
│    - Nodos: Documentos, Tópicos        │
│    - NO hay nodos de chunks            │
│    - NO hay relaciones chunk-chunk     │
│                                        │
│  Query.vue:                            │
│    - Citas [source:N] en respuestas    │
│    - Tooltip con metadata del chunk    │
│                                        │
└────────────────────────────────────────┘
```

### Lo que Falta

- ❌ **Chunk Explorer** - ver contenido de chunks individuales
- ❌ **Chunk Graph** - navegar relaciones entre chunks
- ❌ **Chunk Context** - ver chunks antes/después (ventana)
- ❌ **Chunk Relevance** - heatmap de relevancia por chunk
- ❌ **Chunk Comparison** - comparar chunks similares

---

## 📈 Flujo de Procesamiento RAG

### Flujo Actual

```
Usuario
  │
  ▼
┌─────────────────┐
│  1. Query       │ ──► Análisis de intent
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  2. Embedding   │ ──► Vector del query
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  3. Retrieval   │ ──► hybridChunkSearch()
│                 │     - Vector search (LanceDB)
│                 │     - Keyword fallback
│                 │     - Deduplication
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  4. Ranking     │ ──► Score combinado
│                 │     - Relevance (80%)
│                 │     - Keywords (20%)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  5. Selection   │ ──► Top-k chunks (token budget)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  6. Prompt      │ ──► Build with context
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  7. LLM         │ ──► Genera respuesta
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  8. Response    │ ──► Con citas [source:N]
└─────────────────┘
```

### Gaps en el Flujo

1. **Pre-retrieval**: No hay expansión de query (HyDE, multi-query)
2. **Retrieval**: No hay re-ranking con cross-encoder
3. **Post-retrieval**: No hay compresión de contexto
4. **Feedback**: No hay aprendizaje de relevancia

---

## 🎯 Recomendaciones Prioritarias

### Alto Impacto / Bajo Esfuerzo

1. **Implementar Late Chunking** (técnica 2024)
   - Embeddings más precisos sin cambiar el chunker
   - Impacto: +5-10% en retrieval accuracy
   - Esfuerzo: Medio

2. **Agregar Context Window a Retrieval**
   - Incluir chunks adyacentes (±1) de los matches
   - Impacto: Mejor coherencia contextual
   - Esfuerzo: Bajo

3. **Mejorar Visualización de Chunks**
   - Panel de chunks en Document Detail
   - Ver contenido, metadata, relaciones
   - Impacto: Mejor debugging y transparencia
   - Esfuerzo: Medio

### Alto Impacto / Alto Esfuerzo

4. **Implementar Semantic Chunking** (nivel 4)
   - Agrupar oraciones por similitud semántica
   - Requiere embeddings de oraciones
   - Impacto: +9% recall (según benchmarks)
   - Esfuerzo: Alto

5. **Agregar Re-ranking con Cross-Encoder**
   - Segunda pasada con modelo más preciso
   - Impacto: +15-20% precision@5
   - Esfuerzo: Alto

6. **Graph RAG Integration**
   - Usar el knowledge graph para mejorar retrieval
   - Navegar entidades → chunks relevantes
   - Impacto: Mejor cobertura temática
   - Esfuerzo: Muy alto

### Medio Impacto / Bajo Esfuerzo

7. **MMR (Maximal Marginal Relevance)**
   - Balancear relevancia vs diversidad
   - Evitar chunks redundantes
   - Impacto: Mejor diversidad de fuentes
   - Esfuerzo: Medio

8. **Query Expansion (HyDE)**
   - Generar documentos hipotéticos para mejor retrieval
   - Impacto: Mejor cobertura
   - Esfuerzo: Medio

---

## 📊 Matriz de Priorización

| Técnica | Impacto | Esfuerzo | Prioridad |
|---------|---------|----------|-----------|
| Late Chunking | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ | P1 |
| Context Window | ⭐⭐⭐⭐ | ⭐⭐ | P1 |
| Chunk Explorer UI | ⭐⭐⭐⭐ | ⭐⭐⭐ | P1 |
| Semantic Chunking | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | P2 |
| Cross-Encoder Rerank | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ | P2 |
| MMR | ⭐⭐⭐ | ⭐⭐ | P2 |
| HyDE | ⭐⭐⭐⭐ | ⭐⭐⭐ | P3 |
| Graph RAG | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | P3 |

---

## 🔮 Hacia el Futuro: Agentic Chunking (Nivel 5)

La próxima frontera es el **chunking agentic**, donde un LLM decide dinámicamente dónde hacer los cortes basándose en:

- Flujo de ideas y coherencia temática
- Estructura lógica del documento
- Propósito del contenido

**Implementación conceptual:**

```typescript
// Agentic Chunker (futuro)
class AgenticChunker {
  async chunkDocument(doc: Document): Promise<Chunk[]> {
    // 1. LLM analiza estructura y flujo temático
    const analysis = await this.llm.analyze(doc.content);
    
    // 2. Identifica boundaries semánticos
    const boundaries = analysis.topicShifts;
    
    // 3. Genera chunks con metadata enriquecida
    return boundaries.map(b => ({
      content: b.text,
      metadata: {
        topic: b.topic,
        summary: b.summary,
        keyConcepts: b.concepts,
        parentSection: b.parent,
      }
    }));
  }
}
```

---

## 📋 Conclusión

### Estado Actual: 🟡 Bueno, pero mejorable

El sistema tiene una base sólida con LlamaIndex y múltiples estrategias de chunking, pero **no está aprovechando las técnicas más avanzadas de 2024-2025**.

### Próximos Pasos Recomendados

1. **Corto plazo (1-2 semanas)**:
   - Implementar late chunking
   - Agregar context window al retrieval
   - Mejorar UI de visualización de chunks

2. **Mediano plazo (1-2 meses)**:
   - Semantic chunking
   - Cross-encoder re-ranking
   - MMR para diversidad

3. **Largo plazo (3-6 meses)**:
   - Graph RAG integration
   - Agentic chunking
   - Sistema de feedback continuo

### Métricas de Éxito

- **Retrieval Accuracy**: Target +15% (baseline → con mejoras)
- **User Satisfaction**: Menos "no encontré la información"
- **Debuggability**: Tiempo para diagnosticar issues de retrieval

---

*Documento generado para análisis técnico del sistema RoboRAG*
