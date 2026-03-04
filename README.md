# 🤖 Robotin-Control

Sistema cognitivo contextualizado para gestión de proyectos técnicos. Un monolito SPA que combina un frontend Vue 3 con un backend Bun en un solo proceso.

> **Nota**: Este proyecto está en desarrollo activo. Incluye búsqueda semántica con embeddings locales (all-MiniLM-L6-v2) por defecto.

## 🎯 Propósito del Sistema

Robotin-Control es un sistema RAG (Retrieval-Augmented Generation) diseñado para:

1. **Ingestar documentación técnica** (código, APIs, arquitectura, etc.)
2. **Indexar contenido** usando **embeddings vectoriales** (búsqueda semántica)
3. **Responder consultas** basándose en el contexto del proyecto
4. **Mantener estado de proyecto** (fases, decisiones, bloqueadores)
5. **Visualizar relaciones** entre documentos mediante grafos de conocimiento

### 🧠 Búsqueda Semántica con Embeddings

El sistema usa **embeddings** para entender el significado de las consultas, no solo palabras clave:

| Característica | Keywords | Embeddings (Nuevo) |
|----------------|----------|-------------------|
| "¿Qué es vender?" | ❌ "fuera del alcance" | ✅ "ayudar a comprar" |
| Sinónimos | ❌ No detecta | ✅ Detecta automáticamente |
| Contexto | ❌ Palabras exactas | ✅ Significado conceptual |

**Proveedores soportados:**
- 🏠 **Local (all-MiniLM-L6-v2)** - Gratis, 384 dimensiones (default)
- 🌐 **OpenAI** - text-embedding-3-small, 1536 dimensiones
- ⚡ **Mistral** - mistral-embed, 1024 dimensiones

## 🚀 Inicio Rápido

### Requisitos

- [Bun](https://bun.sh) 1.0.0+
- 4GB RAM mínimo
- 2GB espacio en disco

### Instalación

```bash
# Clonar repositorio
git clone <repo-url>
cd robotin-control

# Instalar dependencias
bun install
cd web && bun install && cd ..

# Build inicial
bun run build
```

### Ejecutar

```bash
# Modo producción
bun run dev

# Modo desarrollo (watch)
bun run dev:watch
```

Acceder a: **http://localhost:3456**

## 📐 Arquitectura

```
┌─────────────────────────────────────────────────────────────┐
│                    Bun Process (Single)                     │
│  ┌─────────────────────┐        ┌──────────────────────┐   │
│  │   Frontend (Vue 3)  │◄──────►│   Backend (Core)     │   │
│  │   ───────────────   │  IPC   │   ────────────────   │   │
│  │   • PrimeVue UI     │Directo │   • Ingestion        │   │
│  │   • Pinia Stores    │        │   • Query Engine     │   │
│  │   • Vue Query       │        │   • Vector Store     │   │
│  │   • Cytoscape Graph │        │   • Metadata Store   │   │
│  └─────────────────────┘        └──────────────────────┘   │
│           │                            │                    │
│           └────────────────────────────┘                    │
│              window.roboregApi                              │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │              Storage Layer                          │   │
│  │   • LanceDB (vectores)  • SQLite (metadata)        │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

### ¿Por qué monolito?

- **Sin overhead HTTP**: Llamadas directas función a función
- **Sin CORS**: Mismo origen, mismo proceso
- **Desarrollo simple**: Un solo comando para iniciar todo
- **Deploy simple**: Un solo ejecutable Bun

## 📁 Estructura del Proyecto

```
robotin-control/
├── src/
│   ├── main.ts                 # Entry point del servidor
│   ├── api/                    # API modular (Hono)
│   ├── app/                    # Legacy (deprecated)
│   ├── core/                   # Backend services
│   │   ├── chunking/           # LlamaIndex chunking
│   │   │   ├── llamaindex-chunker.ts
│   │   │   ├── unstructured-parser.ts
│   │   │   └── document-processor.ts
│   │   ├── embeddings/         # Embeddings service ⭐
│   │   │   ├── embedding-service.ts    # OpenAI/Mistral/Local
│   │   │   └── chunk-embedder.ts       # Vector search
│   │   ├── llm/                # LLM providers
│   │   │   └── providers/
│   │   │       └── deepseek.provider.ts
│   │   └── storage/            # Storage layer
│   ├── api/                    # API routes
│   └── utils/                  # Utilidades
├── web/                        # Frontend Vue 3
│   ├── src/
│   │   ├── views/              # Páginas
│   │   │   ├── Query.vue       # Chat interface
│   │   │   └── EvalView.vue    # Model evaluation ⭐
│   │   ├── stores/             # Pinia stores
│   │   └── services/           # API clients
│   └── dist/                   # Build output
├── examples/                   # Documentos de ejemplo
│   └── el-arte-de-vender/      # Proyecto demo
├── docs/                       # Documentación
├── memory-bank/                # Memoria del proyecto
└── tests/                      # ⭐ Testing Suite (3 niveles)
    ├── unit/                   # Tests unitarios
    ├── integration/            # Tests de integración
    ├── validation/             # Tests de validación (LLM real)
    └── utils/                  # Helpers de test
```

## 🔌 API Directa

El frontend accede al backend mediante `window.roboregApi`:

```typescript
// En el frontend
const projects = await window.roboregApi.getProjects();
const response = await window.roboregApi.query(projectId, "¿Qué es la arquitectura?");
```

### Métodos disponibles

| Método | Descripción | Retorno |
|--------|-------------|---------|
| `getProjects()` | Lista todos los proyectos | `Project[]` |
| `createProject(data)` | Crea nuevo proyecto | `Project` |
| `getDocuments(projectId)` | Lista documentos | `Document[]` |
| `uploadDocument(projectId, file)` | Sube documento | `Document` |
| `query(projectId, query, opts?)` | Consulta al sistema | `QueryResponse` |
| `getStats()` | Estadísticas del sistema | `Stats` |
| `subscribeToLogs(cb)` | Suscripción a logs | `() => void` |

## ⚙️ Configuración

### Variables de Entorno

```bash
# Puerto del servidor
PORT=3456

# Proveedor de Embeddings (local | openai | mistral)
EMBEDDING_PROVIDER=local

# Para usar OpenAI (opcional)
OPENAI_API_KEY=sk-...
OPENAI_EMBEDDING_MODEL=text-embedding-3-small

# Para usar Mistral (opcional)
MISTRAL_API_KEY=...

# DeepSeek API Key
DEEPSEEK_API_KEY=sk-...
```

### Configuración de Embeddings

Desde la UI (Settings → Embeddings Configuration):

1. **Local (all-MiniLM-L6-v2)** - Gratis, corre localmente, 384 dimensiones
2. **OpenAI** - Requiere API key, mejor calidad, 1536 dimensiones  
3. **Mistral** - Requiere API key, buen balance, 1024 dimensiones

## 🧪 Testing

### Testing Automatizado

El proyecto tiene una suite de testing de 3 niveles:

```bash
# Tests unitarios (rápidos, sin dependencias)
bun test

# Tests de integración (con mocks)
bun run test:integration

# Tests de validación (con LLM real - requieren API keys)
INCLUDE_VALIDATION=true bun run test:validation
```

**Estructura de tests:**
```
tests/
├── unit/              # Tests unitarios (46 pasando)
├── integration/       # Tests de integración (26 skipped)
└── validation/        # Tests con LLM real (4+ pasando)
    ├── simple-indexing.test.ts
    ├── database-config.test.ts
    └── indexing-diagnostic.test.ts
```

### Testing Manual

Ver [`docs/TESTING.md`](docs/TESTING.md) para casos de prueba detallados.

Casos principales:
- **TC-001**: Flujo completo de proyecto
- **TC-002**: Knowledge Graph
- **TC-003**: Logs en tiempo real
- **TC-004**: Context Memory
- **TC-005**: Manejo de errores

### Testing Automatizado

```bash
# Unit tests
bun test

# Type checking
bun run typecheck
cd web && bun run typecheck

# Build verification
bun run build
```

## 🔧 Desarrollo

### Agregar una nueva feature

Ver sección "Guía para Desarrolladores Junior" en [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

Ejemplo rápido - Agregar campo "tags":

```typescript
// 1. Actualizar tipos (web/src/types/index.ts)
export interface Project {
  // ...
  tags?: string[];
}

// 2. Actualizar backend (src/main.ts)
async createProject(data: { name: string; tags?: string[] }) {
  const project = { /* ... */ tags: data.tags || [] };
  // ...
}

// 3. Actualizar UI (web/src/views/Projects.vue)
<Chips v-model="newProject.tags" />

// 4. Build y probar
bun run build && bun run dev
```

### Convenciones

- **Nombres**: camelCase variables/funciones, PascalCase clases/componentes
- **Tipos**: TypeScript strict, evitar `any`
- **Logs**: Usar `createModuleLogger('Modulo')`
- **Errores**: Siempre manejar y mostrar feedback al usuario

## 🐛 Troubleshooting

### "API not available"
- Verificar que `window.roboregApi` esté definido
- Revisar que el build se haya ejecutado: `bun run build`

### "Port already in use"
```bash
lsof -ti:3456 | xargs kill -9
# o
PORT=3457 bun run dev
```

### Errores de TypeScript
```bash
bun run typecheck
cd web && bun run typecheck
```

## 📚 Documentación

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) - Arquitectura detallada, patrones de diseño, decisiones técnicas
- [`docs/TESTING.md`](docs/TESTING.md) - Casos de prueba, estrategia de testing, debugging
- [`QUICKSTART.md`](QUICKSTART.md) - Guía de inicio rápido

## 🔐 Variables de Entorno

```env
PORT=3456              # Puerto del servidor
LOG_LEVEL=info         # trace, debug, info, warn, error

# LLM Providers (opcional)
LMSTUDIO_URL=http://localhost:1234
DEEPSEEK_API_KEY=sk-...
KIMI_API_KEY=...
MISTRAL_API_KEY=...
OPENAI_API_KEY=sk-...
```

## 🗺️ Roadmap

### Corto plazo
- [ ] Fix TypeScript errors en core completo
- [ ] Implementar caché de queries
- [ ] Agregar rate limiting
- [ ] Mejorar error handling

### Mediano plazo
- [ ] Soporte para múltiples idiomas
- [ ] OCR para imágenes en PDFs
- [ ] Sincronización con Git
- [ ] Plugins de terceros

### Largo plazo
- [ ] Clustering de documentos
- [ ] Auto-summarization
- [ ] Multi-modal (imágenes, audio)
- [ ] Colaboración en tiempo real

## 👥 Contribuir

1. Fork el repositorio
2. Crear branch: `git checkout -b feature/nueva-feature`
3. Commit cambios: `git commit -am 'Agregar feature'`
4. Push: `git push origin feature/nueva-feature`
5. Crear Pull Request

Ver [`docs/TESTING.md`](docs/TESTING.md) para checklist de release.

## 📄 Licencia

MIT - Ver [LICENSE](LICENSE)

---

**Equipo**: Robotin  
**Versión**: 0.1.0  
**Última actualización**: 2024-02-02
