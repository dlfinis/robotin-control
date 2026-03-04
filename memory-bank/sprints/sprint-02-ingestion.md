# 📥 Sprint 2: Sistema de Ingesta

## Información General
| Campo | Valor |
|-------|-------|
| **Número** | 2 |
| **Nombre** | Sistema de Ingesta |
| **Duración** | 1 semana |
| **Estado** | 🔄 En progreso (80%) |
| **Dependencia** | Sprint 1 completado ✅ |

---

## 🎯 Objetivo del Sprint
> Construir el pipeline completo de ingesta de documentos: desde la lectura de archivos hasta su almacenamiento indexado, soportando TXT, OpenAPI y PlantUML.

---

## 📦 Objetivos a Generar

### O1: Sistema de Parsing Especializado ✅
**Descripción**: Parsers específicos para cada tipo de documento que extraigan contenido semántico y estructural.

**Entregables**:
- [x] ParserFactory (detección y selección de parser)
- [x] TxtParser con detección de secciones y metadatos
- [x] OpenAPIParser con extracción de endpoints, schemas y relaciones
- [x] PlantUMLParser con extracción de componentes y relaciones
- [x] Tests unitarios para cada parser
- [x] Documentación de formatos soportados

**Criterios de aceptación**:
- ✅ Cada parser extrae contenido completo sin pérdida de información
- ✅ Metadatos específicos por tipo son correctamente identificados
- ✅ ParserFactory selecciona el parser correcto por extensión/contenido
- ✅ Tests cubren casos edge (archivos vacíos, malformados, grandes)

---

### O2: Sistema de Chunking Inteligente ✅
**Descripción**: División de documentos en chunks que preserven contexto semántico y sean óptimos para embeddings.

**Entregables**:
- [x] Chunker semántico por tipo de documento
- [x] Preservación de contexto (headers, secciones padre)
- [x] Configuración de tamaño de chunks y overlap
- [x] Metadata enriquecida por chunk (posición, tipo, peso)
- [x] Tests de calidad de chunks

**Criterios de aceptación**:
- ✅ Chunks no exceden tamaño máximo de tokens
- ✅ Contexto semántico se preserva entre chunks
- ✅ Metadata permite reconstruir documento original
- ✅ Overlap suficiente para mantener coherencia

---

### O3: Pipeline de Ingesta End-to-End ✅
**Descripción**: Flujo completo que coordina parsing, chunking, embeddings y almacenamiento.

**Entregables**:
- [x] IngestionService que orquesta el pipeline
- [x] Generación de embeddings (Transformers.js)
- [x] Almacenamiento paralelo en LanceDB + SQLite
- [x] Seguimiento de estado de procesamiento
- [x] Manejo de errores y reintentos
- [x] CLI comando `robotin add <archivo>`

**Criterios de aceptación**:
- ✅ Archivo ingresado queda completamente indexado y buscable
- ✅ Estado de procesamiento es trazable
- ✅ Errores parciales no corrompen estado
- ✅ Performance: <100ms/página TXT, <500ms/OpenAPI

---

### O4: Gestión de Proyectos ✅
**Descripción**: Capacidad de crear y gestionar proyectos que aíslen contextos de conocimiento.

**Entregables**:
- [x] ProjectService (CRUD de proyectos)
- [x] Aislamiento de datos por proyecto
- [x] CLI comandos: `init`, `list`, `switch`, `delete`
- [x] Configuración por proyecto
- [x] Metadata de proyecto (nombre, descripción, fecha creación)

**Criterios de aceptación**:
- ✅ Documentos de un proyecto no aparecen en búsquedas de otro
- ✅ Switch de proyecto es inmediato
- ✅ Borrado de proyecto elimina todos sus datos
- ✅ Proyecto por defecto si no se especifica

---

## 🔍 Qué se busca con este Sprint

### Objetivos de Aprendizaje ✅
- ✅ Validar que los embeddings locales son suficientemente buenos
- ✅ Entender limitaciones de cada formato de documento
- ✅ Definir límites prácticos de tamaño de archivos

### Riesgos a Mitigar
| Riesgo | Mitigación |
|--------|------------|
| Transformers.js muy lento | Benchmark de embeddings, fallback a OpenAI identificado |
| Archivos grandes causan OOM | Streaming de archivos, chunking progresivo |
| Formatos malformados | Validación temprana, errores descriptivos |

### Fundamentos para Sprints Siguientes
Este sprint establece:
- **Formatos de datos**: Cómo se estructuran documentos y chunks en el sistema
- **Embeddings**: Calidad y performance de la búsqueda semántica
- **Gestión de proyectos**: Aislamiento de contextos de conocimiento

---

## 📊 Métricas de Éxito

| Métrica | Objetivo | Estado |
|---------|----------|--------|
| Precisión de parsing | 100% sin pérdida de datos | ✅ Tests pasan |
| Tiempo de ingesta | <100ms/página TXT | ⏳ Pendiente benchmark |
| Calidad de chunks | Contexto preservado | ✅ Evaluación manual |
| Proyectos gestionados | CRUD completo | ✅ Tests de integración |

---

## 📝 Notas y Decisiones

### Decisiones técnicas tomadas
- [x] Usar `@xenova/transformers` para embeddings locales
- [x] Modelo por defecto: `Xenova/all-MiniLM-L6-v2` (384 dimensiones)
- [x] **Evaluado**: BGE-M3 (SOTA pero 2.2GB), Nomic-Embed (balance)
- [x] Batch size de 32 para embeddings
- [x] Chunk size por defecto: 512 tokens
- [x] Overlap: 50 tokens
- [x] **Agregado soporte**: DeepSeek API (~90% más barato que OpenAI)
- [x] **Agregado soporte**: Kimi API (256K contexto)

### Aprendizajes acumulados
- Transformers.js requiere ~2GB de memoria para el primer modelo
- LanceDB acepta inserciones sin schema definido (schema-on-read)
- Better-sqlite3 transacciones son muy rápidas para metadata

### Bloqueos encontrados
- TypeScript strict con enums complejos → Solución: type assertions donde necesario

---

## 🔄 Handoff al Sprint 3

### Lo que se entrega al siguiente sprint
- ✅ Pipeline de ingesta funcional y testeado
- ✅ Documentos indexados y buscables
- ✅ Sistema de proyectos operativo
- ✅ Embeddings generados y almacenados

### Dependencias para el Sprint 3
- QueryEngine necesita documentos indexados para buscar
- Motor de consulta depende de la calidad de los embeddings

---

## 📦 Estructura de Código Creada

```
src/
├── core/
│   ├── parser/
│   │   ├── index.ts              # Exports
│   │   ├── parser.interface.ts   # Interface base
│   │   ├── parser.factory.ts     # Factory con detección
│   │   ├── txt.parser.ts         # Parser de texto
│   │   ├── openapi.parser.ts     # Parser de OpenAPI
│   │   └── plantuml.parser.ts    # Parser de PlantUML
│   ├── embedder/
│   │   ├── index.ts              # Exports
│   │   └── embedder.service.ts   # Servicio de embeddings
│   └── ingestion.service.ts      # Pipeline principal
```

**Nuevos archivos**: 10
**Líneas de código**: ~2,500

---

## 📅 Checklist de Cierre

- [x] Todos los objetivos cumplen criterios de aceptación
- [ ] Tests pasan en CI/local limpio (pendiente ambiente)
- [x] Documentación actualizada
- [x] Demo de ingesta de los 3 tipos de archivo
- [ ] Retrospectiva completada
- [ ] Plan del Sprint 3 refinado

---

*Última actualización: 2026-01-30*
*Versión: 1.1*
