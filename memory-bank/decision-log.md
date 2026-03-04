# Registro de Decisiones del Proyecto

## 2026-03-04: Testing Strategy & Validation Suite

### Contexto
Después de implementar el Knowledge Inference System, se identificó la necesidad de un sistema de testing robusto que permita validar el comportamiento del sistema con LLMs reales. Los tests unitarios con mocks no son suficientes para validar la calidad de las respuestas del sistema RAG.

### Decisiones

#### 1. Estrategia de Testing de 3 Niveles
- **Unit Tests** - Tests rápidos sin dependencias externas
- **Integration Tests** - Tests con mocks para flujos completos
- **Validation Tests** - Tests con LLM real para validar calidad

#### 2. Test Environment Configuration
- **Decisión**: Crear `.env.test` separado del `.env.local`
- **Razón**: Permite configurar API keys específicas para testing
- **Beneficio**: Tests de validación pueden ejecutarse en cualquier entorno

#### 3. Direct Service Access para Tests
- **Decisión**: Crear `ingestion-helper.ts` con acceso directo a servicios
- **Razón**: Evitar dependencia del servidor API para tests de validación
- **Implementación**: 
  - `ingestDocumentDirect()` - Ingestión sincrónica para tests
  - `createTestProjectDirect()` - Creación de proyectos vía MetadataStore
  - `checkDocumentStatus()` - Verificación de estado de indexación

#### 4. Parser Context Binding Fix
- **Problema**: Los parsers fallaban en tests con `TypeError: undefined is not an object`
- **Causa**: Bun maneja el contexto `this` diferente en ciertos escenarios
- **Solución**: Inline de métodos `bufferToString` en todos los parsers
- **Parsers arreglados**: OpenAPIParser, PlantUMLParser, y todos los demás

#### 5. Path Aliases para Tests
- **Decisión**: Configurar aliases en `bunfig.toml`
- **Razón**: Permitir imports `@/` desde archivos de test
- **Configuración**:
  ```toml
  [alias]
  "@" = "./src"
  "@core" = "./src/core"
  ```

### Implementación

**Archivos creados:**
- `.env.test` - Configuración de entorno de test
- `tests/utils/ingestion-helper.ts` - Helpers de ingestión directa
- `tests/utils/test-helpers.ts` - Helpers generales de test
- `tests/utils/test-config.ts` - Configuración de tests
- `tests/validation/simple-indexing.test.ts` - Test de indexación
- `tests/validation/database-config.test.ts` - Test de configuración
- `tests/validation/indexing-diagnostic.test.ts` - Diagnóstico de indexación

**Tests de validación implementados:**
- Simple Indexing: 4/4 tests pasando
- Database Config: 7/9 tests pasando (2 requieren servidor)
- Indexing Diagnostic: Funcional

### Métricas

**Cobertura de Tests:**
- Unit tests: 46 pasando
- Integration tests: 26 skipped (requieren configuración)
- Validation tests: 4+ pasando (con LLM real)

**Comandos disponibles:**
```bash
bun test                    # Unit + Integration
bun run test:validation     # Validation tests (INCLUDE_VALIDATION=true)
bun run test:ci            # CI/CD con cobertura
```

### Consecuencias

**Positivas:**
- Tests de validación con LLM real funcionando
- Ingestión directa para tests rápidos
- Parser fixes mejoran estabilidad general
- Infraestructura lista para evaluación continua

**Negativas/Riesgos:**
- Tests de validación son lentos (requieren LLM)
- Algunos tests requieren servidor corriendo
- Costo de API keys para tests frecuentes

### Próximos Pasos

1. **Evaluation Framework** - Integrar RAGAS/DeepEval
2. **Gold Dataset** - Crear dataset de evaluación
3. **CI/CD Pipeline** - Automatizar tests de validación
4. **Performance Benchmarks** - Tests de rendimiento

---

## 2026-02-28: Knowledge Inference & Reasoning System

### Contexto
Después de implementar las mejoras de chunking (Late Chunking, Context Window, Semantic Chunking) y el Runtime Settings Store, se identificó la necesidad de un sistema de procesamiento de conocimiento más profundo. El objetivo es mover RoboRAG de un sistema de retrieval básico a una plataforma de razonamiento sobre conocimiento textual.

### Análisis Estratégico 2026

**Tendencias de la Industria:**
- 2024: GraphRAG, Agentic RAG, Multimodal RAG
- 2025: Contextual Retrieval (Anthropic), HyDE, Fine-tuned embeddings
- 2026: **Deep reasoning**, **Causal inference**, **Knowledge synthesis**

**Decisiones Estratégicas:**

#### 1. Enfoque en Excelencia Textual (No Multimodal)
- **Decisión**: Posponer features multimodales (visión, PDF-as-images)
- **Razón**: Mayor ROI en procesamiento textual profundo vs. amplitud de modalidades
- **Meta**: "Best in class" para RAG textual

#### 2. Arquitectura de Knowledge System

**Componentes implementados:**
```
Knowledge Integration Service
├── KnowledgeGraphInferencer (multi-hop reasoning)
├── ContentAnalyzer (entity/relationship extraction)
├── KnowledgeGenerator (abductive/analogical reasoning)
├── ReasoningEngine (deductive/inductive/causal)
└── DocumentRelationshipSystem (cross-document analysis)
```

**Pipeline de procesamiento:**
```
Query → Analysis → Retrieval → Inference → Synthesis → Response
```

### Capacidades del Sistema

**1. Multi-hop Reasoning**
- Navegación de múltiples saltos en el grafo de conocimiento
- Path finding con confidence scoring
- Búsqueda bidireccional optimizada

**2. Content Analysis**
- Entity extraction con tipos semánticos
- Semantic relationship extraction
- Topic modeling
- Knowledge gap detection

**3. Knowledge Generation**
- Abductive reasoning (mejores explicaciones)
- Analogical reasoning (patrones entre dominios)
- Hypothesis generation (predicciones testeables)
- Cross-document synthesis

**4. Reasoning Engine**
- Deductive, inductive, abductive reasoning
- Causal reasoning (causa-efecto)
- Self-verification
- Explainable reasoning con chain-of-thought

**5. Document Relationships**
- Semantic similarity detection
- Citation analysis
- Temporal relationships
- Influence analysis
- Document clustering

### Métricas de Calidad

**Evaluación de Inferencias:**
- Precision: % de inferencias correctas
- Recall: % de conexiones descubiertas vs. existentes
- F1 Score: Balance precision/recall
- Avg Confidence: Calibración de confianzas

**Factores de Confianza:**
- Source support (número de fuentes)
- Reasoning chain length
- Entity confidence
- Relation strength
- Self-verification result

### Implementación

**Archivos creados:**
- `src/core/knowledge/knowledge-inferencer.ts` (1,027 líneas)
- `src/core/knowledge/content-analyzer.ts` (394 líneas)
- `src/core/knowledge/knowledge-generator.ts` (424 líneas)
- `src/core/knowledge/reasoning-engine.ts` (570 líneas)
- `src/core/knowledge/document-relationships.ts` (687 líneas)
- `src/core/knowledge/knowledge-integration.ts` (540 líneas)
- `src/core/knowledge/index.ts` (76 líneas)

**Tests:** 17 tests de integración, 53 tests totales pasando

**Documentación:** `docs/knowledge-system.md`

### Consecuencias

**Positivas:**
- Sistema de razonamiento sobre conocimiento (no solo retrieval)
- Respuestas con explicaciones del razonamiento
- Detección de conexiones implícitas
- Integración de múltiples fuentes
- Base para futuras mejoras (causal discovery, etc.)

**Negativas/Riesgos:**
- Mayor complejidad en el sistema
- LLM calls adicionales (costo/latencia)
- Knowledge graph en memoria (limitado por RAM)
- Requiere tuning de parámetros (maxHops, minConfidence)

### Próximos Pasos

**Integración con sistema existente:**
1. Conectar con `RetrievalService` para enriquecer chunks
2. Integrar con `PromptBuilder` para incluir contexto inferido
3. UI para visualizar reasoning paths
4. Feedback loop para mejora continua

**Mejoras futuras:**
- Persistencia del knowledge graph
- Incremental updates
- Probabilistic reasoning
- Causal discovery

---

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

**Fase 1**: Late chunking + Context window (2 semanas) ✅ COMPLETADO
- Mayor ROI por esfuerzo invertido
- Mejora retrieval sin cambiar arquitectura

**Fase 2**: Semantic chunking + Re-ranking (1-2 meses) ✅ COMPLETADO
- Requiere rediseño del chunker
- Mayor impacto en calidad

**Fase 3**: Knowledge Inference & Reasoning (2-3 semanas) ✅ COMPLETADO
- Sistema de razonamiento profundo
- Diferenciador competitivo 2026

**Fase 4**: Graph RAG Integration (pendiente)
- Integrar con knowledge graph existente
- Visualización de reasoning paths

**Fase 5**: Agentic RAG (pendiente)
- Sistema multi-agente
- Autonomous query refinement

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

*Última actualización: 2026-02-28*  
*Estado: Knowledge Inference System implementado, pendiente integración con sistema existente*
