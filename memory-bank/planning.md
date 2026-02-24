# 📋 Planificación: Robotin Control MVP

## Roadmap de Sprints

| Sprint | Nombre | Duración | Estado | Objetivo Principal |
|--------|--------|----------|--------|-------------------|
| [1](./sprints/sprint-01-fundacion.md) | 🏗️ Fundación | 1 semana | ✅ Completado | Base técnica y almacenamiento |
| [2](./sprints/sprint-02-ingestion.md) | 📥 Sistema de Ingesta | 1 semana | ✅ Completado | Pipeline de documentos (10+ formatos) |
| [3](./sprints/sprint-03-query.md) | 🔍 Motor de Consulta | 1 semana | ✅ Completado | Búsqueda y respuestas deterministas |
| [4](./sprints/sprint-04-contexto.md) | 🧠 Memoria Contextual | 1 semana | ✅ Completado | Sesiones, estado y navegación macro/micro |
| [5](./sprints/sprint-05-web.md) | 🌐 Interfaz Web | 2 semanas | ✅ Completado | Vue.js + PrimeVue dashboard |
| [6](./sprints/sprint-06-hybrid-strategy.md) | 🧠 Estrategia Híbrida | 1 semana | ✅ Completado | Filtrado de conocimiento y respuesta híbrida |

**Duración Total**: **7 semanas** (1.75 meses) ✅ **COMPLETADO**

**Nota**: Todos los sprints completados. Commit final: `7f5d1ac`

---

## Estado Final del MVP

✅ **FUNCIONALIDADES COMPLETADAS**:
- Sistema de ingesta de documentos (TXT, MD, JSON)
- Motor de consulta con RAG y estrategia híbrida 70/30
- Memoria contextual por sesión
- Interfaz web completa (Vue.js + PrimeVue)
- Knowledge Graph con filtrado de relevancia
- Visualización de grafo de conocimiento
- Settings y configuración funcional

📦 **RELEASE LISTO PARA PRUEBAS**

---

## Resumen por Sprint

### Sprint 1: Fundación
> Establecer la base técnica: proyecto configurado, herramientas instaladas, y capa de almacenamiento funcional.

**Objetivos**:
- O1: Proyecto Configurado y Funcional
- O2: Capa de Almacenamiento Implementada
- O3: Utilidades y Herramientas Base

**Entregable**: Storage layer completo y testeado

---

### Sprint 2: Sistema de Ingesta
> Construir el pipeline completo de ingesta de documentos: parsing, chunking, embeddings y almacenamiento.

**Objetivos**:
- O1: Sistema de Parsing Especializado (TXT, OpenAPI, PlantUML)
- O2: Sistema de Chunking Inteligente
- O3: Pipeline de Ingesta End-to-End
- O4: Gestión de Proyectos

**Entregable**: Pipeline de ingesta funcional para los 3 tipos de archivo

---

### Sprint 3: Motor de Consulta
> Construir motor de consulta determinista que recupere información y responda sin alucinar.

**Objetivos**:
- O1: Sistema de Recuperación Vectorial
- O2: Construcción de Prompts Deterministas
- O3: Integración con LLM y Post-procesamiento
- O4: CLI de Consulta Interactiva

**Entregable**: Motor de consulta determinista con trazabilidad

---

### Sprint 4: Memoria Contextual
> Implementar memoria de sesión y contexto de proyecto para conversaciones coherentes.

**Objetivos**:
- O1: Sistema de Sesiones Conversacionales
- O2: Estado del Proyecto Persistente
- O3: Navegación Macro/Micro
- O4: Detección de Vacíos de Información

**Entregable**: Sistema con memoria contextual y navegación inteligente

---

### Sprint 5: Interfaz Web (Vue.js + PrimeVue)
> Construir interfaz web moderna y profesional con Vue.js 3, PrimeVue y Pinia.

**Stack Tecnológico**:
- **Framework**: Vue.js 3.4+ (Composition API)
- **UI Library**: PrimeVue 3.49+ (80+ componentes enterprise)
- **State**: Pinia 2.1+ (stores modulares)
- **Data**: Vue Query 5.0+ (caching, background updates)
- **Build**: Vite 5.0+ (HMR, optimización)
- **Theme**: Aura (default) con dark/light mode

**Objetivos**:
- O1: **Setup y Estructura Base**
  - Scaffold de proyecto Vue.js con Vite
  - Configuración de PrimeVue con tema Aura
  - Estructura de carpetas (views, components, stores, composables)
  - Layout base con sidebar navegable
  
- O2: **Dashboard y Gestión de Proyectos**
  - Vista Dashboard con stats cards (proyectos, documentos, chunks)
  - Project Manager: listado, creación, edición de proyectos
  - Selector de proyecto activo (global)
  - Vista de estado del proyecto (fase, decisiones, blockers)
  
- O3: **Document Explorer**
  - Grid/List view de documentos con filtros
  - Upload zone con drag & drop
  - Preview de documentos
  - Metadata y estadísticas por documento
  
- O4: **Query Interface (Chat)**
  - Chat interface estilo Claude/ChatGPT
  - Messages con markdown rendering
  - Sources panel (chunks citados)
  - Context sidebar (session history)
  - Input con atajos (/macro, /micro)
  
- O5: **Processing Logs (Terminal View)**
  - Terminal component con logs en tiempo real
  - Filtros por nivel (info, warn, error)
  - Auto-scroll y pausa
  - Visualización de procesos activos
  
- O6: **Context Memory Viewer**
  - Lista de sesiones de conversación
  - Vista de context window (tokens usados)
  - Project state timeline (decisiones, cambios)
  - Heatmap de documentos más consultados

**Entregable**: Web app funcional con:
- Dashboard completo
- Gestión de proyectos y documentos
- Chat interface con contexto
- Logs en tiempo real
- Visualización de memoria
- Tema profesional (Aura) con dark mode

---

### Sprint 6: Visualización y Polish
> Completar MVP con visualización de grafo, pulir UX y preparar para release.

**Objetivos**:
- O1: Visualización de Grafo de Conocimiento
- O2: Polish de UX y Performance
- O3: Documentación y Onboarding
- O4: Preparación para Release

**Entregable**: MVP completo listo para uso real

---

## Flujo de Dependencias

```
Sprint 1: Fundación
    ↓ (StorageService)
Sprint 2: Ingesta
    ↓ (Documentos indexados)
Sprint 3: Query Engine
    ↓ (Motor de consulta)
Sprint 4: Contexto
    ↓ (API completa)
Sprint 5: Web Interface
    ↓ (UI funcional)
Sprint 6: Visualización + Release
```

---

## Hitos Críticos

| Hito | Sprint | Criterio de Éxito |
|------|--------|-------------------|
| **Storage Ready** | 1 | Tests de storage pasan, <50ms latencia |
| **Ingesta Funcional** | 2 | Los 3 parsers procesan archivos correctamente |
| **Query Determinista** | 3 | 0% alucinación, 100% trazabilidad |
| **Memoria Activa** | 4 | Contexto persistente entre sesiones |
| **Web Usable** | 5 | Paridad CLI, <3s carga inicial |
| **MVP Release** | 6 | Instalación <10min, 0 bugs críticos |

---

## Métricas de Éxito del MVP

### Técnicas
- Precisión respuestas: >95%
- Latencia P95: <2s
- Cero alucinaciones en respuestas
- Determinismo: 100% reproducibilidad

### De Proceso
- Documentos procesados sin error: 100%
- Cobertura de tests: >80%
- Tiempo de ingesta: <100ms/página

### De Negocio
- Tiempo de onboarding: <10 minutos
- Usuarios completan primera consulta: >80%

---

## Gestión de Sprints

### Al inicio de cada sprint
1. Revisar y refinar objetivos basado en aprendizajes previos
2. Confirmar dependencias del sprint anterior resueltas
3. Asignar responsables por objetivo
4. Establecer fechas de check-in intermedios

### Durante el sprint
- Actualizar archivo del sprint con aprendizajes y bloqueos
- Documentar decisiones técnicas en `context.md`
- Mantener checklist de objetivos actualizado

### Al final de cada sprint
1. Demo de objetivos cumplidos
2. Retrospectiva (qué funcionó, qué no, aprendizajes)
3. Actualizar documentación técnica
4. Preparar handoff al siguiente sprint

---

## Archivos de Contexto

| Archivo | Propósito |
|---------|-----------|
| [brief.md](./brief.md) | Visión general del proyecto |
| [architecture.md](./architecture.md) | Arquitectura técnica |
| [context.md](./context.md) | Estado actual, supuestos, decisiones |
| [planning.md](./planning.md) | Este archivo - roadmap de sprints |
| `sprints/sprint-XX-*.md` | Detalle de cada sprint |

---

*Última actualización: 2026-01-30*
*Versión de planificación: 2.0*
