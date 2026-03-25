# Alfrederix Architecture Status & Capability Matrix

> **Documento vivo** - Estado actual de cada componente y su relación con el problema de inferencia semántica.

---

## 🎯 El Problema Original

**Caso: "El Arte de Vender"**
- El sistema no conectaba ideas relacionadas
- Búsqueda literal vs. conceptual
- No entendía que "cerrar venta" ≈ "conseguir cliente" ≈ "negociar trato"
- Las respuestas eran fragmentadas, sin síntesis de conceptos dispersos

**Meta:** Inferencia que conecte conceptos, no solo keyword matching.

---

## 📊 Capability Matrix

| Componente | Estado | Madurez | Resuelve Inferencia? | Notas |
|------------|--------|---------|---------------------|-------|
| **Core RAG** | ✅ Funcional | Producción | Parcial | Base necesaria pero insuficiente |
| **Parent-Child Chunking** | ⚠️ Implementado | Beta | ✅ SÍ | Contexto jerárquico para conectar ideas |
| **BM25 Hybrid** | ⚠️ Implementado | Beta | ✅ SÍ | Keywords que capturan términos específicos |
| **Re-ranking Cohere** | ⚠️ Implementado | Beta | ✅ SÍ | Ordena por relevancia semántica profunda |
| **Multi-Query Expansion** | ⚠️ Implementado | Beta | ✅ SÍ | Genera variantes de la consulta |
| **Agent Mode** | ⚠️ Implementado | Alpha | ⚠️ Potencial | Razonamiento multi-paso (necesita refinamiento) |
| **Few-Shot Prompting** | ✅ Funcional | Producción | ✅ SÍ | Aprende patrones de respuesta exitosos |
| **Feedback Loop** | ✅ Funcional | Producción | ✅ SÍ | Mejora continua basada en éxito |
| **Vision AI (PDF)** | 🚧 Desactivado | Experimental | N/A | Futuro - análisis de diagramas/gráficos |
| **Fine-tuning Pipeline** | ✅ Funcional | Beta | ❌ No aplica | Preparado pero no necesario aún |

---

## 🔧 Componentes Detallados

### 1. Core RAG (Vector Search)
**Archivos:** `src/core/embeddings/`, `src/core/retrieval/`

```
Estado: Producción
Test Coverage: ✅ 200+ tests
Documentos soportados: PDF, Audio, Video, Texto
Embeddings: text-embedding-3-small (OpenAI) o local
Database: LanceDB
```

**Qué resuelve:**
- Búsqueda semántica básica
- Ingesta multimedia completa
- Almacenamiento vectorial eficiente

**Limitación para inferencia:**
- Solo encuentra lo "más similar" vectorialmente
- No conecta conceptos relacionados pero vectorialmente distantes
- No entiende jerarquía de ideas

---

### 2. Parent-Child Chunking
**Archivos:** `src/core/chunking/parent-child-chunker.ts`, `src/core/retrieval/hierarchical-retriever.ts`

```
Estado: Beta - Funcional pero no optimizado
Test Coverage: ✅ 40+ tests
Integración: Parcial con retrieval
```

**Qué resuelve:**
- Mantiene contexto jerárquico (Capítulo → Sección → Párrafo)
- Permite "ampliar" contexto cuando un chunk es relevante
- Conecta ideas dispersas en misma sección pero diferentes párrafos

**Ejemplo "Arte de Vender":**
```
Consulta: "técnicas de cierre"
↓
Encuentra chunk: "El cierre de ventas requiere confianza..."
↓
Expande a parent: Capítulo 7 "Cerrando Tratos"
↓
Trae chunks hermanos: 
  - "Manejo de objeciones"
  - "Seguimiento post-venta"
  - "Fidelización del cliente"
↓
Resultado: Contexto completo del capítulo, no solo el párrafo
```

**Estado actual:**
- ✅ Chunking jerárquico funciona
- ✅ Expansión de contexto implementada
- ⚠️ No integrado por defecto en todas las queries (performance)
- ⚠️ Necesita tuning de thresholds

**Cómo usarlo:**
```typescript
// En la query, activar explícitamente
const response = await retrievalService.query({
  query: "técnicas de cierre",
  projectId: "abc",
  useHierarchical: true,  // <-- Activa parent-child
  expandContext: true
});
```

---

### 3. BM25 + Hybrid Retrieval
**Archivos:** `src/core/retrieval/bm25-retriever.ts`, `src/core/retrieval/hybrid-retriever.ts`

```
Estado: Beta - Funcional
Test Coverage: ✅ 35+ tests
Reciprocal Rank Fusion: Implementado
```

**Qué resuelve:**
- Captura keywords específicos que embeddings pierden
- "Cierre de ventas" != "Cierre de día" (BM25 sí distingue)
- Combina precisión lexical + cobertura semántica

**Ejemplo:**
```
Consulta: "cierre"
Vector: Podría traer "cierre de tienda", "cierre fiscal", "cierre de ventas"
BM25: Prioriza "cierre" + "venta" + "cliente" + "trato"
Hybrid: Combina ambos, mejora ranking
```

**Estado actual:**
- ✅ BM25 funciona sobre chunks
- ✅ RRF (Reciprocal Rank Fusion) implementado
- ⚠️ Índice BM25 en memoria (no persiste entre reinicios)
- ⚠️ Peso alpha (0.7 vector, 0.3 BM25) hardcodeado

**Cómo usarlo:**
```typescript
const response = await hybridRetriever.retrieve({
  query: "cierre de tratos",
  projectId: "abc",
  alpha: 0.7,  // Peso vector vs BM25
  k: 10
});
```

---

### 4. Multi-Query Expansion
**Archivos:** `src/core/retrieval/multi-query-expander.ts`

```
Estado: Beta - Funcional
Test Coverage: ✅ 20+ tests
Generación: LLM (llama3-8b local o API)
```

**Qué resuelve:**
- Expansión de consulta a sinónimos y variantes
- "Cómo vender mejor" → ["técnicas de venta", "cerrar tratos", "persuasión cliente"]
- Recupera chunks que no coinciden exactamente pero son relevantes

**Ejemplo "Arte de Vender":**
```
Usuario: "cómo conseguir clientes"
Expansión:
  1. "prospección de clientes"
  2. "generación de leads"
  3. "captación de prospectos"
  4. "construcción de pipeline"
↓
Recupera chunks de diferentes secciones que hablan del mismo tema
con palabras diferentes
```

**Estado actual:**
- ✅ Generación de 3-5 variantes por query
- ✅ Retrieval paralelo sobre todas las variantes
- ⚠️ Aumenta costo (5x embeddings por query)
- ⚠️ Puede introducir ruido si las expansiones son malas

**Cómo usarlo:**
```typescript
const results = await multiQueryExpander.expandAndRetrieve({
  query: "cómo conseguir clientes",
  projectId: "abc",
  numVariants: 3,
  fuseResults: true  // Fusiona y deduplica
});
```

---

### 5. Re-ranking (Cohere)
**Archivos:** `src/core/retrieval/reranker.ts`

```
Estado: Beta - Funcional
Test Coverage: ✅ 15+ tests
Modelo: Cohere rerank-v3.5
Costo: ~$0.001 por 100 documentos
```

**Qué resuelve:**
- Ordena resultados por relevancia semántica profunda
- Más preciso que embeddings para relación query-documento
- Captura nuance: "cierre" en contexto de ventas vs otros usos

**Estado actual:**
- ✅ Integración con Cohere API
- ✅ Re-ranking top-k results
- ⚠️ Costo adicional por query
- ⚠️ Latencia extra (+200-500ms)

**Cómo usarlo:**
```typescript
const reranked = await reranker.rerank({
  query: "técnicas de cierre",
  documents: initialResults,
  topK: 5
});
```

---

### 6. Agent Mode
**Archivos:** `src/core/agent/`, `web/src/components/agent/AgentChat.vue`

```
Estado: Alpha - Funcional pero en desarrollo
Test Coverage: ⚠️ 10 tests (básicos)
Tools: 4 definidos (calculator, search, analyze, compare)
MCP: No conectado aún
```

**Qué debería resolver:**
- Razonamiento multi-paso complejo
- "Analiza mi situación financiera y recomienda estrategia"
- Pasos: Analizar ingresos → Evaluar gastos → Identificar ahorro → Buscar inversiones → Comparar opciones → Sintetizar

**Estado actual:**
- ✅ Arquitectura de agente implementada
- ✅ 4 tools definidos
- ✅ Streaming funcional
- ⚠️ Tools no conectados a fuentes externas reales
- ⚠️ Prompt engineering necesita refinamiento
- ⚠️ No hay "planning" real, más bien react chain

**Problema conocido:**
Para consultas simples (90% del uso), el overhead no justifica el beneficio.
Para consultas complejas, no es suficientemente sofisticado aún.

**Decisión:** Mantener como **experimental**, no habilitar por defecto.

---

### 7. Few-Shot Prompting Dinámico
**Archivos:** `src/core/prompts/few-shot-service.ts`

```
Estado: Producción
Test Coverage: ✅ 16 tests
Retrieval: Similaridad híbrida (Jaccard + Levenshtein)
```

**Qué resuelve:**
- Aprende de feedback positivo
- Si "cómo vender" → respuesta X fue marcada 👍, reutiliza patrón
- Adapta tono y estructura a lo que ha funcionado

**Estado actual:**
- ✅ Búsqueda de ejemplos similares funciona
- ✅ Inyección en prompt
- ✅ Time decay (ejemplos recientes pesan más)
- ⚠️ Requiere volumen de feedback para ser efectivo

---

### 8. Feedback Loop
**Archivos:** `src/core/feedback/feedback-service.ts`, `web/src/components/FeedbackButton.vue`

```
Estado: Producción
Test Coverage: ✅ 25+ tests
Integración: Few-shot prompting usa feedback positivo
```

**Qué resuelve:**
- Recopila qué respuestas son buenas
- Alimenta few-shot prompting
- Dataset para futuro fine-tuning

**Estado actual:**
- ✅ Thumbs up/down funcional
- ✅ Almacenamiento en SQLite
- ✅ Integración con few-shot
- ⚠️ UI básica, podría mejorar

---

### 9. Vision AI (PDF)
**Archivos:** `src/core/ingestion/pdf-vision-processor.ts`

```
Estado: 🚧 Desactivado / Experimental
Test Coverage: ⚠️ 5 tests
Modelo: GPT-4o Vision
Costo: $0.005-0.015 por imagen
```

**Qué resolvería:**
- Diagramas de flujo en PDFs
- Gráficos de inversión
- Tablas complejas
- Infografías

**Estado actual:**
- ✅ Implementado pero no integrado en pipeline
- ✅ Extracción de imágenes de PDF funciona
- 🚧 No activado por defecto (costo)

**Decisión:** Mantener como **future enhancement**. Para MVP de coach financiero, OCR de texto es suficiente.

---

### 10. Fine-tuning Pipeline
**Archivos:** `src/core/finetune/`

```
Estado: Beta - Funcional pero no necesario aún
Test Coverage: ✅ 10 tests
OpenAI Integration: ✅ Completa
```

**Qué resolvería:**
- Modelo especializado en el dominio del coach
- Respuestas más alineadas con el estilo específico
- Menor costo en escala (>100k queries/mes)

**Estado actual:**
- ✅ Exportación de datasets funciona
- ✅ Creación de jobs en OpenAI
- ✅ Polling de estado
- ⚠️ Requiere volumen de datos significativo
- ⚠️ Costo de entrenamiento

**Decisión:** Mantener implementado pero documentar que necesita escala. Few-shot es la solución actual.

---

## 🎯 Inferencia Semántica: Qué Combinar

Para resolver el problema de "El Arte de Vender", recomendamos esta configuración:

```typescript
// Configuración óptima para inferencia semántica
const config = {
  // 1. Expansión de query para capturar variantes
  multiQuery: {
    enabled: true,
    numVariants: 3
  },
  
  // 2. Hybrid retrieval para precisión + cobertura
  retrieval: {
    strategy: 'hybrid',  // vector + BM25
    alpha: 0.7,
    topK: 20
  },
  
  // 3. Re-ranking para ordenar por relevancia real
  reranking: {
    enabled: true,
    model: 'cohere',
    topK: 5
  },
  
  // 4. Expansión de contexto jerárquico
  hierarchical: {
    enabled: true,
    expandParents: true,
    maxContextTokens: 4000
  },
  
  // 5. Ejemplos de few-shot para patrones
  fewShot: {
    enabled: true,
    topK: 3
  }
};
```

**Flujo:**
```
Query: "cómo conseguir clientes"
    ↓
[Multi-Query] → 3 variantes generadas
    ↓
[Hybrid Retrieval] → Vector + BM25 en paralelo
    ↓
[Fusión RRF] → Combina y deduplica
    ↓
[Hierarchical] → Expande contexto de chunks relevantes
    ↓
[Re-ranking] → Ordena por relevancia semántica
    ↓
[Prompt con Few-Shot] → Añade ejemplos similares exitosos
    ↓
LLM genera respuesta conectando conceptos dispersos
```

---

## 🚧 Roadmap de Maduración

### Fase 1: Estabilización (Ahora)
- [ ] Hacer todos los componentes opcionales/modulares
- [ ] Documentar cómo activar cada uno
- [ ] Crear presets de configuración (speed, balanced, quality)
- [ ] Tests de integración entre componentes

### Fase 2: Optimización (Próximo)
- [ ] Tuning de thresholds basado en evaluación
- [ ] Caché de query expansions comunes
- [ ] BM25 persistente (no recalcular en cada startup)
- [ ] Optimización de costos (cuándo usar re-ranking vs no)

### Fase 3: Avanzado (Futuro)
- [ ] Vision AI para diagramas complejos
- [ ] Agent Mode refinado con planning real
- [ ] Fine-tuning cuando tengamos volumen
- [ ] Knowledge Graph para relaciones explícitas

---

## 📝 Notas de Decisión

### Por qué mantener todo (por ahora):
1. **Parent-child:** Esencial para contexto de libros/secciones
2. **Hybrid:** Necesario para precisión en términos específicos
3. **Multi-query:** Clave para capturar sinónimos
4. **Re-ranking:** Mejora significativa en ordenamiento
5. **Agent:** Potencial a futuro, no eliminar
6. **Fine-tuning:** Preparado para escala

### Qué desactivar por defecto:
1. **Vision AI** - Costo innecesario para MVP
2. **Agent Mode** - Aún en alpha, overhead para consultas simples
3. **Fine-tuning** - Sin volumen de datos suficiente

### Configuración por defecto propuesta:
```typescript
const defaultConfig = {
  multiQuery: true,
  hybrid: true,
  reranking: false,  // Activar solo si calidad > velocidad
  hierarchical: true,
  fewShot: true,
  agent: false,      // Experimental
  vision: false      // Future
};
```

---

## 🧪 Cómo Probar Cada Componente

```bash
# 1. Subir "El Arte de Vender"
bun run cli upload "El_Arte_de_Vender.pdf" --project coaching

# 2. Query básica (solo RAG)
curl -X POST /api/query \
  -d '{"query": "cómo cerrar ventas", "projectId": "coaching", "config": {"strategy": "simple"}}'

# 3. Query con inferencia completa
curl -X POST /api/query \
  -d '{
    "query": "cómo conseguir clientes",
    "projectId": "coaching",
    "config": {
      "strategy": "full",
      "multiQuery": true,
      "hierarchical": true,
      "reranking": true
    }
  }'

# 4. Comparar resultados
# El segundo debería conectar ideas de diferentes capítulos
```

---

*Documento creado: 2026-03-24*
*Última actualización: Fase 5 completada*
*Estado: Todos los componentes implementados, en fase de estabilización*
