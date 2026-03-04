# 🛠️ Especificación Técnica: Stack Tecnológico

## Filosofía de Selección

> "Elegimos tecnologías que optimicen para: velocidad de desarrollo > performance > escalabilidad horizontal"

---

## Core Runtime

### Bun (JavaScript Runtime) - PRINCIPAL
```yaml
Versión: ^1.0.26
Razón de selección:
  - 3x más rápido que Node.js en I/O bound operations
  - TypeScript nativo (sin transpilación)
  - Bundler, test runner, package manager integrados
  - API compatible con Node.js
  - Hot reload built-in

Comandos:
  bun install          # Instalar dependencias
  bun run dev          # Desarrollo con hot reload
  bun run build        # Build para producción
  bun test             # Ejecutar tests
  bun run start        # Ejecutar en producción

Configuración:
  - tsconfig.json strict mode obligatorio
  - bunfig.toml para configuración de runtime
  - package.json con scripts de bun
```

---

## Lenguaje y Tipado

### TypeScript 5.3+
```yaml
Configuración estricta:
  compilerOptions:
    strict: true
    noImplicitAny: true
    strictNullChecks: true
    noImplicitReturns: true
    noFallthroughCasesInSwitch: true
    exactOptionalPropertyTypes: true
    noUncheckedIndexedAccess: true
    
Razón: 
  - Seguridad de tipos en runtime
  - Autocompletado y refactorización confiable
  - Documentación viva del código
```

---

## Capa de Persistencia

### LanceDB (Vector Store)
```yaml
Paquete: @lancedb/lancedb
Versión: ^0.23.0
Tipo: Embebido (sin servidor)

Ventajas:
  - 100x más rápido que ChromaDB en benchmarks
  - Zero-config, almacenamiento en archivo
  - Compresión integrada
  - Búsqueda híbrida (vector + filtros metadata)

Uso:
  - Almacenamiento de embeddings
  - Búsqueda semántica por similitud
  - Filtros por metadata (proyecto, tipo, fecha)

Esquema de tabla:
  ```typescript
  interface EmbeddingTable {
    id: string;
    vector: Float32Array[384]; // dimensiones del modelo
    projectId: string;
    documentId: string;
    chunkId: string;
    content: string;
    metadata: ChunkMetadata;
  }
  ```

Limitaciones conocidas:
  - Concurrencia limitada (single-writer)
  - Solución: batch operations, queue de escritura
```

### SQLite con better-sqlite3
```yaml
Versión: ^9.0.0
Tipo: Embebido, síncrono

Ventajas:
  - Síncrono = más simple, sin async/await hell
  - 2x más rápido que sqlite3 async
  - ACID, zero-config
  - WAL mode para mejor concurrencia

Uso:
  - Metadata de documentos
  - Estado de proyectos
  - Sesiones y conversaciones
  - Relaciones entre entidades

Esquemas principales:
  - projects
  - documents
  - chunks
  - sessions
  - queries
  - decisions
  - state_history

Optimizaciones:
  - Índices compuestos por project_id
  - Prepared statements cacheados
  - WAL mode habilitado
  - Foreign keys activadas
```

### Keyv (Cache)
```yaml
Versión: ^4.5.0
Adapter: @keyv/sqlite

Uso:
  - Cache de consultas frecuentes
  - Cache de embeddings (hash del contenido)
  - Sesiones temporales

TTL por tipo:
  - consultas: 5 minutos
  - embeddings: 24 horas
  - sesiones: 1 hora
```

---

## Procesamiento de Lenguaje

### Transformers.js (Embeddings)
```yaml
Versión: ^2.14.0
Modelo por defecto: Xenova/all-MiniLM-L6-v2

Ventajas:
  - Ejecuta localmente, sin llamadas a API
  - Dimensiones: 384 (balance calidad/velocidad)
  - ONNX Runtime optimizado

Fallback:
  - OpenAI text-embedding-3-small si local es muy lento
  
Batch processing:
  - Tamaño de batch: 32 chunks
  - Queue con p-queue para control de concurrencia
```

### LM Studio (LLM Local)
```yaml
URL por defecto: http://localhost:1234/v1/chat/completions

Ventajas:
  - Interfaz gráfica para gestionar modelos
  - Compatible con API de OpenAI
  - Descarga de modelos desde HuggingFace
  - Múltiples modelos cargados simultáneamente

Configuración:
  - temperature: 0 (determinismo)
  - max_tokens: 1024 (límite de tokens)
  - system prompt inmutable

Modelos recomendados:
  - Llama 2 7B (balance calidad/velocidad)
  - Mistral 7B (alternativa)
  - CodeLlama 7B (para código)

Fallback:
  - OpenAI GPT-3.5-turbo si LM Studio no disponible
  - Mismo system prompt, misma temperature 0
```

---

## Parsing de Documentos

### txt-parser
```yaml
Implementación: Nativa (sin dependencias)

Estrategia:
  - Detección de secciones por headers (# ## ###)
  - Preservación de estructura jerárquica
  - Extracción de metadatos frontmatter (YAML)
```

### OpenAPI Parser
```yaml
Dependencia: @apidevtools/swagger-parser
Versión: ^10.1.0

Extracción:
  - Endpoints (path, method, params, responses)
  - Schemas (componentes reutilizables)
  - Relaciones entre servicios
```

### PlantUML Parser
```yaml
Dependencia: @plantuml/parser (o implementación nativa)

Extracción:
  - Componentes (actors, classes, components)
  - Relaciones (extends, implements, uses)
  - Diagramas (class, sequence, component)
```

---

## Frameworks y Librerías

### Backend API: Elysia
```yaml
Versión: ^0.8.0

Ventajas:
  - 18x más rápido que Express
  - TypeScript end-to-end
  - Validación con TypeBox integrada
  - Swagger/OpenAPI auto-generado

Middleware:
  - CORS
  - Rate limiting
  - Request logging
  - Error handling
```

### CLI: Cliffy
```yaml
Versión: ^1.0.0

Features:
  - Comandos con subcomandos
  - Prompts interactivos
  - Tablas y formato de salida
  - Autocompletación
  - Colores con chalk
```

### Frontend: Vue.js 3 + PrimeVue
```yaml
Vue: ^3.4.0
PrimeVue: ^3.49.0
Vite: ^5.0.0

Stack completo:
  Framework: Vue.js 3 (Composition API + <script setup>)
  UI Components: PrimeVue (80+ componentes enterprise)
  State Management: Pinia (^2.1.0)
  Data Fetching: Vue Query (@tanstack/vue-query ^5.0)
  Routing: Vue Router (^4.2.0)
  Icons: PrimeIcons
  Styling: PrimeVue Themes (Aura, Material, Bootstrap, etc.)
  Build: Vite with @vitejs/plugin-vue

Razón de selección:
  - Vue 3 Composition API: Código más limpio y mantenible
  - PrimeVue: Componentes enterprise-grade con accesibilidad WCAG 2.1
  - Pinia: State management intuitivo con TypeScript
  - Vue Query: Caching automático, background updates, optimistic updates
  - Temas integrados: Dark/light mode sin configuración extra
  - Performance: Bundle size menor que React + MUI

Temas disponibles:
  - Aura (default): Moderno, colores vibrantes
  - Material: Basado en Material Design
  - Bootstrap: Familiar para devs Bootstrap
  - Lara: Elegante, profesional
  - Nano: Minimalista
  - Saga: Clásico

Componentes clave para Robotin:
  - DataTable: Listado de documentos con filtros
  - Tree: Navegación de proyectos
  - Terminal: Logs de procesamiento en tiempo real
  - PanelMenu: Navegación principal
  - TabView: Organización de información
  - Dialog: Modales para configuración
  - Toast: Notificaciones de eventos
  - ProgressBar/Spinner: Estados de carga
  - Splitter: Layout flexible
  - CodeEditor (via extension): Visualización de código
```

---

## Testing

### Bun Test Runner
```yaml
Uso: Unit y integration tests

Features:
  - Jest-compatible API
  - TypeScript nativo
  - Coverage integrado
  - Mocking built-in

Cobertura objetivo:
  - Core services: >90%
  - Parsers: >95%
  - Storage: >90%
  - Overall: >80%
```

### Playwright (E2E)
```yaml
Versión: ^1.40.0

Cobertura:
  - Flujo completo: ingesta → consulta
  - CRUD de proyectos
  - Chat interface
  - Upload de documentos
```

---

## Utilidades

### Hashing: xxhash3
```yaml
Dependencia: xxhash-addon o xxhashjs

Uso:
  - Identificación única de documentos
  - Claves de cache
  - Detección de duplicados

Ventaja: 10x más rápido que SHA-256
```

### Logging: Pino
```yaml
Versión: ^8.0.0

Niveles:
  - trace: debugging detallado
  - debug: desarrollo
  - info: operación normal
  - warn: advertencias
  - error: errores
  - fatal: errores críticos

Formato: JSON estructurado
Destino: stdout + archivo rotativo
```

### Validación: Zod
```yaml
Versión: ^3.22.0

Uso:
  - Validación de inputs API
  - Parsing de configuración
  - Type inference

Integración:
  - Elysia via @elysiajs/zod
  - Frontend forms
```

---

## Infraestructura de Desarrollo

### Git Hooks: lefthook
```yaml
Pre-commit:
  - lint (biome)
  - type-check (tsc --noEmit)
  - test affected

Pre-push:
  - test full suite
  - build
```

### Linting: Biome
```yaml
Versión: ^1.4.0
Reemplaza: ESLint + Prettier

Ventajas:
  - 10x más rápido
  - Configuración única
  - Formato + lint en una herramienta
```

### Environment: dotenv
```yaml
Archivos:
  - .env.local (template, configurable)
  - .env.local (gitignored)
  - .env.test (para tests)

Variables requeridas:
  - DATABASE_PATH
  - LANCEDB_PATH
  - LM_STUDIO_HOST (opcional)
  - DEEPSEEK_API_KEY (opcional)
  - MISTRAL_API_KEY (opcional)
  - KIMI_API_KEY (opcional)
  - OPENAI_API_KEY (opcional)
  - LOG_LEVEL
```

---

## Diagrama de Dependencias

```
┌─────────────────────────────────────────────────────────────┐
│                        APPLICATION                           │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │     CLI      │  │   Web App    │  │     API      │      │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘      │
└─────────┼─────────────────┼─────────────────┼──────────────┘
          │                 │                 │
          └─────────────────┼─────────────────┘
                            │
┌───────────────────────────▼─────────────────────────────────┐
│                      CORE SERVICES                           │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   Ingestion  │  │    Query     │  │   Context    │      │
│  │   Service    │  │    Engine    │  │   Manager    │      │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘      │
└─────────┼─────────────────┼─────────────────┼──────────────┘
          │                 │                 │
          └─────────────────┼─────────────────┘
                            │
┌───────────────────────────▼─────────────────────────────────┐
│                    DATA LAYER                                │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   LanceDB    │  │    SQLite    │  │    Cache     │      │
│  │   (Vectors)  │  │  (Metadata)  │  │    (Keyv)    │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
          │                 │                 │
          └─────────────────┼─────────────────┘
                            │
┌───────────────────────────▼─────────────────────────────────┐
│                 EXTERNAL SERVICES                            │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │    LM Studio    │  │    OpenAI    │  │  Transformers│      │
│  │    (LLM)     │  │  (Fallback)  │  │  (Embeddings)│      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
```

---

## Decisiones de Arquitectura Clave

### 1. Síncrono vs Asíncrono
- **SQLite**: Síncrono (better-sqlite3) - más simple, más rápido
- **I/O de archivos**: Asíncrono (Bun APIs)
- **LLM calls**: Asíncrono (network I/O)

### 2. Embebido vs Cliente-Servidor
- **LanceDB**: Embebido - simplicidad, zero-config
- **SQLite**: Embebido - suficiente para escala MVP
- **Futuro**: Migración a PostgreSQL + Pinecone si escala

### 3. Local vs Cloud
- **Embeddings**: Local por defecto (Transformers.js)
- **LLM**: Multi-provider con fallback automático
  - Priority: LM Studio → DeepSeek → Kimi → Mistral → OpenAI
  - Selección basada en disponibilidad y configuración
- **Frontend**: 100% local, sin dependencias de APIs externas

### 4. Type Safety
- **Strict mode**: TypeScript strict en todo el proyecto
- **Runtime validation**: Zod para boundaries (API, config)
- **Database**: Tipos generados desde esquemas

---

*Última actualización: 2026-01-30*
*Versión: 1.0*
