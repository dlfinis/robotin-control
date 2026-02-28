# Registro de Decisiones del Proyecto

## 2026-02-27: Análisis del Sistema de Chunking

### Contexto
Se realizó una evaluación completa del sistema de chunking comparándolo con las mejores prácticas 2024-2025 para identificar oportunidades de mejora en el core del RAG.

### Estado Actual del Sistema

**Nivel de madurez**: 3/5 (Document-Specific Splitting)

**Componentes evaluados**:
- `llamaindex-chunker.ts` - Estrategias de chunking
- `chunk-embedder.ts` - Generación de embeddings
- `retrieval.service.ts` - Recuperación de chunks
- `prompt-builder.ts` - Construcción de prompts
- Knowledge Graph - Visualización y relaciones

### Hallazgos Principales

#### Fortalezas
1. **Arquitectura base sólida** con LlamaIndex
2. **Múltiples estrategias** (markdown, code, sentence)
3. **Búsqueda híbrida** implementada (80/20)
4. **Deduplicación** de chunks duplicados

#### Debilidades Críticas vs Benchmarks 2024
1. **Sin semantic chunking** - Corte por tamaño, no por significado
2. **Sin late chunking** - Técnica 2024 para embeddings precisos
3. **Sin re-ranking** con cross-encoder
4. **Chunks no integrados** en el knowledge graph
5. **Sin context window** - No incluye chunks adyacentes

### Benchmarks de Referencia

| Métrica | NVIDIA 2024 | Nuestro Estado | Gap |
|---------|-------------|----------------|-----|
| Page-level chunking | 0.648 accuracy | No implementado | -9% |
| Semantic chunking | +9% recall | No implementado | Alto |
| Late chunking | Mejor precisión | No implementado | Medio |
| Cross-encoder rerank | +15-20% P@5 | No implementado | Alto |

### Decisiones Tomadas

#### 1. Priorización de Mejoras

**P1 (Alto impacto/bajo esfuerzo)**:
- Late chunking - embeddings más precisos
- Context window - incluir chunks adyacentes
- Chunk Explorer UI - mejor visualización

**P2 (Alto impacto/alto esfuerzo)**:
- Semantic chunking - agrupar por significado
- Cross-encoder re-ranking - segunda pasada
- MMR - diversidad vs relevancia

**P3 (Medio impacto)**:
- Graph RAG - integrar con knowledge graph
- HyDE - expansión de query

#### 2. Estrategia de Implementación

**Fase 1**: Late chunking + Context window (2 semanas)
- Mayor ROI por esfuerzo invertido
- Mejora retrieval sin cambiar arquitectura

**Fase 2**: Semantic chunking (1-2 meses)
- Requiere rediseño del chunker
- Mayor impacto en calidad

**Fase 3**: Graph RAG + Agentic (3-6 meses)
- Visión a largo plazo
- Diferenciador competitivo

### Alternativas Consideradas

1. **Migrar a LangChain** → Rechazado: LlamaIndex es igual de capaz, migración costosa sin beneficio claro
2. **Chunking fijo más granular** → Rechazado: No aborda el problema semántico
3. **Mantener estado actual** → Rechazado: Gap significativo vs benchmarks 2024

### Documentación

Análisis completo disponible en: [`chunking-analysis.md`](./chunking-analysis.md)

---

## 2026-02-27: Runtime Settings Store

### Contexto
Se requería poder cambiar configuraciones (API keys, modelos) sin reiniciar el servidor, permitiendo ajustes dinámicos desde la UI.

### Decisiones Tomadas

#### 1. Arquitectura: Settings Store en Memoria
- **Store centralizado** (`settings-store.ts`) mantiene API keys y preferencias
- **Inicialización desde env vars** al arrancar el servidor
- **Actualización runtime** vía endpoints REST
- **Servicios reactivos**: LLM y Embedding services recargan configuración al cambiar

#### 2. Seguridad: Masking de API Keys
- Backend nunca retorna keys reales, solo `***` o `null`
- Frontend mantiene keys en localStorage
- Solo se envían al backend cuando el usuario explícitamente las ingresa

#### 3. Endpoints REST
| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/api/settings` | Obtener settings (keys enmascaradas) |
| POST | `/api/settings/api-keys` | Actualizar API keys |
| POST | `/api/settings/preferences` | Actualizar preferencias de modelo |

#### 4. Flujo de Sincronización
```
┌─────────────┐     saveSettings()      ┌─────────────┐
│   Frontend  │ ───────────────────────>│   Backend   │
│  (Vue.js)   │  POST /api/settings/*   │  (Bun)      │
└─────────────┘                         └─────────────┘
       │                                        │
       │ localStorage                      runtimeSettings
       │                                        │
       ▼                                        ▼
┌─────────────┐                         ┌─────────────┐
│  Persisted  │                         │   LLM/Emb   │
│  (browser)  │                         │  Services   │
└─────────────┘                         └─────────────┘
```

### Implementación

**Backend:**
- `src/core/settings/settings-store.ts` - Store en memoria
- `src/core/llm/llm.service.ts` - Usa `getApiKey()`, `getPreferences()`
- `src/main.ts` - Endpoints REST para settings

**Frontend:**
- `web/src/services/api/settings.ts` - Cliente API
- `web/src/components/layout/AppHeader.vue` - Llama `syncSettings()` al guardar

### Consecuencias

**Positivas:**
- Cambio de configuración sin reinicio
- UX fluida: settings se aplican inmediatamente
- Seguridad: keys nunca expuestas en API

**Negativas/Riesgos:**
- Settings no persisten entre reinicios del servidor (vuelven a env vars)
- No hay validación de API keys antes de guardar
- Posible race condition si múltiples usuarios cambian settings simultáneamente

### Alternativas Consideradas

1. **Base de datos para settings** → Rechazado: overkill para configuración simple
2. **Archivo de configuración dinámico** → Rechazado: complejidad de file watching
3. **Environment variables solo** → Rechazado: requiere reinicio para cambios

---

## 2026-02-07: Estrategia de Respuesta Híbrida y Filtrado de Conocimiento

### Contexto
Se requería definir cómo el asistente balancea información de documentos con capacidad de síntesis, evitando alucinaciones pero permitiendo respuestas enriquecidas.

### Decisiones Tomadas

#### 1. Proporción Híbrida: 70% Documentos / 30% Síntesis
- **Mínimo documental**: 70% de cada respuesta debe venir de documentos cargados
- **Máximo de síntesis**: 30% puede ser conexiones, explicaciones y contexto del modelo
- **Transparencia obligatoria**: Todo aporte del modelo debe marcarse con `[Síntesis: ...]`, `[Conexión: ...]`, etc.

#### 2. Umbral de Relevancia: 0.72 (Balanceado-Conservador)
| Rango | Acción | Modo |
|-------|--------|------|
| ≥ 0.85 | Alta relevancia | Respuesta documentada + síntesis |
| 0.72 - 0.84 | Media relevancia | Respuesta documentada |
| 0.50 - 0.71 | Baja relevancia | **Modo conversación general** |
| < 0.50 | Muy baja | Sugerir nuevo proyecto |

#### 3. Modo Conversación General
- Responde usando conocimiento del modelo
- **NO** enriquece el knowledge graph del proyecto
- **NO** guarda en memoria a largo plazo
- **Mantiene** coherencia conversacional básica
- Experiencia limpia sin ruido innecesario

#### 4. Conexiones Débiles
- Se mantienen si son **analogías o metáforas explícitas**
- Se etiquetan como `[Analogía: ...]` o `[Conexión débil: ...]`
- Decay de 7 días si no se reafirman
- Visualización diferenciada en el grafo (líneas punteadas)

#### 5. Sugerencia de Nuevo Proyecto
- Trigger: 3+ interacciones off-topic consistentes en 7 días
- Acción: Ofrecer crear proyecto separado
- Beneficio: Knowledge graphs aislados, sin contaminación

### Parámetros Configurados

```typescript
const CONFIG = {
  hybridRatio: {
    documents: 0.70,
    synthesis: 0.30
  },
  relevanceThresholds: {
    onTopic: 0.72,           // Umbral balanceado-conservador
    generalMode: 0.50,       // Mínimo para modo conversación
    suggestProject: 0.50     // Máximo antes de sugerir nuevo proyecto
  },
  weakLinks: {
    decayDays: 7,            // Tiempo de vida de conexiones débiles
    minSimilarity: 0.65      // Mínimo para mantener como débil
  },
  newProjectSuggestion: {
    minInteractions: 3,      // Interacciones antes de sugerir
    timeWindowDays: 7,       // Ventana de tiempo
    minConsistency: 0.80     // Similitud mínima entre temas off-topic
  }
};
```

### Justificación

**¿Por qué 0.72?**
- 0.90 sería demasiado estricto, perdiendo conexiones válidas por analogía
- 0.60 sería permisivo, riesgo de contaminación
- 0.72 es el punto donde se filtran "perros" (0.23) pero se mantienen analogías válidas (0.68-0.75)

**¿Por qué modo conversación general?**
- Permite preguntas tangenciales sin contaminar el grafo
- Usuario puede hacer consultas ocasionales fuera del tema
- Experiencia limpia: solo se notifica si es recurrente

**¿Por qué conexiones débiles?**
- Las analogías son útiles para aprendizaje ("SPIN es como condicionamiento operante")
- El conocimiento humano se construye por asociación
- Con transparencia y decay, el riesgo es mínimo

### Consecuencias

**Positivas:**
- Knowledge graph limpio y relevante
- Respuestas enriquecidas cuando aplica
- Flexibilidad para el usuario
- Transparencia total

**Negativas/Riesgos:**
- Complejidad adicional en implementación
- Requiere embeddings para evaluación de relevancia
- Posible pérdida de conexiones "borderline" válidas

### Alternativas Consideradas

1. **100% documentos siempre** → Rechazado: respuestas pobres, frustración del usuario
2. **Sin filtrado** → Rechazado: contaminación garantizada del grafo
3. **Umbral 0.90 (muy estricto)** → Rechazado: perdería analogías valiosas
4. **Umbral 0.60 (permisivo)** → Rechazado: riesgo alto de contaminación

### Implementación

Ver especificación completa: [`hybrid-response-strategy.md`](./technical-specs/hybrid-response-strategy.md)

Componentes a desarrollar:
- `RelevanceAssessor`: Evaluación semántica de interacciones
- `KnowledgeGraphUpdater`: Actualización condicional del grafo
- `OffTopicTracker`: Detección de patrones off-topic
- `ProjectSuggester`: Sugerencia de nuevos proyectos

---

*Decisión registrada: 2026-02-07*  
*Estado: Aprobada para implementación*
