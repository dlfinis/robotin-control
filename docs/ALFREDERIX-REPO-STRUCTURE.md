# Alfrederix: Estructura de Repositorios y Plan de Migración

## Visión General

Alfrederix evolucionará de un monorepo a una arquitectura de **múltiples repositorios independientes** que pueden desarrollarse, versionarse y desplegarse por separado.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    ECOSISTEMA ALFREDERIX                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│                         ┌─────────────────────┐                            │
│                         │ alfrederix-constructor│ ← Repo meta (orquestador) │
│                         │    (GitHub Org)       │                           │
│                         └──────────┬────────────┘                           │
│                                    │                                        │
│     ┌──────────────────────────────┼──────────────────────────────┐         │
│     │                              │                              │         │
│     ▼                              ▼                              ▼         │
│ ┌──────────────┐         ┌─────────────────┐         ┌──────────────┐      │
│ │alfrederix-core│        │ alfrederix-ui   │         │alfrederix-cli│      │
│ │   (Backend)   │        │  (Frontend)     │         │   (CLI)      │      │
│ │               │◀──────▶│                 │         │              │      │
│ │  • API REST   │  HTTP  │  • Vue.js SPA   │         │  • Bun/Node  │      │
│ │  • GraphQL    │        │  • TypeScript   │         │  • Standalone│      │
│ │  • gRPC       │        │  • Pinia        │         │  • Core lib  │      │
│ │  • MCP        │        │  • Vue Router   │         │              │      │
│ └──────────────┘         └─────────────────┘         └──────────────┘      │
│        │                                                        │          │
│        │         ┌─────────────────────────┐                    │          │
│        │         │    alfrederix-sdk-*     │                    │          │
│        │         │  (SDKs para lenguajes)  │                    │          │
│        │         └─────────────────────────┘                    │          │
│        │                                                        │          │
│        ▼                                                        ▼          │
│ ┌─────────────────────────────────────────────────────────────────────────┐│
│ │                        INFRAESTRUCTURA                                   ││
│ │  ├─ Docker Hub: alfrederix/core, alfrederix/ui                         ││
│ │  ├─ npm: @alfrederix/cli, @alfrederix/sdk-js                           ││
│ │  ├─ PyPI: alfrederix-sdk-python                                        ││
│ │  └─ GitHub Releases: Binarios CLI                                       ││
│ └─────────────────────────────────────────────────────────────────────────┘│
│                                                                            │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## Repositorios Detallados

### 1. `alfrederix-core` - Motor de Inferencia

**Descripción**: Backend principal con API REST, procesamiento de conocimiento, embeddings y RAG.

**Stack**: Bun + TypeScript + Hono/Fastify

**Estructura**:
```
alfrederix-core/
├── 📁 .github/
│   └── workflows/
│       ├── ci.yml
│       ├── docker-publish.yml
│       └── release.yml
├── 📁 src/
│   ├── 📁 core/
│   │   ├── 📁 ingestion/           # Adquisición de contenido
│   │   │   ├── sources/
│   │   │   │   ├── youtube.source.ts      # yt-dlp integration
│   │   │   │   ├── url-audio.source.ts    # HTTP download
│   │   │   │   └── local-file.source.ts   # File system
│   │   │   ├── processors/
│   │   │   │   ├── audio-processor.ts
│   │   │   │   ├── video-processor.ts
│   │   │   │   └── document-processor.ts
│   │   │   └── index.ts
│   │   ├── 📁 processing/          # Procesamiento por API
│   │   │   ├── apis/
│   │   │   │   ├── groq-transcription.ts
│   │   │   │   ├── deepgram-transcription.ts
│   │   │   │   ├── assemblyai-transcription.ts
│   │   │   │   └── openai-transcription.ts
│   │   │   ├── diarization/
│   │   │   │   ├── pyannote-diarization.ts
│   │   │   │   └── deepgram-diarization.ts
│   │   │   └── chunking/
│   │   │       ├── parent-child-chunker.ts
│   │   │       └── semantic-chunker.ts
│   │   ├── 📁 storage/             # Almacenamiento
│   │   │   ├── vector-store.ts     # LanceDB/Pinecone
│   │   │   ├── knowledge-graph.ts  # Neo4j
│   │   │   └── metadata-store.ts   # SQLite
│   │   ├── 📁 retrieval/           # Recuperación
│   │   │   ├── hybrid-retrieval.ts
│   │   │   ├── graph-retrieval.ts
│   │   │   └── reranker.ts
│   │   ├── 📁 generation/          # Generación
│   │   │   ├── query-engine.ts
│   │   │   ├── prompt-builder.ts
│   │   │   └── response-processor.ts
│   │   └── 📁 knowledge/           # Knowledge management
│   │       ├── knowledge-builder.ts
│   │       └── inference-engine.ts
│   ├── 📁 api/                     # Interfaces de API
│   │   ├── 📁 rest/                # REST API (Hono)
│   │   │   ├── routes/
│   │   │   │   ├── projects.ts
│   │   │   │   ├── documents.ts
│   │   │   │   ├── query.ts
│   │   │   │   ├── knowledge.ts
│   │   │   │   └── ingestion.ts
│   │   │   ├── middleware/
│   │   │   │   ├── auth.ts
│   │   │   │   ├── rate-limit.ts
│   │   │   │   └── error-handler.ts
│   │   │   └── server.ts
│   │   ├── 📁 graphql/             # GraphQL (futuro)
│   │   │   └── schema.ts
│   │   └── 📁 mcp/                 # Model Context Protocol
│   │       └── mcp-server.ts
│   ├── 📁 types/                   # Tipos compartidos
│   │   ├── index.ts
│   │   ├── ingestion.ts
│   │   ├── query.ts
│   │   └── knowledge.ts
│   ├── 📁 config/                  # Configuración
│   │   ├── index.ts
│   │   └── modes.ts
│   ├── index.ts                    # Export público
│   ├── server.ts                   # Entry point servidor
│   └── cli.ts                      # Entry point CLI integrado
├── 📁 tests/
│   ├── unit/
│   ├── integration/
│   └── fixtures/
├── 📁 docker/
│   ├── Dockerfile
│   ├── docker-compose.yml
│   └── entrypoint.sh
├── 📁 docs/
│   ├── API.md
│   ├── DEPLOYMENT.md
│   ├── CONFIGURATION.md
│   └── ARCHITECTURE.md
├── package.json
├── tsconfig.json
├── README.md
└── LICENSE
```

**APIs Expuestas**:
```typescript
// REST API Endpoints
POST   /api/v1/projects              # Crear proyecto
GET    /api/v1/projects/:id          # Obtener proyecto
DELETE /api/v1/projects/:id          # Eliminar proyecto

POST   /api/v1/ingest/youtube        # Ingestar YouTube
POST   /api/v1/ingest/url            # Ingestar URL de audio
POST   /api/v1/ingest/file           # Upload archivo

POST   /api/v1/query                 # Query síncrono
POST   /api/v1/query/stream          # Query streaming (SSE)

GET    /api/v1/knowledge/graph/:id   # Obtener KG
POST   /api/v1/knowledge/query       # Query sobre KG

GET    /api/v1/health                # Health check
GET    /api/v1/metrics               # Prometheus metrics
```

---

### 2. `alfrederix-ui` - Interfaz Web

**Descripción**: Aplicación Vue.js independiente que consume la API de Alfrederix.

**Stack**: Vue 3 + TypeScript + Vite + Pinia

**Estructura**:
```
alfrederix-ui/
├── 📁 .github/
│   └── workflows/
│       ├── ci.yml
│       └── deploy.yml              # Deploy a Vercel/Netlify
├── 📁 src/
│   ├── 📁 components/              # Componentes Vue
│   │   ├── 📁 common/              # Componentes base
│   │   │   ├── Button.vue
│   │   │   ├── Input.vue
│   │   │   └── Modal.vue
│   │   ├── 📁 layout/              # Layout components
│   │   │   ├── Sidebar.vue
│   │   │   ├── Header.vue
│   │   │   └── MainLayout.vue
│   │   ├── 📁 ingestion/           # Componentes de ingestión
│   │   │   ├── YouTubeInput.vue
│   │   │   ├── FileUpload.vue
│   │   │   └── IngestionProgress.vue
│   │   ├── 📁 query/               # Componentes de consulta
│   │   │   ├── ChatInterface.vue
│   │   │   ├── QueryInput.vue
│   │   │   ├── SourcesPanel.vue
│   │   │   └── StreamingResponse.vue
│   │   ├── 📁 knowledge/           # Visualización KG
│   │   │   ├── GraphView.vue
│   │   │   └── EntityCard.vue
│   │   └── 📁 projects/            # Gestión de proyectos
│   │       ├── ProjectList.vue
│   │       └── ProjectSettings.vue
│   ├── 📁 views/                   # Vistas/Páginas
│   │   ├── HomeView.vue
│   │   ├── ProjectView.vue
│   │   ├── QueryView.vue
│   │   ├── KnowledgeView.vue
│   │   └── SettingsView.vue
│   ├── 📁 stores/                  # Pinia stores
│   │   ├── auth.store.ts
│   │   ├── projects.store.ts
│   │   ├── query.store.ts
│   │   └── settings.store.ts
│   ├── 📁 services/                # Servicios API
│   │   ├── api.client.ts           # Cliente HTTP base
│   │   ├── projects.service.ts
│   │   ├── query.service.ts
│   │   └── ingestion.service.ts
│   ├── 📁 composables/             # Vue composables
│   │   ├── useStreaming.ts
│   │   ├── useKnowledgeGraph.ts
│   │   └── useIngestion.ts
│   ├── 📁 types/                   # Tipos TypeScript
│   │   └── index.ts
│   ├── 📁 router/                  # Vue Router
│   │   └── index.ts
│   ├── App.vue
│   └── main.ts
├── 📁 public/
│   └── favicon.ico
├── 📁 e2e/                         # Tests E2E (Playwright)
├── index.html
├── vite.config.ts
├── package.json
├── tsconfig.json
├── tailwind.config.js
├── README.md
└── LICENSE
```

**Configuración de API**:
```typescript
// src/config/api.config.ts
export const API_CONFIG = {
  // URL base de la API Alfrederix
  // Se puede configurar vía env var o localStorage
  baseURL: import.meta.env.VITE_ALFREDERIX_API_URL || 
           localStorage.getItem('alfrederix_api_url') ||
           'http://localhost:3000',
  
  // WebSocket para streaming
  wsURL: import.meta.env.VITE_ALFREDERIX_WS_URL ||
         localStorage.getItem('alfrederix_ws_url'),
  
  // Headers por defecto
  headers: {
    'Content-Type': 'application/json',
  },
  
  // Timeout
  timeout: 30000,
};
```

---

### 3. `alfrederix-cli` - Herramienta de Línea de Comandos

**Descripción**: CLI standalone que puede operar en modo local (con core embebido) o conectado a API remota.

**Stack**: Bun + TypeScript + Commander.js

**Estructura**:
```
alfrederix-cli/
├── 📁 .github/
│   └── workflows/
│       ├── ci.yml
│       └── release.yml             # Release a npm y GitHub
├── 📁 src/
│   ├── 📁 commands/                # Comandos CLI
│   │   ├── init.ts                 # alfrederix init
│   │   ├── config.ts               # alfrederix config
│   │   ├── projects.ts             # alfrederix projects
│   │   ├── ingest.ts               # alfrederix ingest
│   │   ├── query.ts                # alfrederix query
│   │   ├── chat.ts                 # alfrederix chat (interactive)
│   │   ├── knowledge.ts            # alfrederix knowledge
│   │   └── status.ts               # alfrederix status
│   ├── 📁 core/                    # Core embebido (opcional)
│   │   └── local-core.ts           # Para modo offline
│   ├── 📁 client/                  # Cliente API
│   │   └── api-client.ts
│   ├── 📁 utils/                   # Utilidades
│   │   ├── logger.ts
│   │   ├── spinner.ts
│   │   └── config-file.ts
│   ├── 📁 types/
│   │   └── index.ts
│   └── index.ts                    # Entry point
├── 📁 scripts/
│   └── install.sh                  # Script de instalación
├── package.json
├── tsconfig.json
├── README.md
└── LICENSE
```

**Comandos**:
```bash
# Configuración
alfrederix config set api.url https://api.alfrederix.io
alfrederix config set api.key sk-xxx

# Proyectos
alfrederix projects create "Mi Proyecto"
alfrederix projects list
alfrederix projects use "Mi Proyecto"

# Ingestión
alfrederix ingest youtube "https://youtube.com/watch?v=xxx"
alfrederix ingest url "https://example.com/audio.mp3"
alfrederix ingest file ./documento.pdf

# Consultas
alfrederix query "¿Qué es la arquitectura RAG?"
alfrederix chat                          # Modo interactivo

# Knowledge Graph
alfrederix knowledge graph --visualize
alfrederix knowledge entities --export

# Estado
alfrederix status
alfrederix status --api                  # Estado de API remota
```

**Modos de Operación**:
```typescript
// src/modes.ts
export type CLIMode = 'local' | 'remote' | 'hybrid';

export interface CLIModeConfig {
  mode: CLIMode;
  
  // Modo local: core embebido
  local?: {
    dataDir: string;
    enableGPU: boolean;
  };
  
  // Modo remote: conecta a API
  remote?: {
    apiURL: string;
    apiKey?: string;
  };
  
  // Modo hybrid: local para cache, remote para procesamiento
  hybrid?: {
    localCacheDir: string;
    apiURL: string;
  };
}
```

---

### 4. `alfrederix-constructor` - Meta Repositorio

**Descripción**: Repo orquestador que no contiene código, solo la estructura para construir todo el ecosistema.

**Estructura**:
```
alfrederix-constructor/
├── 📁 .github/
│   └── workflows/
│       └── sync-submodules.yml
├── 📁 scripts/
│   ├── setup.sh                    # Setup inicial del desarrollador
│   ├── build-all.sh                # Build de todos los componentes
│   ├── test-all.sh                 # Test suite completa
│   ├── release.sh                  # Crear release multi-repo
│   └── deploy/
│       ├── docker-compose.prod.yml
│       ├── kubernetes/
│       └── terraform/
├── 📁 docs/
│   ├── SELF_HOSTING.md
│   ├── CLOUD_DEPLOYMENT.md
│   ├── CONTRIBUTING.md
│   └── ARCHITECTURE.md
├── 📁 config/
│   ├── development.env.example
│   ├── production.env.example
│   └── docker/
│       ├── core.override.yml
│       └── ui.override.yml
├── .gitmodules                     # Referencias a sub-repos
├── docker-compose.yml              # Compose de desarrollo
├── Makefile                        # Comandos comunes
├── README.md
└── LICENSE
```

**Git Submodules**:
```gitmodules
# .gitmodules
[submodule "core"]
    path = core
    url = https://github.com/alfrederix/core.git
    branch = main

[submodule "ui"]
    path = ui
    url = https://github.com/alfrederix/ui.git
    branch = main

[submodule "cli"]
    path = cli
    url = https://github.com/alfrederix/cli.git
    branch = main
```

**Comandos del Makefile**:
```makefile
# Makefile
.PHONY: setup build test release deploy

setup:
	git submodule update --init --recursive
	./scripts/setup.sh

build-all:
	cd core && bun install && bun run build
	cd ui && npm install && npm run build
	cd cli && bun install && bun run build

test-all:
	cd core && bun test
	cd ui && npm test
	cd cli && bun test

release:
	./scripts/release.sh $(VERSION)

deploy-local:
	docker-compose up -d

deploy-prod:
	./scripts/deploy/deploy-production.sh
```

---

## Plan de Migración desde Monorepo

### Fase 1: Preparación (1 semana)

1. **Crear organización GitHub**: `github.com/alfrederix`
2. **Crear repositorios vacíos**:
   - `alfrederix/core`
   - `alfrederix/ui`  
   - `alfrederix/cli`
   - `alfrederix/constructor`
3. **Setup CI/CD** básico en cada repo

### Fase 2: Extracción de Código (2 semanas)

**Semana 1: Core**
```bash
# En monorepo original
# 1. Crear branch de migración
git checkout -b migrate/extract-core

# 2. Filtrar solo el código de core
git filter-branch --prune-empty --subdirectory-filter src/core

# 3. Push a nuevo repo
git remote add new-origin https://github.com/alfrederix/core.git
git push new-origin migrate/extract-core:main
```

**Semana 2: UI y CLI**
- Similar proceso para `web/` → `alfrederix/ui`
- Similar proceso para `src/cli/` → `alfrederix/cli`

### Fase 3: Integración (1 semana)

1. **Setup constructor repo** con submodules
2. **Configurar APIs** entre componentes
3. **Testing de integración**

### Fase 4: Transición (1 semana)

1. **Deprecar monorepo original**:
   - Actualizar README con nota de migración
   - Archivar repo (read-only)
   - Redirigir a nuevos repos

2. **Documentación**:
   - Guía de migración para contribuidores
   - Nuevo CONTRIBUTING.md
   - Actualizar documentación de deployment

---

## Versionado y Releases

### Estrategia de Versionado

```
┌─────────────────────────────────────────────────────────────────┐
│                    VERSIONADO SEMVER                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Core:     v1.2.3                                              │
│  UI:       v1.2.3  (sincronizado con core)                     │
│  CLI:      v1.2.3  (sincronizado con core)                     │
│                                                                 │
│  Releases coordinados para cambios breaking                     │
│  Releases independientes para features/fixes menores            │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Release Coordination

```yaml
# .github/workflows/release.yml (en cada repo)
name: Release
on:
  push:
    tags: ['v*']

jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Check version consistency
        run: |
          CORE_VERSION=$(curl -s https://api.github.com/repos/alfrederix/core/releases/latest | jq -r .tag_name)
          if [[ "${{ github.ref_name }}" != "$CORE_VERSION" ]]; then
            echo "::warning::Version mismatch with core ($CORE_VERSION)"
          fi
      
      - name: Build and publish
        run: |
          bun install
          bun run build
          bun run publish
```

---

## Despliegue por Componente

### Alfrederix Core

**Opciones de despliegue**:

```yaml
# docker-compose.yml (standalone)
version: '3.8'
services:
  alfrederix-core:
    image: alfrederix/core:latest
    ports:
      - "3000:3000"
    environment:
      - DATABASE_URL=sqlite:///data/alfrederix.db
      - VECTOR_STORE_PATH=/data/vectors
      - NEO4J_URI=bolt://neo4j:7687
      - GROQ_API_KEY=${GROQ_API_KEY}
    volumes:
      - alfrederix-data:/data
    depends_on:
      - neo4j
      
  neo4j:
    image: neo4j:5-community
    environment:
      - NEO4J_AUTH=neo4j/password
    volumes:
      - neo4j-data:/data

volumes:
  alfrederix-data:
  neo4j-data:
```

### Alfrederix UI

**Despliegue en Vercel**:
```json
// vercel.json
{
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "env": {
    "VITE_ALFREDERIX_API_URL": "https://api.alfrederix.io"
  },
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

### Alfrederix CLI

**Distribución**:
```bash
# npm/bun
bun install -g @alfrederix/cli

# Homebrew
brew install alfrederix/tap/alfrederix

# GitHub Releases
curl -sSL https://github.com/alfrederix/cli/releases/latest/download/install.sh | bash
```

---

## Resumen de Responsabilidades

| Repo | Responsabilidad | Stack | Deploy |
|------|-----------------|-------|--------|
| `alfrederix/core` | API, procesamiento, RAG, KG | Bun, TS, Neo4j, LanceDB | Docker, Cloud |
| `alfrederix/ui` | Interfaz web, visualización | Vue 3, TS, Vite | Vercel, Netlify, Static |
| `alfrederix/cli` | Herramienta CLI, automación | Bun, TS, Commander | npm, Homebrew, Binaries |
| `alfrederix/constructor` | Orquestación, docs, deploy | Make, Docker, K8s | - |

---

## Próximos Pasos

1. **Aprobar estructura de repos**
2. **Crear organización GitHub** `alfrederix`
3. **Crear repos vacíos** con templates
4. **Comenzar migración** de código (Fase 1)
5. **Setup CI/CD** pipelines
6. **Documentar** proceso de contribución
