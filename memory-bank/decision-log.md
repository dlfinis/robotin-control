# Registro de Decisiones del Proyecto

## 2026-03-05: Semantic Code Parser Implementation

### Contexto
Se requería implementar análisis semántico de código para extraer entidades (funciones, clases, métodos), detectar patrones de negocio, y calcular métricas de complejidad. La primera implementación usó Tree-sitter con WebAssembly, pero tuvo problemas de compatibilidad con Bun.

### Decisiones

#### 1. Tecnología de Parsing: Babel Parser
- **Decisión**: Usar `@babel/parser` para JavaScript/TypeScript
- **Razón**: 100% compatible con Bun, estable, usado por millones de proyectos
- **Alternativa rechazada**: Tree-sitter (problemas con WebAssembly en Bun)

#### 2. Estrategia Multi-Lenguaje
- **JS/TS**: Babel Parser con análisis AST completo
- **Otros lenguajes (Python, Go, Rust, Java)**: Regex-based con patrones específicos
- **Razón**: JS/TS es el 80% de nuestros casos de uso

#### 3. Arquitectura del Parser
```
SemanticCodeParser
├── JS/TS: Babel AST analysis
├── Otros: Regex-based extraction
├── Pattern Detection: 9 business patterns
├── Complexity Metrics: Cyclomatic + Cognitive
└── Dependencies: Import extraction
```

### Implementación

**Archivos creados:**
- `src/core/parser/semantic-code.parser.ts` - Parser semántico
- `tests/unit/parser/semantic-code.parser.test.ts` - 19 tests
- `docs/SEMANTIC_CODE_ANALYSIS.md` - Documentación

**Dependencias agregadas:**
- `@babel/parser`, `@babel/types`, `@babel/traverse`, `@babel/generator`

**Dependencias eliminadas:**
- `web-tree-sitter`, `@swc/wasm-typescript`

### Métricas

**Funcionalidad:**
- Extracción de entidades: funciones, clases, métodos, interfaces
- Detección de patrones: CRUD, API, Auth, Service, Repository, Event, Validation, Config, Test
- Métricas: Complejidad ciclomática, cognitiva, ratio de comentarios
- Soporte: TypeScript, JavaScript, Python, Go, Rust, Java, C/C++, C#, Ruby, Bash

**Tests:**
- 19 tests pasando
- Cobertura de funcionalidad básica y estructura de metadatos

### Consecuencias

**Positivas:**
- 100% compatible con Bun
- Setup simple (npm install)
- Parser maduro y estable
- Buen rendimiento

**Limitaciones:**
- Para otros lenguajes (no JS/TS), el análisis es menos preciso (regex-based)
- No hay análisis de scope o type resolution para otros lenguajes

### Comparación: Babel vs Tree-sitter

| Aspecto | Babel | Tree-sitter |
|---------|-------|-------------|
| Bun compatibility | ✅ 100% | ⚠️ WASM issues |
| Setup | Simple | Descargar WASM |
| JS/TS Support | Excelente | Bueno |
| Otros lenguajes | Regex | Nativo |
| Velocidad | Rápido | Muy rápido |
| Memoria | Eficiente | Media |

---

## 2026-03-04: Testing Strategy & Validation Suite

### Contexto
Después de implementar el Knowledge Inference System, se identificó la necesidad de un sistema de testing robusto que permita validar el comportamiento del sistema con LLMs reales.

### Decisiones

#### 1. Estrategia de Testing de 3 Niveles
- **Unit Tests** - Tests rápidos sin dependencias externas
- **Integration Tests** - Tests con mocks para flujos completos
- **Validation Tests** - Tests con LLM real para validar calidad

#### 2. Test Environment Configuration
- **Decisión**: Crear `.env.test` separado del `.env.local`
- **Razón**: Permite configurar API keys específicas para testing

#### 3. Direct Service Access para Tests
- **Decisión**: Crear `ingestion-helper.ts` con acceso directo a servicios
- **Razón**: Evitar dependencia del servidor API para tests de validación

### Implementación

**Archivos creados:**
- `.env.test` - Configuración de entorno de test
- `tests/utils/ingestion-helper.ts` - Helpers de ingestión directa
- `tests/validation/*.test.ts` - Tests de validación

---

*[Resto del archivo sin cambios...]*
