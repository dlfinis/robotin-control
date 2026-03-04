# 🏛️ Memory Bank - Robotin Control

> "La memoria del proyecto, persistente entre sesiones e iteraciones."

## ¿Qué es el Memory Bank?

El Memory Bank es el sistema de documentación viva de Robotin Control. Su propósito es:

1. **Mantener contexto** entre sesiones de desarrollo
2. **Reducir alucinación** al proporcionar información estructurada
3. **Alinear al equipo** (humano y asistente) sobre el estado del proyecto
4. **Documentar decisiones** y su razonamiento

## Estructura

```
memory-bank/
├── README.md              # Este archivo - guía del memory bank
├── brief.md               # Resumen ejecutivo del proyecto
├── architecture.md        # Arquitectura técnica de alto nivel
├── context.md             # Estado actual, supuestos, decisiones
├── planning.md            # Roadmap y planificación de sprints
├── sprints/               # Planificación detallada por sprint
│   ├── README.md
│   ├── sprint-01-fundacion.md
│   ├── sprint-02-ingestion.md
│   ├── sprint-03-query.md
│   ├── sprint-04-contexto.md
│   ├── sprint-05-web.md
│   ├── sprint-06-visualizacion.md
│   ├── sprint-07-mejoras.md
│   ├── sprint-08-tooling.md
│   ├── sprint-09-runtime-settings.md
│   ├── sprint-10-knowledge-system.md
│   └── sprint-11-integration.md  ← ACTUAL
└── technical-specs/       # Especificaciones técnicas detalladas
    ├── README.md
    ├── tech-stack.md      # Stack tecnológico
    ├── data-models.md     # Modelos de datos
    ├── api-contract.md    # Contrato de API
    └── cli-spec.md        # Especificación CLI
```

## Flujo de Trabajo

### Al inicio de cada sesión
1. Leer `brief.md` para recordar el propósito
2. Revisar `context.md` para entender estado actual
3. Verificar `planning.md` para saber dónde estamos

### Durante el desarrollo
1. Actualizar archivos de sprint con progreso
2. Documentar decisiones en `context.md`
3. Refinar especificaciones técnicas si cambian

### Al finalizar un sprint
1. Completar retrospectiva en archivo del sprint
2. Actualizar `context.md` con aprendizajes
3. Preparar handoff al siguiente sprint

## Convenciones

### Estados de documentos
- 🟢 **Actualizado**: Refleja el estado actual
- 🟡 **En progreso**: Se está actualizando
- 🔴 **Desactualizado**: Necesita revisión

### Estados de sprints
- 📋 No iniciado
- 🔄 En progreso
- ✅ Completado
- ⏸️ Pausado

### Fechas
- Todas las fechas en ISO 8601: `YYYY-MM-DD`
- Timezone: UTC o local consistente

## Principios

1. **Una fuente de verdad**: Cada pieza de información vive en un solo lugar
2. **Actualización continua**: Los documentos se actualizan, no se duplican
3. **Trazabilidad**: Cada decisión tiene contexto y justificación
4. **Accesibilidad**: Estructura clara, fácil de navegar

## Nota sobre el Stack Tecnológico

El proyecto utiliza:
- **Bun** como runtime (reemplaza Node.js)
- **LM Studio** para LLM local (reemplaza Ollama)
- **TypeScript** con modo estricto
- **LanceDB** para vectores
- **SQLite** para metadatos

---

*El Memory Bank es un organismo vivo. Mantenlo alimentado con información actualizada.*
