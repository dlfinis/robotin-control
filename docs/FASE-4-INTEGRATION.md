# FASE 4: Integration & UI

## Objetivo
Integrar el Knowledge System implementado con el flujo real de la aplicación y crear UI para visualizar el razonamiento.

---

## Estado Actual

| Componente | Estado | Problema |
|------------|--------|----------|
| `KnowledgeIntegrationService` | ✅ Implementado | No se usa en el flujo de queries |
| `RetrievalService` | ✅ Implementado | Tiene soporte pero no activa knowledge inference |
| `PromptBuilder` | ✅ Implementado | Recibe `KnowledgeResponse` pero no lo usa efectivamente |
| Knowledge Graph UI | ✅ Existe | No muestra reasoning paths ni inferencias |

---

## Tareas

### Tarea 1: Integrar KnowledgeIntegrationService con RetrievalService
**Complejidad**: Media | **Tiempo**: 4-6 horas

Modificar `RetrievalService.retrieve()` para:
- Llamar a `KnowledgeIntegrationService.processQuery()` después del vector search
- Enriquecer chunks con conexiones inferidas
- Agregar timeout y manejo de errores

**Archivos**:
- `src/core/query/retrieval.service.ts`

---

### Tarea 2: Enriquecer PromptBuilder con Contexto Inferido
**Complejidad**: Media | **Tiempo**: 3-4 horas

Modificar `PromptBuilder` para:
- Incluir reasoning paths en system prompt
- Agregar sección KNOWLEDGE CONTEXT
- Crear indicadores visuales ([Source], [Inferred], [Synthesized])

**Archivos**:
- `src/core/query/prompt-builder.ts`

---

### Tarea 3: UI - Visualización de Reasoning Paths
**Complejidad**: Alta | **Tiempo**: 8-10 horas

Crear componentes Vue:
- `ReasoningPath.vue` - Timeline visual de pasos
- Modificar `ChatMessage.vue` para mostrar botón "Ver razonamiento"
- Badge "Usa inferencias" cuando aplica

**Archivos**:
- `web/src/components/chat/ReasoningPath.vue` (nuevo)
- `web/src/components/chat/ChatMessage.vue`

---

### Tarea 4: UI - Mostrar Inferencias en Panel de Sources
**Complejidad**: Media | **Tiempo**: 4-6 horas

Modificar `SourcesPanel.vue`:
- Agrupar sources por tipo (Directas / Inferidas)
- Mostrar confidence score para inferencias
- Iconos diferentes para cada tipo

**Archivos**:
- `web/src/components/chat/SourcesPanel.vue`

---

### Tarea 5: Feedback Loop - Capturar Feedback de Usuario
**Complejidad**: Media | **Tiempo**: 6-8 horas

Implementar:
- Tabla `knowledge_feedback` en SQLite
- `KnowledgeFeedbackService` para guardar/obtener feedback
- UI con botones 👍/👎 en cada inferencia
- Uso de feedback para ajustar confianza

**Archivos**:
- `src/core/knowledge/knowledge-feedback.ts` (nuevo)
- `web/src/components/chat/InferenceFeedback.vue` (nuevo)

---

### Tarea 6: Persistencia del Knowledge Graph
**Complejidad**: Alta | **Tiempo**: 8-12 horas

Implementar:
- Schema SQL: `knowledge_entities`, `knowledge_relations`
- `KnowledgePersistenceService`
- Integración con `KnowledgeGraphInferencer`
- Manejo de versiones e invalidación

**Archivos**:
- `src/core/knowledge/knowledge-persistence.ts` (nuevo)
- `src/core/repositories/knowledge-repository.ts`

---

### Tarea 7: Optimización de Performance
**Complejidad**: Media | **Tiempo**: 6-8 horas

Implementar:
- LRU cache para inferencias
- Lazy loading de entidades
- Async processing (paralelo con retrieval)
- Background jobs para precálculo

**Archivos**:
- `src/core/knowledge/knowledge-cache.ts` (ya existe, extender)
- `src/core/knowledge/knowledge-worker.ts` (nuevo)

---

## Dependencias

```
Tarea 1 → Tarea 2 → Tarea 3 ↔ Tarea 4
                    ↓
              Tarea 5 ↔ Tarea 6
                    ↓
              Tarea 7 (paralelo)
```

---

## Estimación Total

| Tarea | Tiempo |
|-------|--------|
| 1. Integrar con Retrieval | 4-6h |
| 2. Enriquecer PromptBuilder | 3-4h |
| 3. UI Reasoning Paths | 8-10h |
| 4. UI Sources Panel | 4-6h |
| 5. Feedback Loop | 6-8h |
| 6. Persistencia | 8-12h |
| 7. Optimización | 6-8h |
| **Total** | **39-54h** (~1 semana) |

---

## Criterios de Aceptación

- [ ] Las queries usan knowledge inference por defecto
- [ ] El usuario puede ver el reasoning path de cada respuesta
- [ ] Las fuentes se distinguen entre directas e inferidas
- [ ] El knowledge graph persiste entre reinicios
- [ ] El usuario puede dar feedback sobre inferencias
- [ ] Tiempo de respuesta no aumenta más de 500ms por knowledge inference

---

## Notas

- El Knowledge System ya está implementado (Sprint 10)
- Esta fase es puramente de integración y UI
- No requiere cambios en LLM providers ni embeddings
- Es base para FASE 5 (Graph RAG Visual) y FASE 7 (Agentic RAG)

---

*Documento creado: 2026-03-05*
