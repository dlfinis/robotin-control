# 🗄️ Especificación Técnica: Modelos de Datos

## Principios de Diseño

> "Los datos son el activo más valioso. Diseñamos para integridad, trazabilidad y evolución."

---

## Diagrama Entidad-Relación

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           PROJECT (proyecto)                             │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │ id: UUID PK                                                     │   │
│  │ name: String                                                    │   │
│  │ description: String?                                            │   │
│  │ createdAt: DateTime                                             │   │
│  │ updatedAt: DateTime                                             │   │
│  │ config: JSON                                                    │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                              ▲                                          │
│                              │ 1:N                                       │
│         ┌────────────────────┼────────────────────┐                     │
│         │                    │                    │                     │
│         ▼                    ▼                    ▼                     │
│  ┌──────────────┐   ┌──────────────┐   ┌──────────────┐                │
│  │  DOCUMENT    │   │   SESSION    │   │PROJECT_STATE │                │
│  │              │   │              │   │              │                │
│  │ id: UUID PK  │   │ id: UUID PK  │   │ id: UUID PK  │                │
│  │ projectId: FK│   │ projectId: FK│   │ projectId: FK│                │
│  │ hash: String │   │ name: String │   │ version: Int │                │
│  │ type: Enum   │   │ context: JSON│   │ state: JSON  │                │
│  │ path: String │   │ createdAt: DT│   │ createdAt: DT│                │
│  │ metadata:JSON│   │ updatedAt: DT│   │ author: String│               │
│  │ status: Enum │   └──────────────┘   └──────────────┘                │
│  └──────┬───────┘                                                      │
│         │ 1:N                                                          │
│         ▼                                                              │
│  ┌──────────────┐                                                      │
│  │    CHUNK     │                                                      │
│  │              │                                                      │
│  │ id: UUID PK  │                                                      │
│  │ documentId:FK│                                                      │
│  │ projectId: FK│                                                      │
│  │ content: Text│                                                      │
│  │ embedding:Vec│ → LanceDB                                            │
│  │ metadata:JSON│                                                      │
│  │ position: Int│                                                      │
│  └──────────────┘                                                      │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│                           QUERY_LOG                                      │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │ id: UUID PK                                                     │   │
│  │ projectId: FK                                                   │   │
│  │ sessionId: FK?                                                  │   │
│  │ query: Text                                                     │   │
│  │ response: Text                                                  │   │
│  │ sources: JSON (chunk IDs)                                       │   │
│  │ confidence: Float                                               │   │
│  │ latency: Int (ms)                                               │   │
│  │ createdAt: DateTime                                             │   │
│  └─────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Tablas SQLite

### projects
```sql
CREATE TABLE projects (
  id TEXT PRIMARY KEY, -- UUID v4
  name TEXT NOT NULL,
  description TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  config JSON DEFAULT '{}',
  
  -- Índices
  UNIQUE(name)
);

-- Índice para búsqueda por nombre
CREATE INDEX idx_projects_name ON projects(name);
```

### documents
```sql
CREATE TABLE documents (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  hash TEXT NOT NULL, -- xxhash3 del contenido
  type TEXT NOT NULL CHECK (type IN ('txt', 'openapi', 'plantuml')),
  file_name TEXT NOT NULL,
  file_path TEXT,
  file_size INTEGER,
  
  -- Metadata específica por tipo
  metadata JSON DEFAULT '{}',
  
  -- Estado del procesamiento
  status TEXT DEFAULT 'pending' 
    CHECK (status IN ('pending', 'processing', 'indexed', 'error')),
  error_message TEXT,
  
  -- Estadísticas
  chunk_count INTEGER DEFAULT 0,
  token_count INTEGER DEFAULT 0,
  processing_time_ms INTEGER,
  
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  
  -- Constraints
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  UNIQUE(project_id, hash)
);

-- Índices
CREATE INDEX idx_documents_project ON documents(project_id);
CREATE INDEX idx_documents_status ON documents(status);
CREATE INDEX idx_documents_type ON documents(type);
```

### chunks
```sql
CREATE TABLE chunks (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  
  -- Contenido (el embedding está en LanceDB)
  content TEXT NOT NULL,
  
  -- Posición en el documento original
  position_start INTEGER,
  position_end INTEGER,
  
  -- Metadata estructurada
  metadata JSON DEFAULT '{}',
  -- {
  --   "section": "header name",
  --   "type": "paragraph|code|list",
  --   "weight": 1.0,
  --   -- Para OpenAPI
  --   "apiContext": {
  --     "endpoint": "/users",
  --     "method": "GET",
  --     "schema": "User"
  --   },
  --   -- Para PlantUML
  --   "diagramContext": {
  --     "component": "UserService",
  --     "relation": "uses",
  --     "actors": ["User", "Admin"]
  --   }
  -- }
  
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  
  -- Constraints
  FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- Índices
CREATE INDEX idx_chunks_document ON chunks(document_id);
CREATE INDEX idx_chunks_project ON chunks(project_id);
```

### sessions
```sql
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT,
  
  -- Contexto de conversación (últimas N interacciones)
  context JSON DEFAULT '[]',
  -- [
  --   {"role": "user", "content": "...", "timestamp": "..."},
  --   {"role": "assistant", "content": "...", "sources": [...]}
  -- ]
  
  -- Metadata
  message_count INTEGER DEFAULT 0,
  last_activity DATETIME DEFAULT CURRENT_TIMESTAMP,
  
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  
  -- Constraints
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- Índices
CREATE INDEX idx_sessions_project ON sessions(project_id);
CREATE INDEX idx_sessions_activity ON sessions(last_activity);
```

### project_states
```sql
CREATE TABLE project_states (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  
  -- Estado completo del proyecto
  state JSON NOT NULL,
  -- {
  --   "phase": "design|development|testing|production",
  --   "objectives": ["obj1", "obj2"],
  --   "assumptions": ["ass1", "ass2"],
  --   "constraints": [...],
  --   "decisions": [
  --     {"id": "...", "description": "...", "date": "...", "author": "..."}
  --   ],
  --   "blockers": [...]
  -- }
  
  -- Metadata del cambio
  change_reason TEXT,
  author TEXT,
  
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  
  -- Constraints
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  UNIQUE(project_id, version)
);

-- Índices
CREATE INDEX idx_states_project ON project_states(project_id);
CREATE INDEX idx_states_version ON project_states(project_id, version);
```

### query_logs
```sql
CREATE TABLE query_logs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  session_id TEXT,
  
  -- Query y respuesta
  query TEXT NOT NULL,
  response TEXT NOT NULL,
  
  -- Fuentes citadas
  sources JSON DEFAULT '[]',
  -- [{"chunkId": "...", "documentId": "...", "relevance": 0.95}]
  
  -- Métricas
  confidence FLOAT CHECK (confidence >= 0 AND confidence <= 1),
  latency_ms INTEGER,
  tokens_used INTEGER,
  
  -- Metadata
  query_type TEXT, -- "factual|exploratory|diagnostic|comparative"
  is_cached BOOLEAN DEFAULT FALSE,
  
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  
  -- Constraints
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE SET NULL
);

-- Índices
CREATE INDEX idx_queries_project ON query_logs(project_id);
CREATE INDEX idx_queries_session ON query_logs(session_id);
CREATE INDEX idx_queries_created ON query_logs(created_at);
```

---

## Esquema LanceDB

### embeddings
```typescript
interface EmbeddingSchema {
  // Identificadores
  id: string;                    // = chunk.id
  chunkId: string;               // Referencia a chunks table
  documentId: string;            // Referencia a documents table
  projectId: string;             // Para filtrado por proyecto
  
  // Vector (384 dimensiones para all-MiniLM-L6-v2)
  vector: Float32Array;
  
  // Campos para búsqueda híbrida
  content: string;               // Contenido del chunk (para filtros)
  contentLength: number;         // Para scoring
  
  // Metadata para filtrado
  documentType: 'txt' | 'openapi' | 'plantuml';
  section?: string;              // Sección del documento
  weight: number;                // Importancia relativa (0-1)
  
  // Timestamps
  createdAt: Date;
}

// Creación del índice
const table = await db.createTable('embeddings', [
  { name: 'id', type: Utf8 },
  { name: 'chunkId', type: Utf8 },
  { name: 'documentId', type: Utf8 },
  { name: 'projectId', type: Utf8 },
  { name: 'vector', type: FixedSizeList(384, Float32) },
  { name: 'content', type: Utf8 },
  { name: 'contentLength', type: Int32 },
  { name: 'documentType', type: Utf8 },
  { name: 'section', type: Utf8 },
  { name: 'weight', type: Float32 },
  { name: 'createdAt', type: Date64 },
]);

// Índice IVF-PQ para búsqueda vectorial eficiente
await table.createIndex({
  column: 'vector',
  type: 'ivf_pq',
  metric_type: 'cosine',
  num_partitions: 256,
  num_sub_vectors: 8,
});
```

---

## Tipos TypeScript

### Core Types
```typescript
// Identificadores
 type ProjectId = string;  // UUID v4
 type DocumentId = string; // UUID v4
 type ChunkId = string;    // UUID v4
 type SessionId = string;  // UUID v4

// Enums
 enum DocumentType {
   TXT = 'txt',
   OPENAPI = 'openapi',
   PLANTUML = 'plantuml',
 }

 enum DocumentStatus {
   PENDING = 'pending',
   PROCESSING = 'processing',
   INDEXED = 'indexed',
   ERROR = 'error',
 }

 enum ProjectPhase {
   DESIGN = 'design',
   DEVELOPMENT = 'development',
   TESTING = 'testing',
   PRODUCTION = 'production',
 }

 enum QueryType {
   FACTUAL = 'factual',
   EXPLORATORY = 'exploratory',
   DIAGNOSTIC = 'diagnostic',
   COMPARATIVE = 'comparative',
 }
```

### Entity Types
```typescript
interface Project {
  id: ProjectId;
  name: string;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
  config: ProjectConfig;
}

interface ProjectConfig {
  chunkSize?: number;      // default: 512
  chunkOverlap?: number;   // default: 50
  embeddingModel?: string; // default: 'Xenova/all-MiniLM-L6-v2'
  llmModel?: string;       // default: 'llama2:7b'
}

interface Document {
  id: DocumentId;
  projectId: ProjectId;
  hash: string;
  type: DocumentType;
  fileName: string;
  filePath?: string;
  fileSize?: number;
  metadata: DocumentMetadata;
  status: DocumentStatus;
  errorMessage?: string;
  chunkCount: number;
  tokenCount: number;
  processingTimeMs?: number;
  createdAt: Date;
  updatedAt: Date;
}

type DocumentMetadata = 
  | TxtMetadata
  | OpenAPIMetadata
  | PlantUMLMetadata;

interface TxtMetadata {
  encoding: string;
  lineCount: number;
  hasFrontmatter: boolean;
  frontmatter?: Record<string, unknown>;
}

interface OpenAPIMetadata {
  version: string;
  title: string;
  endpointCount: number;
  schemaCount: number;
  serverUrls: string[];
}

interface PlantUMLMetadata {
  diagramType: string;
  elementCount: number;
  relationCount: number;
}

interface Chunk {
  id: ChunkId;
  documentId: DocumentId;
  projectId: ProjectId;
  content: string;
  positionStart: number;
  positionEnd: number;
  metadata: ChunkMetadata;
  createdAt: Date;
}

interface ChunkMetadata {
  section?: string;
  type: 'paragraph' | 'code' | 'list' | 'header';
  weight: number;
  apiContext?: APIContext;
  diagramContext?: DiagramContext;
}

interface APIContext {
  endpoint?: string;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  schema?: string;
  operationId?: string;
}

interface DiagramContext {
  component?: string;
  relation?: string;
  actors?: string[];
  diagramType?: string;
}

interface Session {
  id: SessionId;
  projectId: ProjectId;
  name?: string;
  context: Message[];
  messageCount: number;
  lastActivity: Date;
  createdAt: Date;
}

interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  sources?: Source[];
}

interface Source {
  chunkId: ChunkId;
  documentId: DocumentId;
  relevance: number;
  content: string;
}

interface ProjectState {
  id: string;
  projectId: ProjectId;
  version: number;
  state: StateSnapshot;
  changeReason?: string;
  author?: string;
  createdAt: Date;
}

interface StateSnapshot {
  phase: ProjectPhase;
  objectives: string[];
  assumptions: string[];
  constraints: Constraint[];
  decisions: Decision[];
  blockers: Blocker[];
}

interface Constraint {
  id: string;
  type: 'technical' | 'budget' | 'regulatory' | 'timeline';
  description: string;
}

interface Decision {
  id: string;
  description: string;
  date: Date;
  author: string;
  status: 'proposed' | 'accepted' | 'rejected' | 'superseded';
  supersedes?: string;
}

interface Blocker {
  id: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  dateIdentified: Date;
  resolvedAt?: Date;
}

interface QueryLog {
  id: string;
  projectId: ProjectId;
  sessionId?: SessionId;
  query: string;
  response: string;
  sources: Source[];
  confidence: number;
  latencyMs: number;
  tokensUsed?: number;
  queryType?: QueryType;
  isCached: boolean;
  createdAt: Date;
}
```

---

## Migraciones

### Estrategia
- Usar `better-sqlite3` con esquemas versionados
- Cada migración es una función idempotente
- Tabla `migrations` para tracking

```typescript
// migrations/001_initial.ts
export function up(db: Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    
    CREATE TABLE IF NOT EXISTS projects (
      -- ...
    );
    
    -- etc
  `);
}

export function down(db: Database) {
  // Rollback logic (opcional para MVP)
}
```

---

## Consideraciones de Performance

### Índices Críticos
- Todos los FK tienen índices automáticos
- `documents(project_id, hash)` para deduplicación rápida
- `chunks(document_id)` para carga de documentos
- `query_logs(project_id, created_at)` para analytics

### LanceDB Optimizaciones
- Índice IVF-PQ para búsqueda vectorial
- Filtrado por `projectId` antes de búsqueda vectorial
- Batch size de 100 para inserciones

### Límites
- Máximo 10,000 chunks por proyecto (MVP)
- Máximo 100MB por archivo
- Máximo 1000 mensajes por sesión

---

*Última actualización: 2026-01-30*
*Versión: 1.0*
