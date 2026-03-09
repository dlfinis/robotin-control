# Guía de Testing - Robotin-Control

## Estrategia de Testing

### Pirámide de Testing

```
       ▲
      /│\      E2E (Few)
     / │ \     Playwright
    /──┼──\
   /   │   \   Integration (Some)
  /    │    \  Component tests
 /─────┼─────\
/      │      \ Unit (Many)
─────────────── Jest/Vitest
```

## Testing Manual

### Caso de Prueba 1: Flujo Completo de Proyecto

**ID**: TC-001  
**Descripción**: Crear proyecto, subir documento, realizar query  
**Prioridad**: Alta

**Precondiciones**:
- Sistema iniciado en http://localhost:3456
- Navegador Chrome/Firefox/Safari actualizado

**Pasos**:

| Paso | Acción | Resultado Esperado |
|------|--------|-------------------|
| 1 | Navegar a http://localhost:3456 | Página de carga, luego Dashboard |
| 2 | Click en "Projects" en sidebar | Lista de proyectos (vacía o con demo) |
| 3 | Click en "New Project" | Modal de creación aparece |
| 4 | Ingresar nombre: "Test API" | Texto aparece en input |
| 5 | Ingresar descripción: "API documentation test" | Texto aparece en textarea |
| 6 | Click en "Create" | Modal cierra, proyecto aparece en lista |
| 7 | Click en proyecto creado | Navega a Project Detail |
| 8 | Click en tab "Documents" | Tab activa, tabla vacía |
| 9 | Click en "Upload Document" | File picker abre |
| 10 | Seleccionar archivo `test.md` | Archivo seleccionado |
| 11 | Esperar procesamiento | Status cambia: pending → processing → indexed |
| 12 | Click en "Query" en sidebar | Chat interface carga |
| 13 | Seleccionar sesión o crear nueva | Sesión activa |
| 14 | Escribir: "What is this document about?" | Texto en input |
| 15 | Click en Send | Respuesta aparece con sources |

**Validación**:
```typescript
// Verificar en consola del navegador
const projects = await window.roboregApi.getProjects();
console.assert(projects.some(p => p.name === 'Test API'), 'Project not found');

const docs = await window.roboregApi.getDocuments(projects[0].id);
console.assert(docs.length > 0, 'No documents');
console.assert(docs[0].status === 'indexed', 'Document not indexed');
```

### Caso de Prueba 2: Knowledge Graph

**ID**: TC-002  
**Descripción**: Visualizar y navegar grafo de conocimiento  
**Prioridad**: Media

**Precondiciones**:
- Proyecto con múltiples documentos relacionados

**Pasos**:

| Paso | Acción | Resultado Esperado |
|------|--------|-------------------|
| 1 | Navegar a Knowledge Graph | Grafo renderiza con Cytoscape |
| 2 | Verificar leyenda | Colores por tipo de nodo visibles |
| 3 | Toggle "Documents" filter | Nodos de documentos desaparecen |
| 4 | Toggle "Documents" filter | Nodos de documentos reaparecen |
| 5 | Click en nodo de documento | Panel de detalles abre |
| 6 | Verificar información | Nombre, tipo, relevancia mostrados |
| 7 | Click en "Find Related" | Nodos relacionados resaltados |
| 8 | Click fuera del nodo | Panel cierra, highlight removido |
| 9 | Ajustar slider de relevancia | Nodos filtran según valor |

**Validación**:
```typescript
// Verificar que hay nodos
const cy = document.querySelector('.cytoscape-graph');
console.assert(cy, 'Graph not rendered');
```

### Caso de Prueba 3: Logs en Tiempo Real

**ID**: TC-003  
**Descripción**: Verificar streaming de logs  
**Prioridad**: Media

**Pasos**:

| Paso | Acción | Resultado Esperado |
|------|--------|-------------------|
| 1 | Navegar a Logs | Terminal vacío o con logs históricos |
| 2 | Verificar indicador "Live" | Badge verde parpadeando |
| 3 | Realizar acción en otro tab (ej: crear proyecto) | Log aparece en terminal |
| 4 | Cambiar filtro a "error" | Solo logs de error visibles |
| 5 | Limpiar filtro | Todos los logs visibles |
| 6 | Click en "Export" | Archivo JSON descargado |
| 7 | Click en "Pause" | Indicador cambia a "Resume", logs pausan |
| 8 | Click en "Resume" | Streaming reanuda |

**Validación**:
```typescript
// Suscripción a logs
const unsubscribe = window.roboregApi.subscribeToLogs((log) => {
  console.log('New log:', log);
});
// Esperar 10 segundos, debería recibir logs
setTimeout(unsubscribe, 10000);
```

### Caso de Prueba 4: Context Memory

**ID**: TC-004  
**Descripción**: Verificar persistencia de contexto  
**Prioridad**: Media

**Pasos**:

| Paso | Acción | Resultado Esperado |
|------|--------|-------------------|
| 1 | Ir a Query | Chat interface |
| 2 | Crear nueva sesión "Session A" | Sesión aparece en sidebar |
| 3 | Enviar mensaje: "Remember this: X=123" | Respuesta guardada |
| 4 | Crear nueva sesión "Session B" | Nueva sesión activa |
| 5 | Enviar mensaje: "What is X?" | Respuesta no debe saber (contexto limpio) |
| 6 | Volver a "Session A" | Mensajes previos visibles |
| 7 | Preguntar "What is X?" | Debe recordar X=123 |

### Caso de Prueba 5: Manejo de Errores

**ID**: TC-005  
**Descripción**: Verificar comportamiento ante errores  
**Prioridad**: Alta

**Pasos**:

| Paso | Acción | Resultado Esperado |
|------|--------|-------------------|
| 1 | Intentar crear proyecto sin nombre | Validación: mensaje de error |
| 2 | Intentar subir archivo > 100MB | Error: "File too large" |
| 3 | Eliminar proyecto y verificar documents | Documents asociados también eliminados |
| 4 | Query sin proyecto seleccionado | Redirect a Projects con mensaje |
| 5 | Desconectar internet (si usa LLM externo) | Fallback a mock o mensaje de error |

## Testing Automatizado

### Unit Tests

```typescript
// tests/core/query-engine.test.ts
import { describe, it, expect, beforeEach } from 'bun:test';
import { QueryEngine } from '@/core/query/query-engine';

describe('QueryEngine', () => {
  let engine: QueryEngine;
  
  beforeEach(() => {
    engine = new QueryEngine();
  });
  
  it('should detect thinking needed for complex queries', () => {
    const queries = [
      'Compare A and B',
      'Why does X happen?',
      'Explain step by step',
    ];
    
    queries.forEach(query => {
      expect(engine.detectThinkingNeeded([{ content: query }])).toBe(true);
    });
  });
  
  it('should return response with sources', async () => {
    const result = await engine.query({
      projectId: 'test',
      query: 'test query',
    });
    
    expect(result.content).toBeDefined();
    expect(result.sources).toBeArray();
    expect(result.confidence).toMatch(/high|medium|low/);
  });
});
```

### Integration Tests

```typescript
// tests/ingestion.test.ts
import { describe, it, expect } from 'bun:test';
import { getIngestionService } from '@/core/ingestion.service';
import { getStorageService } from '@/core/storage';

describe('Ingestion Flow', () => {
  it('should ingest a text file end-to-end', async () => {
    const ingestion = getIngestionService();
    const storage = getStorageService();
    
    // Crear proyecto
    const project = await createTestProject();
    
    // Ingestar documento
    const content = Buffer.from('Test content for ingestion');
    const doc = await ingestion.ingestDocument({
      id: 'test-doc',
      projectId: project.id,
      fileName: 'test.txt',
    } as Document, content);
    
    // Verificar
    expect(doc.status).toBe('indexed');
    expect(doc.chunkCount).toBeGreaterThan(0);
    
    // Verificar chunks en storage
    const chunks = storage.getChunks(doc.id);
    expect(chunks.length).toBe(doc.chunkCount);
    
    // Verificar embeddings
    const vectorStore = await getVectorStore();
    const embeddings = await vectorStore.search(doc.projectId, new Float32Array(384), 10);
    expect(embeddings.length).toBeGreaterThan(0);
  });
});
```

### E2E Tests (Playwright)

```typescript
// web/e2e/projects.spec.ts
import { test, expect } from '@playwright/test';

test('create project and upload document', async ({ page }) => {
  // Ir a la app
  await page.goto('http://localhost:3456');
  
  // Crear proyecto
  await page.click('text=Projects');
  await page.click('text=New Project');
  await page.fill('[placeholder="Project name"]', 'E2E Test');
  await page.fill('[placeholder="Description"]', 'Test description');
  await page.click('text=Create');
  
  // Verificar proyecto creado
  await expect(page.locator('text=E2E Test')).toBeVisible();
  
  // Subir documento
  await page.click('text=Documents');
  await page.click('text=Upload');
  
  // Subir archivo
  const [fileChooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.click('text=Select File'),
  ]);
  await fileChooser.setFiles('tests/fixtures/test.md');
  
  // Verificar documento procesado
  await expect(page.locator('text=indexed')).toBeVisible({ timeout: 30000 });
});
```

## Checklist de Release

Antes de cada release, verificar:

### Funcionalidad
- [ ] TC-001: Flujo completo funciona
- [ ] TC-002: Knowledge Graph renderiza
- [ ] TC-003: Logs en tiempo real funcionan
- [ ] TC-004: Context memory persiste
- [ ] TC-005: Errores manejados gracefulmente

### Performance
- [ ] Query responde en < 3 segundos
- [ ] Upload de archivo 10MB procesa en < 30 segundos
- [ ] Knowledge Graph renderiza < 1000 nodos sin lag
- [ ] Memory usage < 2GB después de 1 hora de uso

### Compatibilidad
- [ ] Chrome última versión
- [ ] Firefox última versión
- [ ] Safari última versión
- [ ] Edge última versión

### Build
- [ ] `bun run build` exitoso
- [ ] `bun run typecheck` sin errores
- [ ] `bun test` todas pasan
- [ ] No hay console.errors en navegador

## Debugging

### Logs del Sistema

```bash
# Ver logs en tiempo real
tail -f data/logs/app.log

# Filtrar por módulo
tail -f data/logs/app.log | grep QueryEngine
```

### DevTools

```typescript
// En consola del navegador

// Ver estado de Pinia
__VUE_DEVTOOLS_GLOBAL_HOOK__.stores

// Inspeccionar API
console.log(window.roboregApi);

// Ver proyectos
window.roboregApi.getProjects().then(console.log);

// Forzar error para testing
window.roboregApi.createProject({}).catch(console.error);
```

### Performance Profiling

```typescript
// Medir tiempo de query
console.time('query');
await window.roboregApi.query(projectId, 'test');
console.timeEnd('query');

// Ver memoria
console.log(performance.memory);
```

## Reportar Bugs

Template para reportar issues:

```markdown
**Descripción**: 
Breve descripción del bug

**Pasos para reproducir**:
1. Ir a '...'
2. Click en '...'
3. Ver error

**Comportamiento esperado**:
Qué debería pasar

**Comportamiento actual**:
Qué pasa en realidad

**Screenshots**:
Si aplica

**Entorno**:
- OS: [ej: macOS 14.2]
- Browser: [ej: Chrome 120]
- Versión: [ej: 0.1.0]

**Logs**:
```
Copiar logs relevantes de la consola
```

**Notas adicionales**:
Cualquier otra información
```

---

**Mantenido por**: Equipo QA Robotin  
**Última actualización**: 2024-02-02
