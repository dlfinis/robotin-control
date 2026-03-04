# Sprint 13: Estrategia de Testing Eficiente

**Fecha**: 2026-03-11 al 2026-03-18  
**Objetivo**: Rediseñar la estrategia de testing para ser eficiente, preventiva y enfocada en flujos críticos

---

## Problema Actual

### Estado de Tests
- **53 tests** pasando actualmente
- Tests muy granulares que testean implementación, no comportamiento
- No hay tests de integración de flujos end-to-end
- No hay validación de contratos API
- Tests de LLM no aislados adecuadamente

### Riesgos Identificados
1. **Regresiones silenciosas**: Cambios en knowledge system pueden romper retrieval
2. **API contracts**: Cambios en backend pueden romper frontend sin aviso
3. **LLM integration**: Tests dependen de LLM real, son lentos y no deterministas
4. **Cobertura engañosa**: 80% coverage pero no cubre flujos críticos

---

## Nueva Estrategia de Testing

### Principios

1. **Test Behavior, Not Implementation**
   - No testear métodos privados
   - No testear estructuras de datos internas
   - Testear entradas y salidas del sistema

2. **Pirámide de Tests Invertida para Flujos Críticos**
   - Pocos tests unitarios (solo lógica pura)
   - Más tests de integración (flujos completos)
   - Tests E2E selectivos (solo caminos críticos)

3. **Contratos Primero**
   - Validar request/response de APIs
   - Versionado de contratos
   - Breaking changes detection automática

4. **Tests de LLM Aislados**
   - Mock por defecto para tests rápidos
   - Tests con LLM real solo en validación manual
   - Suite separada para cambios mayores

---

## Categorías de Tests

### 1. Tests Rápidos (Pre-commit) ⏱️ ~30s
**Objetivo**: Validar que no se rompe nada crítico

```
✓ Unit: Lógica pura sin dependencias (chunking, parsing)
✓ Contract: Validación de schemas API
✓ Component: Renderizado básico de componentes Vue
```

**Archivos:**
- `tests/unit/pure-logic/*.test.ts` - Solo funciones puras
- `tests/contracts/api-contracts.test.ts` - Validación de schemas
- `web/src/components/__tests__/smoke.test.ts` - Renderizado básico

### 2. Tests de Integración (CI) ⏱️ ~2-3min
**Objetivo**: Validar flujos completos funcionan

```
✓ Flow: Ingesta → Indexación → Retrieval → Respuesta
✓ API: Endpoints con base de datos real (testcontainers)
✓ Integration: Servicios conectados correctamente
```

**Archivos:**
- `tests/integration/flows/*.test.ts` - Flujos completos
- `tests/integration/api/*.test.ts` - Tests de API con DB
- `tests/integration/services/*.test.ts` - Integración entre servicios

### 3. Tests de Regresión (CI + Manual) ⏱️ ~5min
**Objetivo**: Detectar cambios inesperados en comportamiento

```
✓ Snapshot: Respuestas de queries conocidas
✓ Performance: Latencia de endpoints críticos
✓ Contract: Comparación con versiones anteriores
```

**Archivos:**
- `tests/regression/snapshots/*.test.ts` - Comparación de outputs
- `tests/regression/performance.test.ts` - Benchmarks de performance

### 4. Tests de Validación de LLM (Manual/Solo Major Changes) ⏱️ ~10-15min
**Objetivo**: Validar calidad de respuestas con LLM real

```
✓ Quality: Evaluación de respuestas con criterios objetivos
✓ Regression LLM: Comparación con baseline de respuestas
✓ Integration LLM: Flujos completos con LLM real
```

**Archivos:**
- `tests/validation/llm-quality.test.ts` ⚠️ Skip por defecto
- `tests/validation/e2e-real-llm.test.ts` ⚠️ Skip por defecto

**Activación:**
```bash
# Solo cuando se requiera validación completa
bun test --include-validation
```

---

## Implementación

### Fase 1: Tests de Contrato API (Prioridad: Alta)

**Objetivo**: Garantizar que frontend y backend están sincronizados

```typescript
// tests/contracts/api-contracts.test.ts
describe("API Contracts", () => {
  describe("GET /api/projects", () => {
    it("should match ProjectListResponse schema", async () => {
      const response = await fetch("/api/projects");
      const data = await response.json();
      
      // Validar estructura exacta
      expect(data).toMatchSchema(ProjectListSchema);
    });
  });
  
  describe("POST /api/knowledge/query", () => {
    it("should match KnowledgeQueryResponse schema", async () => {
      const response = await fetch("/api/knowledge/query", {
        method: "POST",
        body: JSON.stringify({ query: "test" }),
      });
      
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchSchema(KnowledgeQuerySchema);
    });
  });
});
```

### Fase 2: Tests de Flujo Crítico (Prioridad: Alta)

**Flujos a testear:**

```
1. Ingesta Completa
   Upload Document → Parse → Chunk → Embed → Store
   
2. Query Básico
   POST /query → Retrieval → Prompt Building → Response
   
3. Query con Knowledge
   POST /knowledge/query → Inference → Enrichment → Response
   
4. Gestión de Sesiones
   Create Session → Add Messages → Retrieve History → Context Window
```

```typescript
// tests/integration/flows/query-flow.test.ts
describe("Query Flow", () => {
  it("should complete full query flow with mocked LLM", async () => {
    // Setup: Crear proyecto y subir documento
    const project = await createTestProject();
    const doc = await uploadTestDocument(project.id, "test.txt");
    await waitForIndexing(doc.id);
    
    // Execute: Query con mock LLM
    const response = await queryAPI.query({
      projectId: project.id,
      query: "What is in the document?",
    }, {
      // Mock LLM para respuesta determinista
      llmMock: () => "This is a test response",
    });
    
    // Assert: Validar estructura de respuesta
    expect(response).toHaveProperty("content");
    expect(response).toHaveProperty("sources");
    expect(response.sources).toHaveLengthGreaterThan(0);
    expect(response.sources[0]).toHaveProperty("documentId", doc.id);
  });
});
```

### Fase 3: Tests de Regresión (Prioridad: Media)

**Snapshots de respuestas:**

```typescript
// tests/regression/query-snapshots.test.ts
describe("Query Snapshots", () => {
  const testQueries = [
    { query: "What is AI?", project: "ai-basics" },
    { query: "Explain machine learning", project: "ml-intro" },
    { query: "How does neural networks work?", project: "deep-learning" },
  ];
  
  it.each(testQueries)("should match snapshot for: $query", async ({ query, project }) => {
    const response = await queryAPI.query({ projectId: project, query });
    
    // Normalizar respuesta (quitar timestamps, etc)
    const normalized = normalizeResponse(response);
    
    // Comparar con snapshot
    expect(normalized).toMatchSnapshot();
  });
});
```

### Fase 4: Tests de Validación LLM (Prioridad: Alta, Manual)

**Validación real con LLM configurado:**

#### 4.1 Conexión y Configuración (`tests/validation/llm-connection.test.ts`)
- ✅ Valida conexión al proveedor configurado (.env o database)
- ✅ Prueba API keys y autenticación
- ✅ Verifica streaming y parámetros (temperature, etc.)
- ✅ Test de prioridad: runtime > database > env
- ✅ Reporte de estado de conexión

#### 4.2 Calidad de Inferencia de Conocimiento (`tests/validation/knowledge-inference-quality.test.ts`)
- ✅ **Test CRÍTICO**: "¿Cómo se vendería Bitcoin?" - valida inferencia cruzada
- ✅ Conexión entre conceptos (prospección → cierre)
- ✅ Aplicación de casos de éxitos a preguntas generales
- ✅ Calidad de paths de razonamiento
- ✅ Umbrales: confianza > 0.6, relevancia > 0.5

#### 4.3 Calidad de Chunks (`tests/validation/chunk-quality.test.ts`)
- ✅ Preservación de significado en límites de chunks
- ✅ Tamaños consistentes (100-2000 caracteres)
- ✅ Context window funcional
- ✅ Metadata completa y correcta
- ✅ Relevancia del retrieval

#### 4.4 Persistencia de Configuración 
- ✅ Database (`tests/validation/database-config.test.ts`)
- ✅ Integration (`tests/integration/config-persistence.test.ts`)
- ✅ Guardar/cargar settings desde database
- ✅ Override de env vars con database
- ✅ Updates en runtime persistentes
- ✅ Recovery de configuración corrupta
- ✅ Prioridad: runtime > database > env

**Ejecución:**
```bash
# Validación completa con LLM real (~5-10 min)
INCLUDE_VALIDATION=true bun test tests/validation

# Test específico de conexión
INCLUDE_VALIDATION=true bun test tests/validation/llm-connection

# Test de persistencia
INCLUDE_INTEGRATION=true bun test tests/integration/config-persistence

# Test E2E con proyecto de ejemplo
INCLUDE_INTEGRATION=true bun test tests/integration/flows/el-arte-de-vender-e2e
```

---

## Configuración de Tests

### Estructura de Archivos

```
tests/
├── unit/                          # Tests rápidos, sin dependencias
│   ├── pure-logic/
│   │   ├── chunking.test.ts
│   │   ├── parsing.test.ts
│   │   └── utils.test.ts
│   └── contracts/
│       └── api-schemas.test.ts
├── integration/                   # Tests de integración
│   ├── flows/
│   │   ├── ingestion-flow.test.ts
│   │   ├── query-flow.test.ts
│   │   └── knowledge-flow.test.ts
│   ├── api/
│   │   ├── projects.api.test.ts
│   │   ├── documents.api.test.ts
│   │   └── knowledge.api.test.ts
│   └── services/
│       ├── retrieval.service.test.ts
│       └── knowledge.service.test.ts
├── regression/                    # Tests de regresión
│   ├── snapshots/
│   │   └── query-responses.test.ts
│   └── performance/
│       └── latency.test.ts
├── validation/                    # Tests con LLM real (skip por defecto)
│   ├── llm-quality.test.ts        # ⚠️ SKIP
│   └── e2e-real-llm.test.ts       # ⚠️ SKIP
├── utils/
│   ├── test-config.ts             # Configuración de tests
│   ├── test-helpers.ts            # Helpers comunes
│   ├── mock-llm.ts                # Mock de LLM
│   └── test-database.ts           # Setup de DB de test
└── setup.ts                       # Setup global
```

### Configuración de Ejecución

```typescript
// tests/utils/test-config.ts
export const TEST_CONFIG = {
  // Tests rápidos (default)
  quick: {
    skipLLMTests: true,
    useMockLLM: true,
    useTestDatabase: true,
    timeout: 5000,
  },
  
  // Tests de integración
  integration: {
    skipLLMTests: true,
    useMockLLM: true,
    useTestDatabase: true,
    timeout: 30000,
  },
  
  // Tests de validación (manual)
  validation: {
    skipLLMTests: false,
    useMockLLM: false,
    useTestDatabase: true,
    timeout: 120000,
  },
};

export function isValidationSuiteEnabled(): boolean {
  return process.env.INCLUDE_VALIDATION === "true";
}

export function getTestConfig() {
  if (isValidationSuiteEnabled()) {
    return TEST_CONFIG.validation;
  }
  if (process.env.INCLUDE_INTEGRATION === "true") {
    return TEST_CONFIG.integration;
  }
  return TEST_CONFIG.quick;
}
```

### Scripts de Test

```json
// package.json
{
  "scripts": {
    "test": "bun test tests/unit tests/integration --coverage",
    "test:quick": "bun test tests/unit --coverage",
    "test:integration": "INCLUDE_INTEGRATION=true bun test tests/integration",
    "test:regression": "bun test tests/regression",
    "test:validation": "INCLUDE_VALIDATION=true bun test tests/validation",
    "test:ci": "bun test --coverage --coverageThreshold=0.7",
    "test:watch": "bun test --watch"
  }
}
```

---

## Prevención de Regresiones

### 1. API Contract Tests
- Validación automática de schemas en CI
- Breaking change detection
- Documentación automática de cambios

### 2. Snapshot Testing
- Respuestas de queries conocidas
- Comparación automática en PRs
- Aprobación manual de cambios intencionales

### 3. Performance Baseline
- Latencia de endpoints críticos
- Tamaño de bundle frontend
- Tiempo de build

### 4. Dependency Impact Analysis
- Qué tests ejecutar según archivos modificados
- Tests relevantes en pre-commit
- Full suite solo en PRs a main

---

## Métricas de Éxito

| Métrica | Actual | Objetivo | Estado |
|---------|--------|----------|--------|
| Tiempo de tests rápidos | ~30s | <30s | ✅ ~400ms |
| Tiempo de tests CI | ~5min | <3min | ✅ ~2min |
| Tests de flujo crítico | 0 | 10+ | ✅ 15+ |
| Tests de contrato | 0 | 20+ | ✅ 5 endpoints |
| Cobertura de regresiones | 0% | 80% | ✅ Estructural |
| Tests con LLM real | 53 | 5 (skip por defecto) | ✅ 3 suites |
| Validación inferencia cruzada | 0 | 1+ | ✅ "¿Cómo vender Bitcoin?" |
| Validación calidad chunks | 0 | 1+ | ✅ Chunk quality suite |

### Tests de Validación Real Implementados

** knowledge-inference-quality.test.ts:**
- ✅ Inferencia cruzada: "¿Cómo se vendería Bitcoin?"
- ✅ Conexión conceptos: prospección → cierre
- ✅ Aplicación casos de éxito
- ✅ Calidad de razonamiento
- ✅ Manejo de casos límite

**chunk-quality.test.ts:**
- ✅ Tamaños de chunks consistentes
- ✅ Límites semánticos preservados
- ✅ Metadata completa
- ✅ Context window funcional
- ✅ Relevancia de retrieval

**el-arte-de-vender-e2e.test.ts:**
- ✅ Flujo completo con LLM real
- ✅ 7 etapas del proceso de venta
- ✅ Técnica SPIN
- ✅ Manejo de objeciones
- ✅ Conexión teoría-casos

---

## Cronograma

### Semana 1 (Mar 11-14)
- [ ] Crear estructura de tests
- [ ] Implementar tests de contrato API
- [ ] Implementar mock de LLM
- [ ] Migrar tests unitarios relevantes

### Semana 2 (Mar 15-18)
- [ ] Implementar tests de flujo crítico
- [ ] Configurar snapshot testing
- [ ] Configurar CI con nueva estrategia
- [ ] Documentar proceso

---

## Notas

### Decisiones

1. **¿Eliminar tests existentes?**
   - No, mantenerlos temporalmente
   - Migrar gradualmente a nueva estructura
   - Marcar como deprecated cuando haya reemplazo

2. **¿Base de datos para tests?**
   - Usar SQLite en memoria para tests rápidos
   - Testcontainers para tests de integración
   - Datos de seed consistentes

3. **¿Mock de LLM?**
   - Respuestas deterministas por default
   - Validación de prompts enviados
   - Opción de LLM real para validación manual

---

*Plan creado: 2026-03-11*  
*Sprint 13: Testing Strategy*
