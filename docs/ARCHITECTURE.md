# Arquitectura de Robotin-Control

## Visión General

Robotin-Control es un sistema RAG (Retrieval-Augmented Generation) diseñado como monolito SPA. Esta documentación explica las decisiones arquitectónicas y cómo extender el sistema.

## Flujo de Datos

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  Documento  │────►│  Ingestion  │────►│   Chunks    │
│   (File)    │     │  Service    │     │  (Texto)    │
└─────────────┘     └─────────────┘     └──────┬──────┘
                                                │
                       ┌────────────────────────┘
                       ▼
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Query     │◄────│  Retrieval  │◄────│ Embeddings  │
│  (Usuario)  │     │  Service    │     │  (LanceDB)  │
└──────┬──────┘     └─────────────┘     └─────────────┘
       │
       ▼
┌─────────────┐     ┌─────────────┐
│   Prompt    │────►│     LLM     │
│  (Context)  │     │  (Provider) │
└─────────────┘     └─────────────┘
```

## Componentes Principales

### 1. Ingestion Service

**Responsabilidad**: Procesar documentos y convertirlos en embeddings.

**Flujo**:
1. Recibir archivo (Buffer)
2. Detectar tipo (extensión)
3. Parsear con parser específico
4. Chunking (dividir en fragmentos)
5. Generar embeddings
6. Almacenar en LanceDB + SQLite

**Extensión**: Para agregar un nuevo tipo de documento:

```typescript
// src/core/parser/nuevo.parser.ts
export class NuevoParser implements DocumentParser {
  readonly supportedExtensions = ['.nuevo'];
  
  async parse(content: Buffer, options?: ParseOptions): Promise<ParsedDocument> {
    // Implementar parsing
    return {
      content: parsedText,
      metadata: { /* ... */ },
    };
  }
}

// Registrar en ParserFactory
ParserFactory.register(new NuevoParser());
```

### 2. Query Engine

**Responsabilidad**: Responder consultas usando RAG.

**Flujo**:
1. Recibir query del usuario
2. (Opcional) Detectar si necesita thinking
3. Generar embedding de la query
4. Buscar chunks similares (LanceDB)
5. Construir prompt con contexto
6. Enviar a LLM
7. Procesar respuesta
8. Retornar con sources

**Extensión**: Para agregar un nuevo LLM provider:

```typescript
// src/core/llm/providers/nuevo.provider.ts
export class NuevoProvider implements LLMProvider {
  name = 'nuevo';
  defaultModel = 'model-name';
  
  async chat(messages: Message[], options?: LLMOptions): Promise<LLMResponse> {
    // Implementar llamada a API
  }
  
  supportsThinking(): boolean {
    return false;
  }
}

// Agregar a LLMService
this.providers.push(new NuevoProvider());
```

### 3. Storage Layer

**Dual storage**:
- **SQLite**: Metadatos (proyectos, documentos, chunks)
- **LanceDB**: Vectores (embeddings para búsqueda)

**Por qué dos sistemas?**
- SQLite: Transacciones ACID, relaciones, queries complejas
- LanceDB: Búsqueda vectorial optimizada, ANN (Approximate Nearest Neighbors)

**Esquema SQLite**:
```sql
-- Projects
CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  config JSON,
  created_at DATETIME,
  updated_at DATETIME
);

-- Documents
CREATE TABLE documents (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id),
  hash TEXT UNIQUE,
  file_name TEXT,
  file_size INTEGER,
  status TEXT,
  chunk_count INTEGER,
  token_count INTEGER,
  metadata JSON,
  created_at DATETIME,
  updated_at DATETIME
);

-- Chunks
CREATE TABLE chunks (
  id TEXT PRIMARY KEY,
  document_id TEXT REFERENCES documents(id),
  content TEXT,
  position_start INTEGER,
  position_end INTEGER,
  metadata JSON,
  created_at DATETIME
);
```

**Esquema LanceDB**:
```javascript
{
  id: string,           // chunk_id
  vector: float[384],   // embedding
  document_id: string,
  project_id: string,
  content: string,
  content_length: number,
}
```

### 4. Context Management

**Responsabilidad**: Mantener estado del proyecto a través del tiempo.

**Conceptos**:
- **Project State**: Fase, objetivos, decisiones, bloqueadores
- **Session**: Conversación con contexto
- **Context Window**: Mensajes recientes incluidos en el prompt

**Estructura**:
```typescript
interface ProjectState {
  phase: 'planning' | 'design' | 'development' | 'testing' | 'production';
  objectives: string[];      // Objetivos activos
  assumptions: string[];     // Supuestos del proyecto
  constraints: Constraint[]; // Limitaciones
  decisions: Decision[];     // Decisiones arquitectónicas
  blockers: Blocker[];       // Bloqueadores activos
}

interface Session {
  id: string;
  projectId: string;
  messages: Message[];
  contextWindow: Message[];  // Subset de mensajes en contexto
}
```

## Patrones de Diseño

### 1. Singleton

Servicios que deben tener una única instancia:
```typescript
let instance: Servicio | null = null;

export function getServicio(): Servicio {
  if (!instance) {
    instance = new Servicio();
  }
  return instance;
}
```

### 2. Factory

Para crear parsers según extensión:
```typescript
class ParserFactory {
  private parsers = new Map<string, DocumentParser>();
  
  getParser(extension: string): DocumentParser {
    return this.parsers.get(extension) || this.parsers.get('.txt')!;
  }
}
```

### 3. Strategy

Para diferentes LLM providers:
```typescript
interface LLMProvider {
  chat(messages: Message[], options?: LLMOptions): Promise<LLMResponse>;
}

class LLMService {
  private providers: LLMProvider[] = [];
  
  async chat(messages: Message[]): Promise<LLMResponse> {
    for (const provider of this.providers) {
      try {
        return await provider.chat(messages);
      } catch (error) {
        continue; // Try next provider
      }
    }
    throw new Error('All providers failed');
  }
}
```

### 4. Observer

Para logs en tiempo real:
```typescript
class Logger {
  private listeners: ((log: LogEntry) => void)[] = [];
  
  onLog(entry: LogEntry) {
    this.listeners.forEach(cb => cb(entry));
  }
  
  subscribe(callback: (log: LogEntry) => void): () => void {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter(cb => cb !== callback);
    };
  }
}
```

## Decisiones Arquitectónicas

### ¿Por qué Bun?

- **Rendimiento**: Más rápido que Node.js para I/O intensivo
- **TypeScript nativo**: Sin necesidad de transpilar
- **API moderna**: Fetch, WebSocket, etc. nativos
- **Bundler integrado**: `bun build` incluido

### ¿Por qué Vue 3 + PrimeVue?

- **Vue 3**: Composition API, buen rendimiento, ecosystema maduro
- **PrimeVue**: Componentes empresariales, theming flexible
- **Monolito**: Fácil integrar con backend Bun

### ¿Por qué LanceDB?

- **Local first**: No requiere servidor separado
- **Performance**: Búsqueda vectorial optimizada
- **Integración**: API JavaScript/TypeScript nativa
- **Tamaño**: Ligero para deploys locales

### ¿Por qué monolito SPA?

**Ventajas**:
- Desarrollo simple: un comando para todo
- Sin problemas de CORS
- Comunicación directa (sin HTTP overhead)
- Deploy simple: un solo ejecutable

**Desventajas**:
- No se puede escalar frontend/backend independientemente
- Acoplamiento tecnológico (todo debe ser Bun/JavaScript)
- Updates requieren redeploy completo

**Alternativa**: Si se necesita escalar, el código en `src/api/` permite separar en backend HTTP independiente.

## Performance Consideraciones

### Embeddings

- **Modelo actual**: Xenova/all-MiniLM-L6-v2 (384 dimensiones)
- **Tiempo**: ~100ms por chunk en CPU moderna
- **Memoria**: ~500MB para modelo cargado
- **Optimización**: Batch processing para múltiples chunks

### Búsqueda Vectorial

- **LanceDB**: Usa HNSW (Hierarchical Navigable Small World)
- **Complejidad**: O(log n) para búsqueda
- **Recall**: ~95% para k=10

### Context Window

- **Límite**: 20 mensajes recientes
- **Tokens**: Máximo 4000 tokens en contexto
- **Estrategia**: Sliding window con resumen si se excede

## Seguridad

### Datos sensibles

- **API Keys**: Nunca commitear, usar `.env.local`
- **Documentos**: Almacenados localmente, no en cloud
- **Logs**: No loggear contenido de documentos (solo metadatos)

### Validación

- **Inputs**: Validar todos los inputs del usuario (Zod)
- **Files**: Limitar tamaño (100MB máximo)
- **Queries**: Rate limiting en queries (TODO)

## Testing

### Estrategia

```typescript
// Unit tests
bun test src/core/query/query-engine.test.ts

// Integration tests
bun test tests/ingestion.test.ts

// E2E tests (con Playwright)
cd web && bun run test:e2e
```

### Fixtures

```typescript
// tests/fixtures/project.ts
export const mockProject: Project = {
  id: 'test-project',
  name: 'Test Project',
  // ...
};
```

## Deployment

### Desarrollo local

```bash
bun run dev
```

### Producción (standalone)

```bash
# Build
bun run build

# Crear ejecutable
bun build src/app/simple-app.ts --compile --outfile robotin-control

# Ejecutar
./robotin-control
```

### Docker (opcional)

```dockerfile
FROM oven/bun:latest
WORKDIR /app
COPY . .
RUN bun install && cd web && bun install && bun run build
EXPOSE 3456
CMD ["bun", "run", "src/app/simple-app.ts"]
```

## Métricas y Monitoreo

### Logs estructurados

```json
{
  "level": "info",
  "module": "QueryEngine",
  "message": "Query processed",
  "timestamp": "2024-01-15T10:30:00Z",
  "metadata": {
    "projectId": "...",
    "queryLength": 50,
    "responseTimeMs": 1200,
    "tokensUsed": 450
  }
}
```

### Métricas clave

- **Query latency**: Tiempo de respuesta promedio
- **Ingestion rate**: Documentos procesados por minuto
- **Cache hit rate**: % de queries servidas desde caché
- **Error rate**: % de errores por módulo

## Roadmap Técnico

### Corto plazo

1. [ ] Fix TypeScript errors en core completo
2. [ ] Implementar caché de queries (Keyv)
3. [ ] Agregar rate limiting
4. [ ] Mejorar error handling

### Mediano plazo

1. [ ] Soporte para múltiples idiomas
2. [ ] OCR para imágenes en PDFs
3. [ ] Sincronización con Git
4. [ ] Plugins de terceros

### Largo plazo

1. [ ] Clustering de documentos
2. [ ] Auto-summarization
3. [ ] Multi-modal (imágenes, audio)
4. [ ] Colaboración en tiempo real

---

**Documentación mantenida por**: Equipo Robotin
**Última actualización**: 2024-02-02
**Versión**: 0.1.0
