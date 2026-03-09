# Sprint 11: Knowledge System Integration

**Fecha**: 2026-03-01 al 2026-03-14  
**Objetivo**: Integrar el Knowledge Inference & Reasoning System con el flujo existente de RoboRAG

---

## Contexto

En el Sprint 10 implementamos el **Knowledge Inference & Reasoning System** completo con 6 componentes y ~4,000 líneas de código. Este sistema proporciona capacidades avanzadas de razonamiento sobre conocimiento, pero aún no está integrado con el flujo principal de la aplicación.

Este sprint se enfoca en la **integración práctica** para que los usuarios puedan beneficiarse del sistema de conocimiento en sus interacciones diarias.

---

## Objetivos del Sprint

### 1. Integración Backend (Prioridad: Alta)

#### 1.1 Integrar con RetrievalService
**Archivos a modificar:**
- `src/core/retrieval/retrieval.service.ts`

**Tareas:**
- [ ] Inyectar `KnowledgeIntegrationService` en `RetrievalService`
- [ ] Modificar `retrieve()` para enriquecer chunks con inferencias
- [ ] Agregar opción `enableKnowledgeInference` (default: true)
- [ ] Manejar errores graceful (fallback a retrieval estándar)

**Código esperado:**
```typescript
async retrieve(query: string, options: RetrievalOptions): Promise<RetrievalResult> {
  // 1. Retrieval estándar
  const chunks = await this.standardRetrieve(query, options);
  
  // 2. Enriquecer con conocimiento (si está habilitado)
  if (options.enableKnowledgeInference !== false) {
    const enriched = await this.knowledgeService.enrichRetrievedChunks(chunks, query);
    return {
      chunks: enriched.enrichedChunks,
      inferredContext: enriched.inferredContext,
      confidence: enriched.confidence,
    };
  }
  
  return { chunks };
}
```

#### 1.2 Integrar con PromptBuilder
**Archivos a modificar:**
- `src/core/prompts/prompt-builder.ts`

**Tareas:**
- [ ] Agregar método `buildPromptWithKnowledge()`
- [ ] Incluir `inferredContext` en el contexto del prompt
- [ ] Formatear reasoning paths para el LLM
- [ ] Agregar instrucciones al system prompt sobre cómo usar inferencias

**Código esperado:**
```typescript
buildPromptWithKnowledge(
  query: string,
  retrievedChunks: Chunk[],
  knowledgeContext: KnowledgeContext,
): Prompt {
  const context = this.formatContext(retrievedChunks);
  const inferred = knowledgeContext.inferredKnowledge 
    ? `\n\nInferred connections:\n${knowledgeContext.inferredKnowledge}` 
    : '';
  
  return {
    system: this.buildSystemPrompt() + this.getKnowledgeInstructions(),
    user: `Context:\n${context}${inferred}\n\nQuestion: ${query}`,
  };
}
```

#### 1.3 API Endpoints para Knowledge
**Archivos a crear/modificar:**
- `src/api/routes/knowledge.ts` (nuevo)
- `src/api/server.ts` (modificar)

**Endpoints a agregar:**
| Método | Endpoint | Descripción |
|--------|----------|-------------|
| POST | `/api/knowledge/query` | Query con inferencia |
| GET | `/api/knowledge/entities` | Listar entidades del proyecto |
| GET | `/api/knowledge/relationships` | Listar relaciones |
| POST | `/api/knowledge/infer` | Inferir conexiones para una entidad |
| GET | `/api/knowledge/documents/related` | Documentos relacionados |

### 2. UI/Frontend (Prioridad: Alta)

#### 2.1 Visualización de Reasoning Paths
**Componentes a crear:**
- `web/src/components/knowledge/ReasoningPath.vue`
- `web/src/components/knowledge/InferenceBadge.vue`

**Diseño:**
```
┌─────────────────────────────────────────┐
│ Reasoning Path                          │
│ ┌─────┐    ┌─────┐    ┌─────┐         │
│ │ AI  │───>│ ML  │───>│ DL  │         │
│ └─────┘    └─────┘    └─────┘         │
│   95%        90%        85%            │
│                                         │
│ [Show evidence] [Explore graph]        │
└─────────────────────────────────────────┘
```

**Tareas:**
- [ ] Crear componente visual para mostrar paths
- [ ] Agregar badges de inferencia en sources panel
- [ ] Tooltips con explicaciones
- [ ] Animaciones de transición

#### 2.2 Panel de Sources Mejorado
**Archivos a modificar:**
- `web/src/components/chat/SourcesPanel.vue`

**Mejoras:**
- [ ] Separar sources directos vs inferidos
- [ ] Mostrar confidence score visualmente
- [ ] Agregar toggle "Show inferences"
- [ ] Highlight de entidades en común

#### 2.3 Knowledge Graph Explorer
**Componentes a crear:**
- `web/src/views/KnowledgeGraphView.vue`

**Features:**
- [ ] Visualización interactiva del grafo
- [ ] Búsqueda de entidades
- [ ] Filtrado por tipo de relación
- [ ] Zoom y pan
- [ ] Click para explorar conexiones

### 3. Persistencia y Performance (Prioridad: Media)

#### 3.1 Persistencia del Knowledge Graph
**Archivos a modificar:**
- `src/core/storage/metadata-store.ts`

**Tareas:**
- [ ] Crear tabla `knowledge_entities` en SQLite
- [ ] Crear tabla `knowledge_relations` en SQLite
- [ ] Implementar `saveKnowledgeGraph()`
- [ ] Implementar `loadKnowledgeGraph()`
- [ ] Migración para proyectos existentes

**Schema:**
```sql
CREATE TABLE knowledge_entities (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  description TEXT,
  attributes JSON,
  confidence REAL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE knowledge_relations (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  source_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  type TEXT NOT NULL,
  description TEXT,
  confidence REAL,
  evidence JSON,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

#### 3.2 Caching y Optimización
**Archivos a crear:**
- `src/core/knowledge/knowledge-cache.ts`

**Tareas:**
- [ ] Cache de inferencias por query
- [ ] TTL configurable (default: 5 minutos)
- [ ] Invalidación de cache al subir nuevos documentos
- [ ] LRU cache para entities/relations

**Código esperado:**
```typescript
class KnowledgeCache {
  private inferenceCache = new Map<string, CachedInference>();
  private readonly DEFAULT_TTL = 5 * 60 * 1000; // 5 min
  
  get(key: string): InferenceResult | undefined {
    const cached = this.inferenceCache.get(key);
    if (cached && Date.now() - cached.timestamp < this.DEFAULT_TTL) {
      return cached.result;
    }
    this.inferenceCache.delete(key);
    return undefined;
  }
  
  set(key: string, result: InferenceResult): void {
    this.inferenceCache.set(key, {
      result,
      timestamp: Date.now(),
    });
  }
  
  invalidate(projectId: string): void {
    // Invalidar todas las entradas del proyecto
  }
}
```

### 4. Feedback Loop (Prioridad: Media)

#### 4.1 Captura de Feedback
**Archivos a modificar:**
- `web/src/components/chat/MessageActions.vue`
- `src/api/routes/feedback.ts`

**Tareas:**
- [ ] Agregar botones "Helpful"/"Not helpful" en inferencias
- [ ] Endpoint para recibir feedback
- [ ] Almacenar feedback en base de datos
- [ ] Usar feedback para ajustar confianzas

#### 4.2 Mejora Continua
**Archivos a crear:**
- `src/core/knowledge/feedback-processor.ts`

**Tareas:**
- [ ] Analizar patrones de feedback
- [ ] Ajustar thresholds de confianza
- [ ] Identificar inferencias problemáticas
- [ ] Reporte de calidad periódico

---

## Cronograma

### Semana 1 (Mar 1-7): Backend Integration
- Día 1-2: Integración con RetrievalService
- Día 3-4: Integración con PromptBuilder
- Día 5-7: API endpoints y testing

### Semana 2 (Mar 8-14): Frontend & Polish
- Día 8-10: UI components (ReasoningPath, InferenceBadge)
- Día 11-12: Knowledge Graph Explorer
- Día 13-14: Persistencia, caching y feedback

---

## Métricas de Éxito

### Técnicas
- [ ] Tiempo de inferencia < 500ms (p95)
- [ ] Cache hit rate > 60%
- [ ] Zero errores en fallback
- [ ] Tests de integración pasando

### UX
- [ ] Usuarios pueden ver reasoning paths
- [ ] Toggle para habilitar/deshabilitar inferencias
- [ ] Feedback visual claro de sources directos vs inferidos
- [ ] Knowledge graph explorer funcional

### Negocio
- [ ] Respuestas con mayor contexto
- [ ] Conexiones entre documentos descubiertas
- [ ] Mayor satisfacción del usuario

---

## Riesgos y Mitigación

| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|-------------|---------|------------|
| Latencia alta | Media | Alto | Caching agresivo, lazy loading |
| Inferencias incorrectas | Media | Medio | Feedback loop, thresholds conservadores |
| Complejidad UI | Baja | Medio | Diseño iterativo, user testing |
| Breaking changes | Baja | Alto | Feature flags, gradual rollout |

---

## Definición de "Done"

- [ ] Backend integrado con RetrievalService y PromptBuilder
- [ ] API endpoints funcionando y documentados
- [ ] UI mostrando reasoning paths e inferencias
- [ ] Persistencia implementada
- [ ] Caching funcionando
- [ ] Tests pasando
- [ ] Documentación actualizada
- [ ] Code review aprobado

---

## Notas

### Decisiones Pendientes

1. **¿Habilitar inferencias por default?**
   - Opción A: Sí (mayor valor, posible latencia)
   - Opción B: No (opt-in, menor sorpresa)
   - **Recomendación**: Opción A con buen caching

2. **¿Cuántos hops de inferencia?**
   - Opción A: 2 hops (rápido, conservador)
   - Opción B: 3 hops (más completo, más lento)
   - **Recomendación**: 2 hops default, configurable

3. **¿Persistir todas las inferencias?**
   - Opción A: Sí (más completo, más storage)
   - Opción B: Solo high-confidence (> 0.8)
   - **Recomendación**: Opción B inicialmente

---

*Plan creado: 2026-02-28*  
*Sprint 11: Integration Phase*
