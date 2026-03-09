# 🧠 Contexto del Proyecto: Robotin Control

## Estado Actual del Proyecto

**Fase**: Pre-FASE 4 - Knowledge System implementado, pendiente integración  
**Fecha**: 2026-03-05

**Funcionalidades implementadas**:

### Semantic Code Parser (Nuevo - 2026-03-05)
- ✅ **Parser Semántico** - Análisis AST con Babel Parser:
  - `semantic-code.parser.ts` - Parser multi-lenguaje
  - Extracción de entidades: funciones, clases, métodos, interfaces
  - Detección de 9 patrones de negocio (CRUD, API, Auth, etc.)
  - Métricas de complejidad (ciclomática, cognitiva)
  - Análisis de dependencias (imports)
  - Soporte: TypeScript, JavaScript, Python, Go, Rust, Java, C/C++, C#
- ✅ **Integración con ParserFactory** - Uso automático para archivos de código
- ✅ **Tests** - 19 tests unitarios pasando
- ✅ **Documentación** - `docs/SEMANTIC_CODE_ANALYSIS.md`

### Testing Suite (Nuevo - Sprint 13)
- ✅ **Test Environment Configuration** - `.env.test` con API keys para testing
- ✅ **Validation Test Suite** - Tests de validación con LLM real:
  - `simple-indexing.test.ts` - Validación de indexación de documentos
  - `database-config.test.ts` - Validación de configuración
  - `indexing-diagnostic.test.ts` - Diagnóstico del pipeline de indexación
- ✅ **Test Helpers** - Utilidades para tests:
  - `ingestion-helper.ts` - Acceso directo a servicios de ingestión
  - `test-helpers.ts` - Helpers para crear proyectos y documentos de prueba
  - `test-config.ts` - Configuración y utilidades de test
- ✅ **Parser Fixes** - Arreglos en parsers para soportar tests:
  - OpenAPIParser - Manejo correcto de contexto `this`
  - PlantUMLParser - Manejo correcto de contexto `this`
  - Todos los parsers ahora funcionan en entorno de test
- ✅ **Path Aliases** - Configuración de aliases en `bunfig.toml` para imports en tests

### Core Backend
- ✅ **LlamaIndex Integration** - Chunking semántico con sentence/paragraph/markdown strategies
- ✅ **Unstructured.io Parser** - Parsing avanzado de PDFs, Word, Excel
- ✅ **Sistema de Embeddings** - Búsqueda semántica con 3 proveedores:
  - 🏠 **all-MiniLM-L6-v2** (local, gratis, 384d) - DEFAULT
  - 🌐 **OpenAI** (text-embedding-3-small, 1536d)
  - ⚡ **Mistral** (mistral-embed, 1024d)
- ✅ **Búsqueda Híbrida** - Embeddings (80%) + Keywords (20%)
- ✅ **Estrategia de respuesta híbrida** 70/30 con filtrado de relevancia
- ✅ **Knowledge Graph** por proyecto con protección contra contaminación
- ✅ **Modo conversación general** para temas off-topic
- ✅ **SQLite con FTS5** - Persistencia de sesiones y mensajes
- ✅ **Sistema de Personalidades** - 5 personalidades configurables (Alfred, TARS, Guide, JARVIS, KITT)
- ✅ **Niveles de Inferencia** - Strict/Balanced/Creative por sesión
- ✅ **Runtime Settings Store** - Configuración en tiempo de ejecución sin reinicio:
  - API keys (DeepSeek, Kimi, Mistral, OpenAI, Embedding)
  - Preferencias de modelo (provider, model, embeddingProvider)
  - Endpoints REST para GET/POST settings
  - Integración frontend-backend vía `settingsApi.syncSettings()`
- ✅ **Knowledge Inference & Reasoning System** - Sistema avanzado de procesamiento de conocimiento:
  - **KnowledgeGraphInferencer** - Multi-hop reasoning sobre grafos de conocimiento
  - **ContentAnalyzer** - Extracción de entidades, relaciones y temas
  - **KnowledgeGenerator** - Generación de conocimiento mediante razonamiento abductivo/analógico
  - **ReasoningEngine** - Motor de razonamiento con múltiples tipos (deductivo, inductivo, causal)
  - **DocumentRelationshipSystem** - Análisis de relaciones entre documentos
  - **KnowledgeIntegrationService** - Integración unificada de todos los componentes
  - Pipeline completo: Query → Retrieval → Inference → Synthesis → Response
  - Documentación completa en `docs/knowledge-system.md`

### Frontend
- ✅ **Interfaz web completa** con Vue.js 3 + PrimeVue 4
- ✅ **Página de Evaluación** (EvalView) - Testing del modelo
- ✅ **Citas inline** con tooltips y panel de sources plegable
- ✅ **Settings modal** con configuración de API y embeddings
- ✅ **Streaming de respuestas** con indicador de "thinking"
- ✅ **Auto-scroll** en conversaciones
- ✅ **Selector de Personalidades** - UI para cambiar personalidad por sesión
- ✅ **Settings Sync** - Sincronización automática con backend al guardar

### Tooling & Quality
- ✅ **Biome** - Linter y formatter para backend (TypeScript)
- ✅ **ESLint** - Linter para frontend (Vue 3 + TypeScript)
- ✅ **Husky** - Git hooks para pre-commit
- ✅ **Pre-commit checks** - Lint + Build verification
- ✅ **PM2** - Configuración para producción

### Arreglos Importantes
- ✅ **Timeout SSE** - idleTimeout: 120s para respuestas largas
- ✅ **Controller SSE seguro** - prevención de "Controller already closed"
- ✅ **Chunking de calidad** - de básico a LlamaIndex semántico
- ✅ **URLs de API** - corrección de rutas relativas vs absolutas
- ✅ **Botones de acción** - copy, regenerate, stop en mensajes
- ✅ **Parser Context Binding** - Arreglo de `this` context en todos los parsers para compatibilidad con Bun tests
- ✅ **Test Infrastructure** - Sistema completo de tests de validación con ingestión directa

### Logging Estratégico
- ✅ **Logger utility** - Niveles DEBUG/INFO/WARN/ERROR
- ✅ **Filosofía**: Ni escuetos ni saturados
- ✅ **Trazabilidad** - Errores, decisiones clave, métricas
- ✅ **Protección de datos** - Sanitización de API keys
- ✅ **Performance tracing** - trace/traceAsync para monitoreo

---

## Estructura Actual del Proyecto

```
/opt/develop/main/robotin-control/
├── src/
│   ├── main.ts                     # Entry point
│   ├── api/                        # API modular (Hono)
│   │   ├── server.ts
│   │   └── routes/
│   ├── core/
│   │   ├── chunking/               # LlamaIndex + Unstructured + Late Chunking
│   │   ├── embeddings/             # Embeddings service
│   │   ├── knowledge/              # ⭐ NEW: Knowledge Inference & Reasoning
│   │   │   ├── knowledge-inferencer.ts
│   │   │   ├── content-analyzer.ts
│   │   │   ├── knowledge-generator.ts
│   │   │   ├── reasoning-engine.ts
│   │   │   ├── document-relationships.ts
│   │   │   ├── knowledge-integration.ts
│   │   │   └── index.ts
│   │   ├── llm/                    # LLM providers + personalidades
│   │   ├── repositories/           # SQLite repositories
│   │   ├── retrieval/              # Retrieval services + Context Window
│   │   ├── settings/               # Runtime settings store
│   │   └── storage/                # Metadata + Vector stores
│   └── utils/
├── web/                            # Vue 3 + PrimeVue 4
│   ├── src/
│   │   ├── views/                  # Páginas
│   │   ├── components/             # Componentes reutilizables
│   │   ├── stores/                 # Pinia stores
│   │   └── services/               # API clients
│   └── eslint.config.js
├── tests/                          # ⭐ NEW: Testing Suite Completo
│   ├── unit/                       # Tests unitarios (sin dependencias externas)
│   ├── integration/                # Tests de integración (con mocks)
│   ├── validation/                 # ⭐ NEW: Tests de validación (con LLM real)
│   │   ├── simple-indexing.test.ts
│   │   ├── database-config.test.ts
│   │   ├── indexing-diagnostic.test.ts
│   │   ├── knowledge-inference-quality.test.ts
│   │   ├── chunk-quality.test.ts
│   │   ├── llm-connection.test.ts
│   │   └── llm-quality.test.ts
│   └── utils/                      # ⭐ NEW: Test helpers
│       ├── test-helpers.ts
│       ├── ingestion-helper.ts
│       └── test-config.ts
├── .husky/                         # Git hooks
│   └── pre-commit
├── docs/                           # Documentación
│   ├── knowledge-system.md         # ⭐ NEW: Arquitectura del sistema de conocimiento
│   └── rag-2026-vision.md          # Visión estratégica 2026
├── memory-bank/                    # Contexto y decisiones
├── biome.json
├── ecosystem.config.cjs
└── package.json
```

---

## Tecnologías Actualizadas

| Capa | Tecnología | Estado |
|------|------------|--------|
| Runtime | Bun 1.3.8 | ✅ Estable |
| Frontend | Vue 3.4 + PrimeVue 4.5 | ✅ Actualizado |
| Chunking | LlamaIndex 0.12.1 + Late Chunking | ✅ Completo |
| Parsing | Unstructured 0.30.3 | ✅ Estable |
| Embeddings | all-MiniLM-L6-v2 (local) | ✅ Default |
| Embeddings | OpenAI/Mistral | ✅ Opcional |
| LLM | DeepSeek API | ✅ Activo |
| Knowledge | Inference & Reasoning System | ✅ Implementado |
| Storage | SQLite + FTS5 | ✅ Persistente |
| Sessions | SQLite Repository | ✅ Persistente |
| Linting | Biome (backend) | ✅ Configurado |
| Linting | ESLint (frontend) | ✅ Configurado |
| Hooks | Husky | ✅ Configurado |
| Process | PM2 | ✅ Configurado |

---

## Scripts Disponibles

```bash
# Desarrollo
bun run dev              # Backend dev
bun run dev:watch        # Backend watch mode
bun run dev:web          # Frontend dev
bun run start:pm2        # Producción con PM2

# Calidad de código
bun run lint             # Lint backend + frontend
bun run lint:fix         # Auto-fix ambos
bun run format           # Formatear backend
bun run typecheck        # Typecheck backend

# Tests
bun test                 # Tests unitarios + integración
bun run test:quick       # Tests unitarios solamente
bun run test:integration # Tests de integración
bun run test:validation  # ⭐ NEW: Tests de validación (requiere INCLUDE_VALIDATION=true)
bun run test:regression  # Tests de regresión
bun run test:ci          # Tests para CI/CD con cobertura

# Git hooks
bun run prepare          # Instala Husky (automático)
```

---

## Historial de Sprints

### Sprint 13 - Testing Strategy & Validation Suite ✅
**Fecha**: 2026-03-04

**Implementado:**
- ✅ Test Environment Configuration (`.env.test`)
- ✅ Validation Test Suite con LLM real
- ✅ Test Helpers para ingestión directa (`ingestion-helper.ts`)
- ✅ Path aliases en `bunfig.toml` para tests
- ✅ Parser fixes para compatibilidad con Bun tests
- ✅ Simple Indexing Test - 4/4 tests pasando
- ✅ Database Config Test - 7/9 tests pasando (2 requieren servidor)

**Estadísticas:**
- ~500 líneas de código nuevo
- 4 tests de validación pasando
- Tests unitarios: 46 pasando
- Tests integración: 26 skipped (requieren mocks/configuración)

### Sprint 10 - Knowledge Inference & Reasoning System ✅
**Fecha**: 2026-02-28

**Implementado:**
- ✅ KnowledgeGraphInferencer - Multi-hop reasoning
- ✅ ContentAnalyzer - Entity/relationship extraction
- ✅ KnowledgeGenerator - Abductive/analogical reasoning
- ✅ ReasoningEngine - Deductive/inductive/causal reasoning
- ✅ DocumentRelationshipSystem - Cross-document analysis
- ✅ KnowledgeIntegrationService - Pipeline unificado
- ✅ 17 tests de integración
- ✅ Documentación completa

**Estadísticas:**
- ~4,000 líneas de código nuevo
- 53 tests totales pasando
- TypeScript strict mode: ✅
- Linting: ✅

### Sprint 9 - Runtime Settings System ✅
**Fecha**: 2026-02-27

**Implementado:**
- ✅ Settings Store en memoria
- ✅ API endpoints para settings
- ✅ Integración frontend-backend
- ✅ Masking de API keys

### Sprint 8 - Code Quality & Tooling ✅
- ✅ Biome para backend
- ✅ ESLint para Vue 3
- ✅ Husky pre-commit hooks
- ✅ PM2 configuración

---

## Roadmap y Fases Futuras

### ✅ FASE 1: Late Chunking + Context Window (Completado)
- ✅ `LateChunker` service con 3 estrategias de pooling
- ✅ `ContextWindowRetrieval` con deduplicación
- ✅ Integración con `RetrievalService`
- ✅ Tests unitarios (36 tests, 100% coverage)

### ✅ FASE 2: Semantic Chunking + Re-ranking (Completado)
- ✅ `SemanticChunker` - chunking basado en similitud semántica
- ✅ `CrossEncoderReranker` - re-ranking con cross-encoder
- ✅ `MMRRetrieval` - diversidad con Maximal Marginal Relevance

### ✅ FASE 3: Knowledge Inference & Reasoning (Completado)
- ✅ Sistema completo de razonamiento sobre conocimiento
- ✅ Multi-hop inference
- ✅ Knowledge generation
- ✅ Document relationship analysis

### 📋 FASE 4: Integration & UI (Próximo Sprint)
**Objetivo**: Integrar Knowledge System con el flujo existente

**Tareas planificadas:**
- [ ] Integrar `KnowledgeIntegrationService` con `RetrievalService`
- [ ] Enriquecer `PromptBuilder` con contexto inferido
- [ ] UI: Visualización de reasoning paths
- [ ] UI: Mostrar inferencias en panel de sources
- [ ] Feedback loop: Capturar feedback de usuario sobre inferencias
- [ ] Persistencia del knowledge graph
- [ ] Optimización de performance (caching, lazy loading)

**Impacto esperado:**
- Respuestas con explicaciones del razonamiento
- Detección de conexiones implícitas entre documentos
- Mejor contexto para el LLM

### 📋 FASE 5: Graph RAG Visual (Pendiente)
**Objetivo**: Visualización e interacción con el knowledge graph

**Tareas planificadas:**
- [ ] Mejorar visualización del knowledge graph existente
- [ ] Integrar nodos de chunks en el grafo
- [ ] Navegación interactiva del grafo
- [ ] Búsqueda visual en el grafo
- [ ] Highlight de reasoning paths

### 📋 FASE 6: Evaluation Framework (Pendiente) 🔥 CRÍTICO 2026
**Objetivo**: Sistema de evaluación continua de calidad

**Tareas planificadas:**
- [ ] Integración RAGAS/DeepEval
- [ ] Dataset gold para evaluación
- [ ] Dashboard de métricas (retrieval quality, answer relevance)
- [ ] CI/CD evaluation pipeline
- [ ] Alertas de regresión

**Justificación:**
RAG evaluation es diferenciador competitivo en 2026. Sin métricas, no se puede mejorar sistemáticamente.

### 📋 FASE 7: Agentic RAG (Pendiente) 🔥 CRÍTICO 2026
**Objetivo**: Sistema multi-agente para RAG autónomo

**Tareas planificadas:**
- [ ] Router Agent: Decidir si retrieval es necesario
- [ ] Evaluator Agent: Evaluar calidad de retrieval
- [ ] Planner Agent: Planificar queries múltiples
- [ ] ReAct pattern: Reasoning + Acting iterativo
- [ ] Tool use: APIs, SQL, web search

**Justificación:**
Agentic RAG es estándar en 2026. Permite sistemas autónomos que se auto-correguen.

### 📋 FASE 8: Multimodal RAG (Pendiente) 🔥 CRÍTICO 2026
**Objetivo**: Soporte para contenido visual (tablas, gráficos, imágenes)

**Tareas planificadas:**
- [ ] Integración VLM (Qwen3-VL / SigLIP-2)
- [ ] PDF → Imagen → Embeddings visuales
- [ ] Cross-modal retrieval
- [ ] Late interaction (ColPali-style)

**Justificación:**
40-50% de información empresarial es visual. Sin multimodal, el RAG es incompleto.

**Nota estratégica:** Esta fase fue pospuesta para priorizar excelencia textual primero.

---

## Cómo Se Determinan las Nuevas Fases

### Proceso de Planificación

1. **Análisis de Tendencias**
   - Revisar papers de RAG (2024-2026)
   - Analizar productos competitivos
   - Identificar gaps vs. estado del arte

2. **Evaluación de Impacto/Esfuerzo**
   ```
   P1 (Alto impacto/Bajo esfuerzo): Implementar primero
   P2 (Alto impacto/Alto esfuerzo): Planificar para siguientes sprints
   P3 (Medio impacto): Backlog
   P4 (Bajo impacto): Descartar o posponer
   ```

3. **Dependencias Técnicas**
   - Algunas fases requieren completar anteriores
   - Ej: Knowledge Inference requiere chunking de calidad

4. **Feedback de Usuarios**
   - Pain points actuales
   - Features más solicitadas

5. **Recursos Disponibles**
   - Tiempo de desarrollo
   - Complejidad técnica
   - Costo de infraestructura

### Criterios para Priorizar

| Criterio | Peso | Descripción |
|----------|------|-------------|
| Impacto en UX | 30% | Mejora tangible para usuarios |
| Diferenciación | 25% | Nos distingue de competidores |
| Deuda técnica | 20% | Resuelve problemas estructurales |
| Esfuerzo | 15% | Tiempo de implementación |
| Riesgo | 10% | Probabilidad de fallo |

---

## Estado de Implementación Detallado

### Knowledge System (Nuevo)

**Completado:**
- ✅ Arquitectura de 6 componentes
- ✅ Pipeline unificado
- ✅ Tests de integración
- ✅ Documentación

**Pendiente (Fase 4):**
- [ ] Integración con RetrievalService
- [ ] Integración con PromptBuilder
- [ ] UI para visualización
- [ ] Persistencia del grafo
- [ ] Optimización de performance

### Chunking & Retrieval

**Completado:**
- ✅ Late Chunking
- ✅ Context Window Retrieval
- ✅ Semantic Chunking
- ✅ Cross-encoder Re-ranking
- ✅ MMR Retrieval
- ✅ Contextual Retrieval (Anthropic)
- ✅ HyDE Query Expansion

**Pendiente:**
- [ ] Fine-tuned embeddings
- [ ] Query routing

### Evaluation

**Pendiente:**
- [ ] RAGAS/DeepEval integration
- [ ] Dataset gold
- [ ] Dashboard de métricas
- [ ] CI/CD pipeline

---

## Métricas del Proyecto

### Código
- **Backend**: ~15,000 líneas TypeScript
- **Frontend**: ~8,000 líneas Vue/TS
- **Tests**: 
  - Unitarios: 46 pasando
  - Integración: 26 skipped (requieren configuración)
  - Validación: 4+ pasando (con LLM real)
- **Cobertura**: Variable por módulo

### Documentación
- **Memory Bank**: 7 archivos
- **Docs técnicos**: 4 archivos
- **Decisiones**: 4 registros principales

### Commits
- **Sprint 10**: 1 commit (knowledge system)
- **Histórico**: Ver `git log`

---

## Backlog General

1. **Tests unitarios** - Agregar cobertura mínima restante
2. **Docker** - Containerización completa
3. **CI/CD** - GitHub Actions para lint/test/build
4. **Settings UI mejorada** - Mostrar estado de conexión con providers
5. **Knowledge Graph UI** - Visualización mejorada
6. **Evaluation Dashboard** - Métricas de calidad

---

## Notas Técnicas

### Biome vs ESLint
- **Backend**: Biome (más rápido, todo en uno)
- **Frontend**: ESLint (mejor soporte para Vue 3)

### Pre-commit Hook
El hook verifica:
1. Backend lint (Biome)
2. Frontend lint (ESLint)
3. Build verification (Bun)

### PM2
```bash
pm2 start ecosystem.config.cjs           # Producción
pm2 start ecosystem.config.cjs --env dev # Desarrollo
pm2 logs robotin-control                 # Ver logs
pm2 reload ecosystem.config.cjs          # Reload sin downtime
```

---

## Enlaces Rápidos

- **Documentación Sistema de Conocimiento**: [`docs/knowledge-system.md`](../docs/knowledge-system.md)
- **Visión RAG 2026**: [`docs/rag-2026-vision.md`](../docs/rag-2026-vision.md)
- **Registro de Decisiones**: [`memory-bank/decision-log.md`](./decision-log.md)
- **Análisis de Chunking**: [`memory-bank/chunking-analysis.md`](./chunking-analysis.md)

---

*Última actualización: 2026-03-05*  
*Estado: Testing Suite completo implementado. Parser fixes aplicados. Sistema listo para desarrollo continuo.*
