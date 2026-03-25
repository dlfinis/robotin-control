# Alfrederix - Executive Summary

> **Estado del Sistema:** Fase 5 Completada - Todos los componentes implementados y modularizados

---

## 📊 El Problema que Resolvimos

**Caso Real: "El Arte de Vender"**
- ❌ RAG simple fallaba conectando ideas relacionadas
- ❌ "Cómo vender" ≠ "Cómo cerrar tratos" ≠ "Cómo conseguir clientes" (para el sistema)
- ❌ No había contexto jerárquico (capítulos, secciones)
- ❌ Las respuestas eran fragmentos sin síntesis

**Necesidad:** Inferencia semántica que conecte conceptos, no solo keyword matching.

---

## 🏗️ Arquitectura Actual (Modular)

Cada componente puede habilitarse/deshabilitarse independientemente vía **Feature Flags**.

```
┌─────────────────────────────────────────────────────────────────┐
│                    INGESTA DE DOCUMENTOS                         │
├─────────────────────────────────────────────────────────────────┤
│  ✅ YouTube Videos      - yt-dlp + Whisper                      │
│  ✅ Audio Files         - Groq Whisper                          │
│  ✅ PDF Documents       - pdf-parse + texto                      │
│  ✅ Text/Documents      - Directo                                │
│  🚧 Vision AI (PDF)     - GPT-4o Vision (FUTURO - desactivado)  │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│                    CHUNKING & EMBEDDINGS                         │
├─────────────────────────────────────────────────────────────────┤
│  ✅ Semantic Chunking   - Por párrafos/temas                    │
│  ✅ Parent-Child        - Jerarquía H1-H2-H3 (opcional)         │
│  ✅ Embeddings          - text-embedding-3-small o local        │
│  ✅ Vector Store        - LanceDB                                │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│                    RETRIEVAL (Búsqueda)                          │
├─────────────────────────────────────────────────────────────────┤
│  ✅ Vector Search       - Búsqueda semántica (base)             │
│  ✅ BM25 + Hybrid       - Keywords + semántica (opcional)       │
│  ✅ Re-ranking          - Cohere Rerank (opcional)              │
│  ✅ Context Window      - Chunks adyacentes (opcional)          │
│  ✅ Deduplication       - Elimina duplicados                    │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│                    INFERENCIA SEMÁNTICA                          │
├─────────────────────────────────────────────────────────────────┤
│  ✅ Knowledge Graph     - Conecta conceptos (opcional)          │
│  ✅ Multi-Query         - Expansión de queries (opcional)       │
│  ✅ Few-Shot Prompting  - Aprende del feedback (opcional)       │
│  ✅ Query Analysis      - Detecta intención                     │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│                    GENERACIÓN DE RESPUESTAS                      │
├─────────────────────────────────────────────────────────────────┤
│  ✅ LLM Generation      - GPT-4o-mini / DeepSeek / etc          │
│  ✅ Streaming           - SSE para UX real-time                 │
│  ✅ Sequential Thinking - Razonamiento multi-paso (opcional)    │
│  🚧 Agent Mode          - Tools (ALPHA - experimental)          │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│                    FEEDBACK & MEJORA                             │
├─────────────────────────────────────────────────────────────────┤
│  ✅ Feedback Loop       - Thumbs up/down                        │
│  ✅ Few-Shot Learning   - Usa feedback positivo                 │
│  ✅ Dataset Export      - Para futuro fine-tuning               │
│  🚧 Fine-tuning         - OpenAI integration (preparado)        │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🎛️ Feature Flags - Configuraciones Predefinidas

### 1. Minimal (Rápido, barato)
```typescript
{
  retrieval: { vectorSearch: true, bm25: false, reranking: false, contextWindow: false },
  inference: { knowledgeGraph: false, multiQuery: false, fewShot: false },
  generation: { sequentialThinking: false, agentMode: false },
  ingestion: { visionAI: false, audio: true, youtube: true }
}
```
**Use case:** Prototipos, queries simples, presupuesto limitado.

### 2. Balanced (Recomendado - Coach Financiero)
```typescript
{
  retrieval: { vectorSearch: true, bm25: true, reranking: false, contextWindow: true },
  inference: { knowledgeGraph: true, multiQuery: true, fewShot: true },
  generation: { sequentialThinking: false, agentMode: false },
  ingestion: { visionAI: false, audio: true, youtube: true }
}
```
**Use case:** Producción, buena calidad sin sobre-costos.

### 3. Full Inference (Máxima calidad)
```typescript
{
  retrieval: { vectorSearch: true, bm25: true, reranking: true, contextWindow: true },
  inference: { knowledgeGraph: true, multiQuery: true, fewShot: true },
  generation: { sequentialThinking: true, agentMode: false },
  ingestion: { visionAI: false, audio: true, youtube: true }
}
```
**Use case:** Investigación legal, análisis complejos.

### 4. Experimental (Todo habilitado)
```typescript
{
  retrieval: { vectorSearch: true, bm25: true, reranking: true, contextWindow: true },
  inference: { knowledgeGraph: true, multiQuery: true, fewShot: true },
  generation: { sequentialThinking: true, agentMode: true },
  ingestion: { visionAI: false, audio: true, youtube: true }
}
```
**Use case:** Testing, desarrollo.

---

## 📈 Estado de Componentes

| Componente | Estado | Tests | Producción Ready |
|------------|--------|-------|------------------|
| Vector Search | ✅ Stable | 200+ | ✅ SÍ |
| BM25 Hybrid | ✅ Beta | 35+ | ✅ SÍ |
| Context Window | ✅ Beta | 40+ | ✅ SÍ |
| Re-ranking | ✅ Beta | 15+ | ✅ SÍ |
| Knowledge Graph | ✅ Beta | 25+ | ✅ SÍ |
| Multi-Query | ✅ Beta | 20+ | ✅ SÍ |
| Few-Shot | ✅ Stable | 16+ | ✅ SÍ |
| Feedback Loop | ✅ Stable | 25+ | ✅ SÍ |
| Streaming | ✅ Stable | 30+ | ✅ SÍ |
| Sequential Thinking | ⚠️ Beta | 12+ | ⚠️ Revisar |
| Agent Mode | 🚧 Alpha | 10+ | ❌ NO (experimental) |
| Vision AI | 🚧 Disabled | 5 | ❌ NO (futuro) |
| Fine-tuning | ✅ Beta | 10+ | ⚠️ Preparado |

**Total Tests:** 382 backend tests ✅ passing

---

## 💰 Costos Operativos (Estimado)

### Configuración: Balanced (Recomendada)

| Componente | Costo por Query | Notas |
|------------|-----------------|-------|
| Embeddings | $0.0001 | text-embedding-3-small |
| Vector Search | $0 | LanceDB local |
| BM25 | $0 | En memoria |
| Knowledge Graph | $0.001 | Inferencia local |
| Few-Shot | $0 | SQLite local |
| LLM (GPT-4o-mini) | $0.00015 | ~1K tokens |
| **Total** | **~$0.00025** | ~$0.25 por 1000 queries |

### Optimizaciones:
- Cache de embeddings: Reutiliza embeddings frecuentes
- Few-shot sampling: Solo top 3 ejemplos
- No re-ranking: Ahorra $0.001/query (Cohere)
- No Vision AI: Ahorra $0.005-0.015/imagen

---

## 🎯 Para el Caso "Coach Financiero"

### Configuración Recomendada: **Balanced**

```bash
# .env
FEATURE_PRESET=balanced

# O manualmente:
RETRIEVAL_BM25=true
RETRIEVAL_CONTEXT_WINDOW=true
INFERENCE_KNOWLEDGE_GRAPH=true
INFERENCE_MULTI_QUERY=true
INFERENCE_FEW_SHOT=true
GENERATION_SEQUENTIAL_THINKING=false
```

### Por qué funciona:

1. **BM25 + Vector**: Captura tanto "cierre de ventas" como "cerrar tratos"
2. **Context Window**: Si encuentra un párrafo relevante, trae el contexto del capítulo
3. **Knowledge Graph**: Conecta "prospección" → "generación de leads" → "captación de clientes"
4. **Few-Shot**: Aprende que cuando pregunten "cómo vender", el estilo X funciona mejor
5. **Multi-Query**: "Cómo conseguir clientes" → expande a "prospección", "leads", "funnel"

### Ejemplo de flujo:

```
Usuario: "cómo puedo conseguir más clientes"
    ↓
[Multi-Query] Genera variantes:
  - "técnicas de prospección"
  - "generar leads de calidad"  
  - "aumentar cartera de clientes"
    ↓
[Hybrid Retrieval] Vector + BM25
  Vector encuentra: "la prospección es el primer paso..."
  BM25 refuerza: "clientes", "leads", "prospección"
    ↓
[Context Window] Expande contexto
  Chunk original: "la prospección es el primer paso..."
  + Chunk anterior: "Capítulo 3: Encontrando Clientes Ideales"
  + Chunk siguiente: "El funnel de ventas comienza con..."
    ↓
[Knowledge Graph] Conecta conceptos
  "prospección" → relacionado con → "lead generation"
  "clientes" → relacionado con → "funnel de ventas"
    ↓
[Few-Shot] Añade ejemplos exitosos
  "Ejemplo similar (90% match): 'cómo encontrar clientes' → Respuesta X (👍)"
    ↓
[LLM] Genera respuesta conectando todo
```

---

## 🔧 Cómo Usar

### 1. Iniciar con configuración:

```bash
# Default: balanced
bun run start

# Minimal (rápido)
FEATURE_PRESET=minimal bun run start

# Full inference (máxima calidad)
FEATURE_PRESET=fullInference bun run start
```

### 2. Cambiar en runtime (API):

```typescript
// Cambiar a minimal para query simple
POST /api/query
{
  "query": "hola",
  "forceSimple": true  // Ignora features avanzados para esta query
}

// Query compleja con todo habilitado
POST /api/query
{
  "query": "analiza mi situación financiera y recomienda estrategia",
  "forceSequentialThinking": true
}
```

### 3. Subir documentos:

```bash
# YouTube
bun run cli youtube "https://youtube.com/watch?v=..." --project coaching

# PDF
bun run cli upload "El_Arte_de_Vender.pdf" --project coaching

# Audio
bun run cli audio "sesion_coaching.mp3" --project coaching
```

---

## 🚧 Roadmap

### Fase 6: Estabilización (Próximo)
- [ ] Benchmark de calidad con "El Arte de Vender"
- [ ] Tests de integración end-to-end
- [ ] Optimización de costos (cuándo usar re-ranking)
- [ ] Documentación de API completa

### Fase 7: Mejoras Futuras
- [ ] Vision AI para diagramas (desactivado ahora)
- [ ] Agent Mode refinado (alpha ahora)
- [ ] Fine-tuning con volumen suficiente
- [ ] Knowledge Graph visual

---

## 📁 Archivos Clave

| Archivo | Descripción |
|---------|-------------|
| `docs/ARCHITECTURE-STATUS.md` | Estado detallado de cada componente |
| `src/core/settings/feature-flags.ts` | Configuración de features |
| `src/core/query/query-engine.ts` | Motor de queries principal |
| `src/core/query/retrieval.service.ts` | Servicio de retrieval modular |

---

## ✅ Checklist: Coach Financiero Ready

- [x] Ingesta multimedia completa
- [x] RAG semántico funcional
- [x] Conexión de conceptos (Knowledge Graph)
- [x] Contexto jerárquico (Parent-Child)
- [x] Aprendizaje del feedback (Few-Shot)
- [x] Streaming de respuestas
- [x] Interfaz web funcional
- [x] API REST completa
- [x] Tests automatizados (382)
- [x] Documentación técnica
- [ ] Benchmark de calidad (pendiente)
- [ ] Deployment guide (pendiente)

---

**Estado:** Sistema completo, modular, listo para producción con configuración "balanced".

**Recomendación:** Usar `FEATURE_PRESET=balanced` para coach financiero. Tiene todo lo necesario sin overhead innecesario.
