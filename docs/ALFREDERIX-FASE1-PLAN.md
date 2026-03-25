# Alfrederix - Fase 1: Extensión Multimedia

> **Objetivo**: Añadir capacidades de procesamiento de audio/video manteniendo 100% compatibilidad con el sistema existente.

## 📋 Información General

- **Fase**: 1 de 3
- **Duración**: 2 semanas (10 días hábiles)
- **Equipo**: 2-3 desarrolladores
- **Modalidad**: Potenciación incremental (no reescritura)

---

## 🎯 Objetivos Específicos

1. ✅ Implementar `AudioProcessor` con Groq Whisper API
2. ✅ Implementar `YouTubeSource` con yt-dlp (descarga local)
3. ✅ Extender `IngestionService` para soportar fuentes multimedia
4. ✅ Crear endpoints API REST para ingestión multimedia
5. ✅ Crear componentes Vue.js para ingestión desde UI
6. ✅ Mantener 100% compatibilidad con sistema existente
7. ✅ Todos los tests existentes deben pasar
8. ✅ Documentación actualizada en memory-bank

---

## 🏗️ Estructura de Trabajo (Git Flow + Documentación)

### Flujo de Desarrollo por Feature

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    FLUJO DE TRABAJO DISCIPLINADO                            │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  1. CREAR FEATURE BRANCH                                                    │
│     git checkout -b feat/fase1/audio-processor                              │
│                                                                             │
│  2. DESARROLLAR (TDD cuando aplique)                                        │
│     ├── Escribir/actualizar tests                                           │
│     ├── Implementar feature                                                 │
│     └── Verificar tests pasan: bun test                                     │
│                                                                             │
│  3. VALIDAR ESCENARIOS                                                      │
│     ├── Ejecutar escenarios de validación                                   │
│     ├── Verificar no-breaking changes                                       │
│     └── Testear manualmente en UI                                           │
│                                                                             │
│  4. ACTUALIZAR DOCUMENTACIÓN                                                │
│     ├── Actualizar memory-bank/                                             │
│     ├── Actualizar PROJECT-TRACKER.md                                       │
│     └── Actualizar CHANGELOG.md                                             │
│                                                                             │
│  5. COMMIT ESTRUCTURADO (Conventional Commits)                              │
│     feat(audio): implement AudioProcessor with Groq Whisper                 │
│     test(audio): add tests for audio processing scenarios                   │
│     docs(memory-bank): update progress and architecture decisions           │
│                                                                             │
│  6. PULL REQUEST + CODE REVIEW                                              │
│     ├── PR a develop                                                        │
│     ├── Revisión de código                                                  │
│     ├── CI/CD pasa (tests, lint, typecheck)                                 │
│     └── Merge a develop                                                     │
│                                                                             │
│  7. ACTUALIZAR MEMORY BANK                                                  │
│     └── Commit de documentación                                             │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Conventional Commits

```
<type>(<scope>): <description>

[optional body]

[optional footer(s)]
```

**Tipos usados**:
- `feat`: Nueva funcionalidad
- `fix`: Corrección de bug
- `test`: Tests nuevos o actualizados
- `docs`: Documentación
- `refactor`: Refactorización de código
- `chore`: Tareas de mantenimiento

**Scopes para esta fase**:
- `audio`: Procesamiento de audio
- `youtube`: Integración YouTube
- `ingestion`: Sistema de ingestión
- `api`: Endpoints REST
- `ui`: Componentes frontend
- `memory-bank`: Documentación

---

## 📁 Estructura de Archivos (Fase 1)

```
robotin-control/
├── src/
│   ├── core/
│   │   ├── ingestion/
│   │   │   ├── ingestion.service.ts          (MODIFICADO)
│   │   │   └── sources/                      (NUEVO)
│   │   │       ├── base.source.ts            (NUEVO - interfaz)
│   │   │       ├── audio.source.ts           (NUEVO)
│   │   │       └── youtube.source.ts         (NUEVO)
│   │   ├── processing/                       (NUEVO)
│   │   │   ├── audio/                        (NUEVO)
│   │   │   │   ├── audio-processor.ts        (NUEVO)
│   │   │   │   ├── groq-transcription.ts     (NUEVO)
│   │   │   │   ├── diarization.ts            (NUEVO - opcional fase 1)
│   │   │   │   └── types.ts                  (NUEVO)
│   │   │   └── index.ts                      (NUEVO)
│   │   └── contracts/                        (EXISTENTE)
│   │       └── ingestion-contracts.ts        (MODIFICADO - nuevas interfaces)
│   ├── api/
│   │   └── routes/
│   │       └── ingestion.ts                  (NUEVO - endpoints multimedia)
│   └── entrypoints/                          (NUEVO - preparación fase 3)
│       ├── api.ts                            (NUEVO)
│       └── monolith.ts                       (NUEVO)
├── web/src/
│   └── components/
│       └── ingestion/                        (NUEVO)
│           ├── YouTubeInput.vue              (NUEVO)
│           ├── AudioUpload.vue               (NUEVO)
│           └── IngestionProgress.vue         (NUEVO)
├── tests/
│   ├── unit/
│   │   ├── core/
│   │   │   ├── processing/
│   │   │   │   └── audio-processor.test.ts   (NUEVO)
│   │   │   └── ingestion/
│   │   │       └── sources.test.ts           (NUEVO)
│   │   └── ...tests existentes               (DEBEN PASAR)
│   └── integration/
│       └── ingestion-multimedia.test.ts      (NUEVO)
├── memory-bank/
│   ├── context.md                            (ACTUALIZAR)
│   ├── progress.md                           (ACTUALIZAR)
│   ├── decisions.md                          (ACTUALIZAR)
│   └── active-features.md                    (NUEVO - fase 1)
└── docs/
    ├── ALFREDERIX-FASE1-PLAN.md              (ESTE ARCHIVO)
    └── CHANGELOG.md                          (ACTUALIZAR)
```

---

## 🧪 Escenarios de Validación

### Escenario 1: Procesamiento de Audio Local

```gherkin
Feature: Procesamiento de archivos de audio

  Scenario: Usuario ingesta un archivo WAV
    Given el usuario tiene un archivo "conferencia.wav"
    When selecciona el archivo en la UI
    And hace clic en "Ingestar"
    Then el sistema debe:
      - Subir el archivo al servidor
      - Enviar a Groq Whisper para transcripción
      - Crear chunks del transcript
      - Generar embeddings
      - Almacenar en base de datos
    And el documento debe aparecer en la lista del proyecto
    And debe poder hacerse queries sobre el contenido

  Scenario: Formato no soportado
    Given el usuario tiene un archivo "audio.wma"
    When intenta ingestarlo
    Then el sistema debe mostrar error "Formato no soportado. Use: WAV, MP3, OGG, M4A"
    And no debe crear documento parcial

  Scenario: Audio muy largo
    Given el usuario tiene un archivo de 5 horas
    When lo ingest
    Then el sistema debe procesarlo por chunks
    And mostrar progreso en tiempo real
    And no debe timeout
```

### Escenario 2: YouTube

```gherkin
Feature: Ingestión desde YouTube

  Scenario: Usuario ingesta video de YouTube
    Given el usuario proporciona URL "https://youtube.com/watch?v=abc123"
    When hace clic en "Ingestar"
    Then el sistema debe:
      - Descargar audio con yt-dlp (local)
      - Extraer metadatos (título, descripción, autor)
      - Transcribir con Groq Whisper
      - Almacenar transcript como documento
      - Guardar metadatos del video
    And el documento debe tener el título del video
    And debe incluir el nombre del canal como metadata

  Scenario: URL de YouTube inválida
    Given el usuario proporciona URL "https://youtube.com/invalid"
    When intenta ingestar
    Then el sistema debe mostrar error "No se pudo descargar el video"
    And registrar el error en logs

  Scenario: Video privado o eliminado
    Given el usuario proporciona URL de video privado
    When intenta ingestar
    Then el sistema debe mostrar error "Video no disponible"
    And sugerir verificar la URL
```

### Escenario 3: No-Breaking Changes

```gherkin
Feature: Compatibilidad con sistema existente

  Scenario: Procesamiento de documentos de texto existente
    Given el sistema tiene documentos TXT, PDF, MD existentes
    When se ejecutan queries sobre ellos
    Then deben funcionar exactamente igual que antes
    And los tests unitarios existentes deben pasar

  Scenario: API REST existente
    Given clientes consumen la API actual
    When hacen requests a /api/projects, /api/query
    Then deben recibir respuestas idénticas a antes
    And los códigos de estado deben ser los mismos

  Scenario: CLI existente
    Given usuario usa "robotin query 'pregunta'"
    When ejecuta el comando
    Then debe funcionar sin cambios
    And debe usar el mismo formato de salida
```

---

## 🧪 Tests Automatizados

### Tests Unitarios (Nuevos)

```typescript
// tests/unit/core/processing/audio-processor.test.ts
describe('AudioProcessor', () => {
  describe('transcribe', () => {
    it('should transcribe WAV file using Groq', async () => {
      // Mock Groq API
      // Verificar que devuelve transcript correcto
    });

    it('should handle API errors gracefully', async () => {
      // Simular error de Groq
      // Verificar que lanza error con mensaje útil
    });

    it('should support Spanish language detection', async () => {
      // Audio en español
      // Verificar que detecta idioma correctamente
    });
  });
});

// tests/unit/core/ingestion/sources.test.ts
describe('Ingestion Sources', () => {
  describe('YouTubeSource', () => {
    it('should extract audio from YouTube URL', async () => {
      // Mock yt-dlp
      // Verificar que extrae audio correctamente
    });

    it('should extract video metadata', async () => {
      // Verificar que obtiene título, descripción, etc.
    });
  });

  describe('AudioSource', () => {
    it('should process local audio file', async () => {
      // Verificar pipeline completo
    });

    it('should validate supported formats', async () => {
      // Verificar que rechaza formatos no soportados
    });
  });
});
```

### Tests de Integración

```typescript
// tests/integration/ingestion-multimedia.test.ts
describe('Ingestion Multimedia Integration', () => {
  it('should ingest YouTube video end-to-end', async () => {
    // Test completo: URL → descarga → transcripción → chunks → embeddings → DB
  });

  it('should query transcribed content', async () => {
    // Ingestar audio
    // Hacer query
    // Verificar que recupera contenido correcto
  });
});
```

### Tests de Regresión (Existen, deben pasar)

```bash
# Todos estos deben pasar sin modificaciones
bun test tests/unit
bun test tests/integration
bun run typecheck
bun run lint
```

---

## ✅ Checklist de Calidad (Por Feature)

### Antes de Commit

- [ ] Código sigue principios SOLID
- [ ] Nuevos tests unitarios pasan
- [ ] Tests de integración pasan
- [ ] Tests de regresión pasan (`bun test`)
- [ ] TypeScript sin errores (`bun run typecheck`)
- [ ] Linting sin errores (`bun run lint`)
- [ ] No hay console.log de debug
- [ ] Manejo de errores implementado
- [ ] Logging apropiado con niveles

### Antes de PR

- [ ] Feature funciona en entorno local
- [ ] Escenarios de validación ejecutados
- [ ] No-breaking changes verificados
- [ ] Documentación actualizada (memory-bank)
- [ ] CHANGELOG.md actualizado
- [ ] Commits siguen Conventional Commits
- [ ] PR tiene descripción clara

### Después de Merge

- [ ] Actualizar memory-bank/progress.md
- [ ] Actualizar memory-bank/context.md si cambia arquitectura
- [ ] Actualizar memory-bank/decisions.md con decisiones técnicas
- [ ] Notificar al equipo

---

## 📚 Documentación en Memory Bank

### Archivos a Mantener Actualizados

```
memory-bank/
├── active-features.md          # Qué se está construyendo AHORA
├── context.md                  # Contexto del proyecto y arquitectura
├── decisions.md               # Decisiones técnicas y su justificación
├── progress.md                # Estado de avance por fase
├── system-patterns.md         # Patrones y convenciones del sistema
└── tech-spec.md              # Especificaciones técnicas
```

### Formato de Actualización

Cada vez que se completa una feature:

```markdown
<!-- memory-bank/active-features.md -->
## Fase 1: Extensión Multimedia

### En Progreso
- [ ] AudioProcessor con Groq Whisper (Estimado: 3 días)

### Completado
- [x] Setup de estructura de trabajo
- [x] Documentación de plan de fase 1

### Próximo
- [ ] YouTubeSource con yt-dlp
```

---

## 📅 Cronograma Detallado

### Semana 1: Audio Processing

| Día | Tarea | Responsable | Entregable |
|-----|-------|-------------|------------|
| 1 | Setup estructura de trabajo | Tech Lead | Plan documentado, repos configurados |
| 1-2 | Implementar `AudioProcessor` | Dev 1 | `audio-processor.ts`, tests unitarios |
| 2 | Integrar Groq Whisper API | Dev 1 | Transcripción funcional |
| 3 | Implementar `AudioSource` | Dev 2 | `audio.source.ts`, validación de formatos |
| 3-4 | Extender `IngestionService` | Dev 2 | Soporte multimedia, tests integración |
| 5 | Componente `AudioUpload.vue` | Dev 3 | UI funcional, validaciones |
| 5 | Testing y documentación | Todos | PR a develop, memory-bank actualizado |

### Semana 2: YouTube + API

| Día | Tarea | Responsable | Entregable |
|-----|-------|-------------|------------|
| 6 | Implementar `YouTubeSource` | Dev 1 | `youtube.source.ts`, yt-dlp integration |
| 6-7 | Descarga y extracción de metadatos | Dev 1 | Descarga local, extracción de info |
| 7-8 | Endpoints API REST | Dev 2 | `/api/ingest/youtube`, `/api/ingest/audio` |
| 8-9 | Componente `YouTubeInput.vue` | Dev 3 | UI con progreso, manejo de errores |
| 9 | Testing integración end-to-end | Todos | Escenarios de validación |
| 10 | Validación no-breaking changes | Todos | Todos los tests pasan |
| 10 | Documentación y cierre | Tech Lead | Memory-bank, CHANGELOG, review |

---

## 🚀 Comando de Inicio

Para comenzar la Fase 1, ejecutar:

```bash
# 1. Crear branch de fase
git checkout -b feat/fase1/extension-multimedia
git push -u origin feat/fase1/extension-multimedia

# 2. Crear feature branch para primera tarea
git checkout -b feat/fase1/audio-processor
git push -u origin feat/fase1/audio-processor

# 3. Inicializar memory-bank para fase 1
mkdir -p memory-bank
echo "# Fase 1: Extensión Multimedia

## Estado: En Progreso

### Inicio: $(date +%Y-%m-%d)
### Estimado: 2 semanas

## Features

### En Progreso
- [ ] AudioProcessor con Groq Whisper

### Completado
- [x] Plan de Fase 1

## Notas
" > memory-bank/active-features.md

# 4. Commit inicial
git add .
git commit -m "docs(memory-bank): initialize phase 1 multimedia extension plan"

# 5. Comenzar desarrollo
echo "¡Listo para comenzar Fase 1!"
```

---

## 📊 Métricas de Éxito

### Técnicas
- [ ] Cobertura de tests > 80% para código nuevo
- [ ] Todos los tests existentes pasan
- [ ] Tiempo de procesamiento < 2x duración del audio
- [ ] Zero breaking changes en API existente

### Funcionales
- [ ] Procesamiento de WAV, MP3, OGG, M4A funciona
- [ ] YouTube funciona con URLs válidas
- [ ] Errores se manejan gracefulmente
- [ ] UI muestra progreso en tiempo real

### Documentación
- [ ] Memory-bank actualizado daily
- [ ] CHANGELOG.md actualizado por feature
- [ ] Código documentado con JSDoc

---

**Estado**: 🟡 Listo para iniciar
**Próximo Paso**: Crear branches y comenzar implementación de `AudioProcessor`
