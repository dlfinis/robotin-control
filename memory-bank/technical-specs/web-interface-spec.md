# 🌐 Especificación: Interfaz Web (Vue.js + PrimeVue)

## Visión General

Interfaz web moderna, profesional y centrada en la productividad para Robotin Control. Diseñada para equipos técnicos que necesitan navegar grandes volúmenes de información de proyecto de manera eficiente.

---

## Stack Tecnológico

```yaml
Framework: Vue.js 3.4+
  - Composition API con <script setup>
  - TypeScript strict mode
  - Single File Components (SFC)

UI Library: PrimeVue 3.49+
  - 80+ componentes enterprise-grade
  - Accesibilidad WCAG 2.1 AA
  - Temas predefinidos (Aura default)
  - Responsive design

State Management: Pinia 2.1+
  - Stores modulares (projects, documents, queries, logs)
  - Persistencia selectiva (localStorage)
  - TypeScript end-to-end

Data Fetching: TanStack Vue Query 5.0+
  - Caching automático
  - Background refetching
  - Optimistic updates
  - Infinite scroll

Routing: Vue Router 4.2+
  - Route guards para autenticación
  - Lazy loading de vistas
  - Transiciones entre páginas

Build Tool: Vite 5.0+
  - Hot Module Replacement (HMR)
  - Optimización de bundle
  - Tree shaking

Testing: Vitest + Vue Test Utils + Playwright
```

---

## Diseño UX/UI

### Paleta de Colores (Tema Aura)

```yaml
Primary: #3B82F6 (Azul vibrante)
  - Uso: Botones primarios, links, estados activos
  
Secondary: #64748B (Gris azulado)
  - Uso: Botones secundarios, texto muted

Success: #22C55E (Verde)
  - Uso: Éxito, confirmaciones, estado "ok"

Warning: #F59E0B (Ámbar)
  - Uso: Advertencias, procesos en curso

Danger: #EF4444 (Rojo)
  - Uso: Errores, eliminaciones, alertas

Info: #06B6D4 (Cyan)
  - Uso: Información neutral, tips

Background:
  - Light: #FFFFFF / #F8FAFC
  - Dark: #0F172A / #1E293B

Surface:
  - Cards: #FFFFFF (light) / #1E293B (dark)
  - Elevated: Sombra sutil con blur

Text:
  - Primary: #1E293B (light) / #F8FAFC (dark)
  - Secondary: #64748B (light) / #94A3B8 (dark)
```

### Tipografía

```yaml
Font Family: Inter, system-ui, sans-serif
Sizes:
  - Display: 2.5rem (40px) - Títulos de página
  - Heading 1: 2rem (32px)
  - Heading 2: 1.5rem (24px)
  - Heading 3: 1.25rem (20px)
  - Body: 1rem (16px)
  - Small: 0.875rem (14px)
  - Tiny: 0.75rem (12px) - Labels, badges

Weights:
  - Regular: 400
  - Medium: 500
  - Semibold: 600
  - Bold: 700
```

### Layout Base

```
┌─────────────────────────────────────────────────────────────┐
│  🍔  │  Robotin Control                    │ 👤 │ ⚙️ │ 🌙  │  Header
├──────┴──────────────────────────────────────┴────┴────┴─────┤
│                                                             │
│  ┌──────────┐  ┌─────────────────────────────────────────┐ │
│  │          │  │                                         │ │
│  │  NAV     │  │           MAIN CONTENT                  │ │
│  │  SIDEBAR │  │                                         │ │
│  │          │  │                                         │ │
│  │  - Proy  │  │                                         │ │
│  │  - Docs  │  │                                         │ │
│  │  - Query │  │                                         │ │
│  │  - Logs  │  │                                         │ │
│  │  - Mem   │  │                                         │ │
│  │          │  │                                         │ │
│  └──────────┘  └─────────────────────────────────────────┘ │
│        ↑ 250px               ↑ flexible (min 1024px)       │
└─────────────────────────────────────────────────────────────┘
```

---

## Vistas Principales

### 1. Dashboard (Home)

**Propósito**: Vista general del estado del sistema

**Componentes**:
```yaml
Stats Cards (4 columnas):
  - Proyectos activos (con trend ↑↓)
  - Documentos indexados
  - Chunks totales
  - Consultas hoy

Recent Activity (Timeline):
  - Documentos agregados recientemente
  - Consultas recientes
  - Alertas de gaps detectados

Quick Actions:
  - "Nuevo Proyecto" (botón primario)
  - "Agregar Documento" (drag & drop zone)
  - "Buscar" (input prominente)

Project Selector:
  - Dropdown con proyectos recientes
  - Badge con conteo de documentos
```

---

### 2. Project Manager

**Propósito**: Gestión de proyectos y su estado

**Componentes**:
```yaml
Project List (DataTable):
  - Nombre, descripción truncada
  - Documentos count
  - Última actividad
  - Estado (badge: active/archived)
  - Acciones: edit, delete, switch

Project Detail (Split View):
  Left Panel:
    - Info general (nombre, descripción)
    - Configuración del proyecto
    - Estado actual (fase, objetivos)
    - Decisiones recientes
    - Blockers activos
  
  Right Panel:
    - Documentos del proyecto (grid/list)
    - Coverage score (circular progress)
    - Gaps detectados (alertas)

Create/Edit Modal:
  - Formulario con validación Zod
  - Campos: nombre, descripción, config
```

---

### 3. Document Explorer

**Propósito**: Navegación y gestión de documentos

**Componentes**:
```yaml
Toolbar:
  - Búsqueda global (con filtros)
  - Filtros: tipo, fecha, estado
  - Vista: Grid / List / Tree
  - Ordenar por: nombre, fecha, tipo
  - "Agregar Documento" (upload)

Document Grid (masonry o grid):
  Card por documento:
    - Icono según tipo (PDF, código, etc.)
    - Nombre + extensión
    - Tamaño, fecha
    - Preview truncado (2 líneas)
    - Badge: chunks count
    - Acciones: view, delete, reindex

Document Detail (Slide-over):
  - Metadata completa
  - Vista previa del contenido
  - Lista de chunks (expandible)
  - Estadísticas de procesamiento

Upload Zone:
  - Drag & drop multi-file
  - Progress por archivo
  - Preview de tipos detectados
  - Validación de formatos
```

---

### 4. Query Interface (Principal)

**Propósito**: Interfaz principal de consulta al sistema

**Componentes**:
```yaml
Chat Interface (estilo ChatGPT/Claude):
  Header:
    - Selector de proyecto
    - Session name (editable)
    - Acciones: clear, export, settings
  
  Messages Area (scrollable):
    - User messages (derecha, primary color)
    - AI responses (izquierda, surface color)
    - Sources citadas (chips clickeables)
    - Confidence indicator (badge)
    - Timestamp relativo
  
  Input Area (sticky bottom):
    - Textarea auto-expandible
    - Botón enviar (primary)
    - Atajos: /macro, /micro, /clear
    - Indicador de proyecto activo

Response Cards:
  - Contenido markdown renderizado
  - Código con syntax highlighting
  - Sources panel (expandible)
    - Lista de chunks usados
    - Relevancia score
    - Link a documento original
  - Actions: copy, regenerate, thumbs up/down

Context Panel (sidebar derecho, colapsable):
  - Session history
  - Contexto de conversación
  - Documentos relevantes sugeridos
```

---

### 5. Processing Logs (Terminal View)

**Propósito**: Monitoreo en tiempo real del procesamiento

**Componentes**:
```yaml
Terminal Component (PrimeVue Terminal):
  - Líneas de log con timestamp
  - Colores por nivel (info, warn, error)
  - Auto-scroll al final
  - Filtros por nivel
  - Search dentro de logs
  - Export a archivo

Log Entry Structure:
  [2024-01-31 10:23:45] [INFO] Documento indexado: api.yaml
  [2024-01-31 10:23:46] [DEBUG] Chunks generados: 12
  [2024-01-31 10:23:47] [INFO] Embeddings completados

Live Indicators:
  - Procesos activos (spinner)
  - Queue de documentos pendientes
  - Estadísticas de throughput

Filters:
  - Nivel: All | Info | Warn | Error
  - Componente: Ingestion | Query | Storage
  - Tiempo: Last 5min | 1h | 24h | All
```

---

### 6. Context Memory Viewer

**Propósito**: Visualización y gestión de la memoria contextual

**Componentes**:
```yaml
Session List (DataTable):
  - Nombre de sesión
  - Proyecto asociado
  - Message count
  - Última actividad
  - Acciones: view, rename, delete

Session Detail (Tabs):
  Tab "Messages":
    - Lista de mensajes (user/assistant)
    - Metadata: tokens, sources, latency
    - Expandible para ver full context
  
  Tab "Context Window":
    - Visualización del contexto actual
    - Tokens usados / disponibles
    - Mensajes que serán incluidos
  
  Tab "Sources History":
    - Documentos más consultados
    - Heatmap de relevancia

Project State Panel:
  - Fase actual del proyecto
  - Objetivos listados
  - Decisiones registradas
  - Constraints activos
  - Blockers (con severity)
  
  Timeline de cambios:
    - Historial de estados
    - Quién hizo qué cambio
    - Diff entre versiones
```

---

### 7. Knowledge Graph (Visualización)

**Propósito**: Visualización de relaciones entre conceptos

**Componentes**:
```yaml
Graph View (D3.js o Cytoscape.js):
  - Nodos: documentos, chunks, conceptos
  - Edges: relaciones semánticas
  - Zoom y pan
  - Filtros por tipo
  - Búsqueda de nodos

Node Types:
  - Documentos (cuadrados)
  - Chunks (círculos)
  - Conceptos (rombos)
  - Relaciones: similitud, referencia, jerarquía

Interactions:
  - Click: ver detalle
  - Hover: preview
  - Double-click: navegar a documento
  - Drag: reorganizar

Sidebar:
  - Lista de nodos filtrables
  - Estadísticas del grafo
  - Export (PNG, JSON)
```

---

## Componentes Reutilizables

### Layout Components

```vue
<!-- AppLayout.vue -->
<template>
  <div class="app-layout">
    <AppHeader />
    <div class="app-body">
      <AppSidebar :items="navigationItems" />
      <main class="app-main">
        <router-view />
      </main>
    </div>
  </div>
</template>
```

### Data Components

```vue
<!-- DocumentCard.vue -->
<template>
  <Card class="document-card">
    <template #header>
      <div class="flex align-items-center gap-2">
        <i :class="iconClass" />
        <span class="font-medium">{{ document.fileName }}</span>
        <Tag :value="document.type" severity="info" />
      </div>
    </template>
    <template #content>
      <p class="text-sm text-secondary">{{ preview }}</p>
      <div class="flex gap-2 mt-2">
        <Badge :value="document.chunkCount" severity="secondary" />
        <span class="text-xs text-muted">{{ formatSize(document.fileSize) }}</span>
      </div>
    </template>
  </Card>
</template>
```

### Feedback Components

```vue
<!-- ProcessingToast.vue -->
<template>
  <Toast position="bottom-right">
    <template #message="{ message }">
      <div class="flex flex-column gap-2">
        <span class="font-medium">{{ message.summary }}</span>
        <ProgressBar :value="message.progress" />
        <span class="text-xs">{{ message.detail }}</span>
      </div>
    </template>
  </Toast>
</template>
```

---

## Stores (Pinia)

### Project Store
```typescript
export const useProjectStore = defineStore('projects', () => {
  const projects = ref<Project[]>([])
  const currentProject = ref<Project | null>(null)
  const loading = ref(false)
  
  const fetchProjects = async () => { ... }
  const createProject = async (data: CreateProjectDTO) => { ... }
  const setCurrentProject = (id: string) => { ... }
  
  return { projects, currentProject, loading, fetchProjects, createProject, setCurrentProject }
})
```

### Document Store
```typescript
export const useDocumentStore = defineStore('documents', () => {
  const documents = ref<Document[]>([])
  const uploadQueue = ref<UploadTask[]>([])
  
  const uploadDocuments = async (files: File[]) => { ... }
  const deleteDocument = async (id: string) => { ... }
  
  return { documents, uploadQueue, uploadDocuments, deleteDocument }
})
```

### Query Store
```typescript
export const useQueryStore = defineStore('queries', () => {
  const messages = ref<Message[]>([])
  const isStreaming = ref(false)
  const currentSession = ref<Session | null>(null)
  
  const sendMessage = async (content: string) => { ... }
  const clearHistory = () => { ... }
  
  return { messages, isStreaming, currentSession, sendMessage, clearHistory }
})
```

### Log Store
```typescript
export const useLogStore = defineStore('logs', () => {
  const logs = ref<LogEntry[]>([])
  const filters = ref<LogFilters>({ level: 'all', component: null })
  
  const subscribeToLogs = () => { ... }
  const applyFilters = () => { ... }
  
  return { logs, filters, subscribeToLogs, applyFilters }
})
```

---

## API Integration

### Composables

```typescript
// useProjects.ts
export function useProjects() {
  return useQuery({
    queryKey: ['projects'],
    queryFn: fetchProjects,
    staleTime: 5 * 60 * 1000, // 5 minutos
  })
}

// useDocuments.ts
export function useDocuments(projectId: Ref<string>) {
  return useQuery({
    queryKey: ['documents', projectId],
    queryFn: () => fetchDocuments(projectId.value),
    enabled: computed(() => !!projectId.value),
  })
}

// useQueryStream.ts
export function useQueryStream() {
  const sendQuery = useMutation({
    mutationFn: sendQueryApi,
    onSuccess: (data) => {
      // Actualizar cache de mensajes
    },
  })
  
  return { sendQuery }
}
```

---

## Rutas

```typescript
const routes = [
  {
    path: '/',
    component: () => import('@/layouts/AppLayout.vue'),
    children: [
      { path: '', name: 'dashboard', component: () => import('@/views/Dashboard.vue') },
      { path: 'projects', name: 'projects', component: () => import('@/views/Projects.vue') },
      { path: 'projects/:id', name: 'project-detail', component: () => import('@/views/ProjectDetail.vue') },
      { path: 'documents', name: 'documents', component: () => import('@/views/Documents.vue') },
      { path: 'query', name: 'query', component: () => import('@/views/Query.vue') },
      { path: 'logs', name: 'logs', component: () => import('@/views/Logs.vue') },
      { path: 'memory', name: 'memory', component: () => import('@/views/Memory.vue') },
      { path: 'graph', name: 'graph', component: () => import('@/views/KnowledgeGraph.vue') },
    ],
  },
  { path: '/login', name: 'login', component: () => import('@/views/Login.vue') },
]
```

---

## Accesibilidad

- **Keyboard navigation**: Tab order lógico, shortcuts (Ctrl+K para búsqueda)
- **Screen readers**: ARIA labels en todos los componentes
- **Color contrast**: Ratio mínimo 4.5:1
- **Focus indicators**: Visibles y claros
- **Reduced motion**: Soporte para `prefers-reduced-motion`

---

## Performance Targets

- **First Contentful Paint**: < 1.5s
- **Time to Interactive**: < 3s
- **Bundle size**: < 500KB (gzipped)
- **Lighthouse score**: > 90 en todas las categorías

---

*Última actualización: 2026-01-31*
*Versión: 1.0*
