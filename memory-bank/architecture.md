# 🏗️ Arquitectura: Robotin Control

## Visión Arquitectónica

Sistema de conocimiento contextualizado con arquitectura por capas que separa claramente la ingesta, almacenamiento, procesamiento y presentación.

```
┌─────────────────────────────────────────────────────────┐
│                   CAPA DE PRESENTACIÓN                   │
│         (Web App / API REST / CLI / Plugins)            │
├─────────────────────────────────────────────────────────┤
│                   CAPA DE ORQUESTACIÓN                   │
│     (Gestión de Sesiones / Control de Flujo / Auth)     │
├─────────────────────────────────────────────────────────┤
│                    CAPA DE SERVICIOS                     │
│  ┌──────────┬──────────┬──────────┬──────────────────┐ │
│  │ Motor de │ Gestión  │ Servicio │ Servicio de      │ │
│  │ Consulta │ Memoria  │ Ingesta  │ Retroalimentación│ │
│  └──────────┴──────────┴──────────┴──────────────────┘ │
├─────────────────────────────────────────────────────────┤
│                    CAPA DE DOMINIO                       │
│  (Grafo de Conocimiento / Memoria Contextual / Índices) │
├─────────────────────────────────────────────────────────┤
│                 CAPA DE PERSISTENCIA                     │
│  (Graph DB / Vector DB / Document Store / Cache)        │
└─────────────────────────────────────────────────────────┘
```

## Stack Tecnológico MVP

```yaml
Core:
  Runtime: Bun (3x más rápido que Node.js)
  Language: TypeScript 5.3 con strict mode
  Framework: Elysia (API REST)

Storage:
  Vectors: LanceDB (embebido, 100x más rápido que ChromaDB)
  Metadata: SQLite con better-sqlite3 (síncrono, más rápido)
  Cache: Keyv con SQLite adapter

Processing:
  LLM: LM Studio local + OpenAI fallback
  Embeddings: Transformers.js (local) o OpenAI
  Parsing: Unified (txt) + yaml + @plantuml/parser

CLI:
  Framework: Cliffy (Deno/Bun optimizado)
  Display: Chalk + Ora (minimal overhead)

Frontend:
  Framework: React + Vite
  UI Components: (por definir)
```

## Componentes Principales

### 1. Ingesta y Preparación del Conocimiento
**Responsabilidad**: Transformar fuentes heterogéneas en unidades de conocimiento estructuradas.

**Fuentes admitidas (MVP)**:
- Documentos de texto (.txt)
- Especificaciones OpenAPI (.yaml, .json)
- Diagramas PlantUML (.puml)

**Procesamiento**:
- Normalización a bloques de texto con metadatos
- Extracción de entidades y relaciones
- Indexación híbrida (vectorial + estructurada)

### 2. Base de Conocimiento del Proyecto
**Estructura**: Grafo de conocimiento contextual

**Nodos**:
- Concepto {id, nombre, tipo, grado_conocimiento, estado}
- Decisión {id, descripción, fecha, autor, estado}
- Artefacto {id, tipo, ubicación, versión}
- Actor {id, nombre, rol, permisos}

**Relaciones**:
- DEFINE {fecha, fuente}
- DEPENDE_DE {tipo_dependencia, criticidad}
- REEMPLAZA {fecha, razón}
- CONTRADICE {nivel_conflicto, resolución}

### 3. Memoria Contextual Activa
**Definición**: Modelo persistente del estado actual del proyecto.

**Contenido**:
- Objetivos activos
- Supuestos vigentes
- Decisiones bloqueantes
- Restricciones (normativas, presupuestarias, técnicas)
- Fase del proyecto
- Actores y roles

**Gestión**:
- Actualización explícita por usuario
- Actualización asistida con confirmación
- Versionado con snapshots auditados
- Persistencia por proyecto

### 4. Motor de Consulta Controlado
**Objetivo**: Generar respuestas fundamentadas, trazables y no alucinadas.

**Flujo**:
1. Análisis de intención
2. Recuperación guiada (filtrado por contexto, ordenado por grado)
3. Detección de contradicciones
4. Construcción de respuesta determinista
5. Post-procesamiento con fuentes citadas

## Principios Fundamentales

| Principio | Descripción |
|-----------|-------------|
| **Conocimiento externo** | El LLM no almacena conocimiento; solo razona sobre fuentes externas |
| **Contexto persistente** | Cada proyecto tiene un "estado cognitivo" que persiste entre sesiones |
| **Determinismo controlado** | El flujo de consulta es reproducible y trazable |
| **Grado de conocimiento** | Cada fuente tiene calificación de autoridad, actualidad y validez |
| **Honestidad epistémica** | El sistema declara cuándo no sabe, cuándo infiere y cuándo hay conflicto |
| **Logging Estratégico** | Trazabilidad completa sin saturación: errores, decisiones clave, métricas |

## Logging y Observabilidad

### Filosofía de Logging
> **Ni escuetos ni saturados**: Log suficiente para trazar errores y entender decisiones, sin ruido innecesario.

### Niveles de Log

| Nivel | Uso | Ejemplos |
|-------|-----|----------|
| **ERROR** | Fallos que impiden funcionamiento | Excepciones no manejadas, fallos de API, errores de BD |
| **WARN** | Situaciones anómalas recuperables | Fallback activado, caché miss, rate limit |
| **INFO** | Eventos importantes del sistema | Inicio/parada, carga de proyectos, decisiones de modo |
| **DEBUG** | Detalles para desarrollo | Parámetros de funciones, resultados intermedios |

### Qué Loggear (Obligatorio)

**Siempre:**
- Errores con contexto completo (stack trace, parámetros)
- Cambios de estado del sistema (modo conversación, coverage)
- Decisiones arquitectónicas (por qué se eligió general vs project_knowledge)
- Métricas de performance (tiempo de respuesta, chunks encontrados)

**En Desarrollo (DEBUG):**
- Entrada/salida de funciones críticas
- Resultados de búsqueda (top 3 chunks con scores)
- Prompts enviados al LLM (truncados si son largos)

**Nunca:**
- Datos sensibles (API keys, contenido privado)
- Logs en bucles sin throttling
- Información redundante (mismo log en cada iteración)

### Formato de Log
```
[TIMESTAMP] [LEVEL] [COMPONENT] mensaje {contexto_json}
```

Ejemplo:
```
[2026-02-23T16:45:12.123Z] [INFO] [QueryEngine] Mode decision {mode: "project_knowledge", coverage: "high", chunks: 5, relevance: 0.82}
[2026-02-23T16:45:12.456Z] [DEBUG] [EmbeddingService] Search completed {query: "qué es vender", topChunk: "vender es ayudar a comprar", similarity: 0.78}
[2026-02-23T16:45:13.789Z] [ERROR] [LLMProvider] DeepSeek API failed {status: 429, retryAfter: 60}
```

## Decisiones Arquitectónicas Clave

1. **Bun sobre Node.js**: 3x más rápido, TypeScript nativo, mejor manejo de memoria
2. **LanceDB sobre ChromaDB**: 100x más rápido, embebido, menor footprint
3. **Better-sqlite3 sobre Prisma**: Síncrono, 2x más rápido, sin overhead ORM
4. **Transformers.js sobre llamadas API**: Embeddings locales, sin latencia red
5. **Arquitectura modular**: Componentes independientes que pueden evolucionar separadamente

## Diagrama de Flujo: Consulta

```
Usuario → Pregunta → [Análisis Intención]
                            ↓
                    [Recuperación Guiada]
                            ↓
                    ┌───────────────┐
                    │ Filtro por:   │
                    │ - Contexto    │
                    │ - Proyecto    │
                    │ - Grado       │
                    └───────┬───────┘
                            ↓
                    [Detección Conflictos]
                            ↓
                    [Construcción Respuesta]
                            ↓
                    [Post-procesamiento]
                            ↓
                    Respuesta Trazable
```

## Métricas de Performance Objetivo

| Métrica | Objetivo MVP |
|---------|--------------|
| Ingesta TXT | <100ms/página |
| Ingesta OpenAPI | <500ms/archivo |
| Query Simple | <500ms |
| Query Compleja | <2s |
| Memory Usage | <512MB |
| Startup Time | <1s |

---
*Última actualización: 2026-02-23*
*Versión de arquitectura: 1.1 - Agregado Logging Estratégico y Embeddings Semánticos*
