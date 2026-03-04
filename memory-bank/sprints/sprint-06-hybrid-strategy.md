# Sprint 6: Estrategia Híbrida y UI Web Completa

**Estado**: ✅ Completado  
**Fecha**: 2026-02-20  
**Commit**: `7f5d1ac`

---

## Objetivos

1. Implementar estrategia de respuesta híbrida (70% documentos / 30% síntesis)
2. Proteger knowledge graph contra contaminación de temas off-topic
3. Completar interfaz web funcional
4. Implementar citas inline con tooltips
5. Agregar panel de sources plegable

---

## Funcionalidades Implementadas

### Backend

#### Estrategia Híbrida de Respuesta
- ✅ Proporción 70% documentos / 30% síntesis
- ✅ System prompts adaptativos según cobertura documental
- ✅ Marcadores de transparencia: `[Conexión: ...]`, `[Síntesis: ...]`, etc.
- ✅ Estimación de cobertura: full/high/medium/low/minimal

#### Filtrado de Conocimiento
- ✅ Umbral de relevancia: 0.72 (balanceado-conservador)
- ✅ Cálculo de similitud Jaccard sobre keywords
- ✅ Modo conversación general para temas off-topic
- ✅ Knowledge Graph por proyecto con entidades filtradas
- ✅ Conexiones débiles con decay de 7 días
- ✅ Sugerencia de nuevo proyecto para temas recurrentes

#### API Endpoints
- ✅ `POST /api/query` - Query con estrategia híbrida
- ✅ `POST /api/query/stream` - Streaming con metadata
- ✅ `GET /api/projects/:id/knowledge-graph` - Grafo del proyecto
- ✅ `GET /api/documents/:id/chunks` - Chunks de documento

### Frontend

#### Vistas Implementadas
- ✅ `Query.vue` - Chat con citas inline y sources plegables
- ✅ `Memory.vue` - Sesiones reales del chat store
- ✅ `KnowledgeGraph.vue` - Grafo con datos del proyecto
- ✅ `Projects.vue` - Gestión de proyectos
- ✅ `Documents.vue` - Gestión de documentos
- ✅ `Dashboard.vue` - Estadísticas del sistema
- ✅ `Logs.vue` - Logs en tiempo real

#### Componentes
- ✅ `AppHeader.vue` - Settings modal funcional
- ✅ `AppSidebar.vue` - Navegación
- ✅ `StatCard.vue` - Tarjetas de estadísticas

#### Features UI
- ✅ Citas inline `[1]`, `[2]` con tooltips nativos
- ✅ Panel de sources plegable con relevancia
- ✅ Botón de copiar respuesta
- ✅ Settings con API endpoint, modelo, reasoning toggle
- ✅ Tema dinámico PrimeVue

---

## Configuración del Sistema

```typescript
const HYBRID_CONFIG = {
  ratio: { documents: 0.70, synthesis: 0.30 },
  relevanceThresholds: {
    onTopic: 0.72,
    generalMode: 0.50,
    suggestProject: 0.50
  },
  weakLinks: {
    decayDays: 7,
    minSimilarity: 0.65
  },
  newProjectSuggestion: {
    minInteractions: 3,
    timeWindowDays: 7,
    minConsistency: 0.80
  }
};
```

---

## Árbol de Decisión de Relevancia

```
similarity ≥ 0.85  →  Enriquecer KG + síntesis
similarity 0.72-0.84 → Enriquecer KG
similarity 0.50-0.71 → Modo conversación general
similarity < 0.50 → Sugerir nuevo proyecto
```

---

## Casos de Uso Soportados

### Caso A: On-Topic (Relevancia 0.85)
Respuesta documentada + síntesis de conexiones

### Caso B: Off-Topic (Relevancia 0.45)
Modo conversación general, NO enriquece KG

### Caso C: Analogía (Relevancia 0.68)
Enriquece KG con marca `[Analogía: ...]`, conexión débil

### Caso D: Sugerencia Nuevo Proyecto
3+ interacciones off-topic consistentes → sugerir crear proyecto

---

## Métricas de Calidad

| Métrica | Método | Umbral |
|---------|--------|--------|
| Cobertura documental | Auto-evaluación | ≥ 70% |
| Tasa de follow-ups | Conteo | < 20% |
| Thumbs down | Feedback | < 5% |
| Coherencia | Evaluación | > 95% |

---

## Archivos Clave

### Backend
- `src/main.ts` - Servidor principal con estrategia híbrida

### Frontend
- `web/src/views/Query.vue` - Interfaz de chat
- `web/src/stores/chat.ts` - Store de conversaciones
- `web/src/components/layout/AppHeader.vue` - Settings

### Documentación
- `memory-bank/technical-specs/hybrid-response-strategy.md` - Especificación completa
- `memory-bank/decision-log.md` - Registro de decisiones

---

## Próximos Pasos (Post-Sprint)

1. **Embeddings reales**: Reemplazar Jaccard con embeddings semánticos
2. **Feedback implícito**: Aprender de tiempo de lectura y follow-ups
3. **Visualización de confianza**: Mostrar nivel de confianza en UI
4. **Exportación de KG**: Descargar grafo como JSON/GraphML
5. **Importación de proyectos**: Clonar proyectos con su KG

---

*Sprint completado: 2026-02-20*
*Commit: 7f5d1ac*
