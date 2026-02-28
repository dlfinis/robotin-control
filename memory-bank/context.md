# 🧠 Contexto del Proyecto: Robotin Control

## Estado Actual del Proyecto

**Fase**: Sprint 10 - Knowledge Inference & Reasoning System (Completado)  
**Fecha**: 2026-02-28

**Funcionalidades implementadas**:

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

### Tooling & Quality (Nuevo)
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
│   ├── main.ts                     # ⭐ Entry point único (antes enhanced-app.ts)
│   ├── api/                        # API modular (Hono)
│   │   ├── server.ts
│   │   └── routes/
│   ├── core/
│   │   ├── chunking/               # LlamaIndex + Unstructured
│   │   ├── embeddings/             # Embeddings service
│   │   ├── llm/                    # LLM providers + personalidades
│   │   ├── repositories/           # SQLite repositories
│   │   └── storage/                # Metadata + Vector stores
│   └── utils/
├── web/                            # Vue 3 + PrimeVue 4
│   ├── src/
│   │   ├── views/                  # Páginas
│   │   ├── components/             # Componentes reutilizables
│   │   ├── stores/                 # Pinia stores
│   │   └── services/               # API clients
│   └── eslint.config.js            # ⭐ ESLint config para Vue 3
├── .husky/                         # ⭐ Git hooks
│   └── pre-commit                  # Pre-commit con lint + build
├── biome.json                      # ⭐ Biome config
├── ecosystem.config.cjs            # ⭐ PM2 config
├── memory-bank/                    # Documentación
└── docs/
```

---

## Tecnologías Actualizadas

| Capa | Tecnología | Estado |
|------|------------|--------|
| Runtime | Bun 1.3.8 | ✅ Estable |
| Frontend | Vue 3.4 + PrimeVue 4.5 | ✅ Actualizado |
| Chunking | LlamaIndex 0.12.1 | ✅ Estable |
| Parsing | Unstructured 0.30.3 | ✅ Estable |
| Embeddings | all-MiniLM-L6-v2 (local) | ✅ Default |
| Embeddings | OpenAI/Mistral | ✅ Opcional |
| LLM | DeepSeek API | ✅ Activo |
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
cd web && bun run lint   # Lint frontend solo
cd web && bun run typecheck  # Typecheck frontend

# Git hooks
bun run prepare          # Instala Husky (automático)
```

---

## Cambios Recientes (Sprint 9)

### Runtime Settings System
- **Settings Store** (`src/core/settings/settings-store.ts`): Almacén en memoria para configuración runtime
- **API Endpoints**: 
  - `GET /api/settings` - Obtener settings (API keys enmascaradas)
  - `POST /api/settings/api-keys` - Actualizar API keys
  - `POST /api/settings/preferences` - Actualizar preferencias de modelo
- **LLM Service**: Actualizado para usar settings store en lugar de env vars
- **Embedding Service**: Actualizado para usar settings store
- **Frontend Integration**: `settingsApi.syncSettings()` en AppHeader.vue

### Flujo de Sincronización
```
Usuario guarda settings → localStorage + POST /api/settings/* → 
Backend actualiza runtimeSettings → LLM service reinitializeProviders()
```

---

## Historial de Sprints

### Sprint 8 - Code Quality & Tooling
- **Eliminación de archivos legacy**: `simple-app.ts`, `full-app.ts`, `index.ts` en `src/app/`
- **Nuevo entry point**: `src/main.ts` (consolidado desde `enhanced-app.ts`)
- **Biome**: Reemplaza ESLint/Prettier para backend
- **ESLint para Vue 3**: Configuración completa con vue-eslint-parser
- **Husky**: Pre-commit hooks con verificación de lint y build
- **PM2**: Configuración lista para producción
- **Configuraciones**: `biome.json`, `ecosystem.config.cjs`, `web/eslint.config.js`, `.husky/pre-commit`

---

## Notas Técnicas

### Biome vs ESLint
- **Backend**: Biome (más rápido, todo en uno)
- **Frontend**: ESLint (mejor soporte para Vue 3)

### Pre-commit Hook
El hook actual verifica:
1. Backend lint (Biome)
2. Frontend lint (ESLint)
3. Build verification (Bun)

Nota: Typecheck está desactivado temporalmente por errores existentes.

### PM2
```bash
pm2 start ecosystem.config.cjs           # Producción
pm2 start ecosystem.config.cjs --env dev # Desarrollo
pm2 logs robotin-control                 # Ver logs
pm2 reload ecosystem.config.cjs          # Reload sin downtime
```

---

## Estado de Implementación

### ✅ FASE 1: Late Chunking + Context Window (Completado)

**Completado:**
- ✅ `LateChunker` service con 3 estrategias de pooling
- ✅ `ContextWindowRetrieval` con deduplicación
- ✅ Integración con `RetrievalService`
- ✅ Frontend: badges "context" en sources panel
- ✅ Tests unitarios (36 tests, 100% coverage)
- ✅ Benchmark suite

### ✅ FASE 2: Semantic Chunking + Re-ranking (Completado)

**Completado:**
- ✅ `SemanticChunker` - chunking basado en similitud semántica
- ✅ `CrossEncoderReranker` - re-ranking con cross-encoder
- ✅ `MMRRetrieval` - diversidad con Maximal Marginal Relevance
- ✅ Configuración flexible para todos los componentes
- ✅ Logging y manejo de errores

### ✅ TÉCNICAS 2025 IMPLEMENTADAS

**Contextual Retrieval** (`src/core/chunking/contextual-retrieval.ts`):
- Técnica de Anthropic (2024-2025) - agrega contexto a cada chunk
- Resuelve ambigüedades de referencias cruzadas
- Impacto esperado: +15-30% accuracy

**HyDE Query Expansion** (`src/core/query/hyde-expansion.ts`):
- Hypothetical Document Embeddings
- Genera respuesta hipotética para retrieval
- Impacto esperado: +10-25% recall

**Documentación**: `docs/chunking-2025-analysis.md`

### 📋 FASE 3: Graph RAG Integration (Pendiente)

**Planificado:**
- LightRAG integration (alternativa eficiente a GraphRAG)
- Auto-extracción de entidades/relaciones
- Multi-hop reasoning
- Hybrid: Vector + Graph traversal

### 📋 FASE 4: Agentic RAG (Pendiente) 🔥 CRÍTICO 2026

**Tendencias 2026:**
- Self-RAG: Decidir si retrieval es necesario
- Corrective RAG (CRAG): Evaluar y corregir retrieval
- ReAct: Reasoning + Acting iterativo
- Multi-Agent: Router, Evaluator, Planner agents

**Planificado:**
- Agentic query planning
- Tool use (APIs, SQL, web search)
- Self-correction loops
- Stateful memory

### 🔥 NUEVO: Multimodal RAG (Pendiente) 🔥 CRÍTICO 2026

**Estado industria 2026:**
- Text-only RAG es "limitante"
- 40-50% de info empresarial es visual (tablas, gráficos)
- ColPali: 81.3 NDCG@5 vs 65-67 texto

**Planificado:**
- Integración VLM (Qwen3-VL / SigLIP-2)
- PDF → Imagen → Embeddings visuales
- Cross-modal retrieval
- Late interaction (ColPali-style)

**Impacto**: Sin multimodal, RoboRAG es "un RAG de 2024 en 2026"

### 🔥 NUEVO: Evaluation Framework (Pendiente)

**Tendencias 2026:**
- RAG evaluation = diferenciador competitivo
- Continuous monitoring en producción
- LLM-as-a-Judge es estándar

**Planificado:**
- Integración RAGAS/DeepEval
- Dataset gold + CI/CD evaluation
- Dashboard de métricas
- Alertas de regresión

Ver roadmap completo: [`docs/chunking-roadmap.md`](../docs/chunking-roadmap.md)  
Ver visión 2026: [`docs/rag-2026-vision.md`](../docs/rag-2026-vision.md)

---

## Backlog General

1. **Tests unitarios** - Agregar cobertura mínima
2. **Docker** - Containerización completa
3. **CI/CD** - GitHub Actions para lint/test/build
4. **Settings UI mejorada** - Mostrar estado de conexión con providers

---

## Análisis Técnico: Sistema de Chunking

**Estado**: 🟡 Nivel 3/5 (Document-Specific Splitting)  
**Objetivo**: 🟢 Nivel 4/5 (Semantic Splitting)  
**Documento completo**: [`chunking-analysis.md`](./chunking-analysis.md)

### Hallazgos Clave

**Fortalezas:**
- ✅ LlamaIndex con múltiples estrategias (markdown, code, sentence)
- ✅ Búsqueda híbrida (embeddings + keywords)
- ✅ Knowledge graph por proyecto
- ✅ Deduplicación y ranking de chunks

**Gaps vs 2024-2025:**
- ❌ Sin semantic chunking (cortes por tamaño, no significado)
- ❌ Sin late chunking (técnica 2024 para embeddings precisos)
- ❌ Sin re-ranking con cross-encoder
- ❌ Chunks no son nodos del knowledge graph
- ❌ Sin context window (chunks adyacentes)

### Métricas de Benchmark

| Técnica | NVIDIA 2024 | Nuestro Estado | Impacto |
|---------|-------------|----------------|---------|
| Page-level chunking | 0.648 accuracy | ❌ No implementado | -9% |
| Semantic chunking | +9% recall | ❌ No implementado | Alto |
| Late chunking | Mejor precisión | ❌ No implementado | Medio |
| Cross-encoder rerank | +15-20% P@5 | ❌ No implementado | Alto |

### Recomendación

Invertir en **late chunking** y **context window** (P1) antes de semantic chunking (P2) por mejor relación impacto/esfuerzo.
