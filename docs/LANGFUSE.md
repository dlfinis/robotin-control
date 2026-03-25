# Langfuse Observability

Guía de integración de Langfuse para observabilidad de LLM en RoboRAG.

## ¿Qué es Langfuse?

Langfuse es una plataforma de observabilidad de código abierto para aplicaciones LLM que permite:

- **Tracing**: Seguimiento completo de cada query con spans y traces
- **Métricas**: Latencia, tokens usados, costos estimados
- **Evaluación**: Scores de calidad para respuestas
- **Debugging**: Visibilidad de cada paso del pipeline RAG

## Configuración

### 1. Variables de Entorno

```bash
# Opción A: Langfuse Cloud (más fácil)
LANGFUSE_PUBLIC_KEY=pk-lf-xxxx
LANGFUSE_SECRET_KEY=sk-lf-xxxx
LANGFUSE_BASE_URL=https://cloud.langfuse.com

# Opción B: Self-hosted (más privacidad)
LANGFUSE_PUBLIC_KEY=pk-lf-xxxx
LANGFUSE_SECRET_KEY=sk-lf-xxxx
LANGFUSE_BASE_URL=http://localhost:3000
```

### 2. Obtener API Keys (Cloud)

1. Regístrate en [cloud.langfuse.com](https://cloud.langfuse.com)
2. Crea un nuevo proyecto
3. Ve a Settings → API Keys
4. Copia las claves pública y secreta

### 3. Self-Hosted con Docker

```bash
# Usar el archivo docker-compose proporcionado
docker-compose -f docker-compose.langfuse.yml up -d

# Acceder a la UI en http://localhost:3000
```

## Uso

### Automático (Query Engine)

El Query Engine ahora incluye tracing automático con Langfuse:

```typescript
import { QueryEngine } from "@/core/query";

const engine = new QueryEngine();
const result = await engine.query("¿Qué es RAG?", {
  projectId: "mi-proyecto",
  sessionId: "session-123", // Opcional: agrupa queries
});

// El traceId estará disponible en los metadatos
console.log(result.metadata.traceId);
```

### Manual (QueryTracer)

Para más control, usa `QueryTracer` directamente:

```typescript
import { QueryTracer, isLangfuseConfigured } from "@/core/observability";

if (isLangfuseConfigured()) {
  const tracer = new QueryTracer("¿Qué es RAG?", {
    projectId: "mi-proyecto",
    tags: ["producción", "v1.0"],
  });

  // Registrar pasos
  tracer.startStep("retrieval");
  const sources = await retrieveDocuments(query);
  tracer.endStep("retrieval", { sourcesFound: sources.length });

  // Registrar LLM
  tracer.logLLMGeneration({
    name: "rag_response",
    model: "gpt-4",
    input: prompt,
    output: response,
    usage: { inputTokens: 100, outputTokens: 50 },
  });

  // Agregar scores
  tracer.addScore("relevance", 0.85);
  tracer.addScore("hallucination", 0.1);

  // Finalizar
  tracer.finish(response, { confidence: 0.9 });
}
```

### Adapter Observable

Para queries con LangGraph + observabilidad:

```typescript
import { createObservableAdapter } from "@/core/langgraph/adapter-observable";

const adapter = createObservableAdapter({
  engine: "langgraph",
  enableTracing: true,
  tags: ["production"],
});

const result = await adapter.query("¿Qué es RAG?", {
  projectId: "mi-proyecto",
});
```

## Dashboard de Langfuse

### Métricas Disponibles

1. **Traces por Query**: Cada query genera un trace con:
   - Tiempo total de ejecución
   - Pasos individuales (retrieval, generation)
   - Metadata del proyecto

2. **Generaciones de LLM**:
   - Tokens de entrada/salida
   - Modelo usado
   - Costo estimado
   - Latencia

3. **Scores de Calidad**:
   - Confianza de la respuesta
   - Cantidad de fuentes usadas
   - Presencia de respuesta
   - Detección de errores

4. **Retrieval Metrics**:
   - Número de chunks recuperados
   - Relevancia promedio
   - Latencia de búsqueda

### Ejemplo de Trace

```
Trace: "¿Qué es RAG?"
├── Span: query_analysis (5ms)
├── Span: retrieval (150ms)
│   └── Event: retrieval (5 sources, avg relevance: 0.82)
├── Span: generation (800ms)
│   └── Generation: rag_response
│       ├── Model: gpt-4
│       ├── Tokens: 150 (in) / 200 (out)
│       └── Cost: $0.012
└── Span: response_processing (10ms)

Scores:
- confidence: 0.88
- source_count: 0.8
- has_answer: 1.0
```

## Configuración Avanzada

### Desactivar Tracing

```typescript
// Desactivar globalmente
process.env.LANGFUSE_ENABLED = "false";

// Desactivar para una query específica
const result = await engine.query(question, {
  projectId: "mi-proyecto",
  sessionId: undefined, // No se creará trace
});
```

### Batch Processing

Para alto volumen, Langfuse hace batch automático:

```typescript
import { getLangfuse } from "@/core/observability";

// Flush manual si necesitas asegurar envío
const langfuse = getLangfuse();
await langfuse.flush();
```

### Tags y Metadata

```typescript
const tracer = new QueryTracer(query, {
  userId: "user-123",
  projectId: "mi-proyecto",
  sessionId: "session-456",
  tags: ["producción", "v1.2.3"],
  metadata: {
    feature: "chat",
    version: "2.0",
  },
});
```

## Troubleshooting

### No se ven los traces

1. Verifica las credenciales:
   ```bash
   echo $LANGFUSE_PUBLIC_KEY
   echo $LANGFUSE_SECRET_KEY
   ```

2. Verifica que Langfuse esté configurado:
   ```typescript
   import { isLangfuseConfigured } from "@/core/observability";
   console.log(isLangfuseConfigured()); // Debe ser true
   ```

3. Verifica la conexión:
   ```bash
   curl $LANGFUSE_BASE_URL/api/public/health
   ```

### Errores de red

Si usas Langfuse Cloud, asegúrate de que no hay firewall bloqueando las peticiones a `cloud.langfuse.com`.

### Alto consumo de memoria

Para aplicaciones de alto tráfico:
- Usa el modo batch de Langfuse (activado por defecto)
- Aumenta el intervalo de flush
- Considera sampling (enviar solo X% de traces)

## Ejemplo Completo

```bash
# 1. Configurar variables
export LANGFUSE_PUBLIC_KEY=pk-lf-xxxx
export LANGFUSE_SECRET_KEY=sk-lf-xxxx

# 2. Ejecutar el ejemplo
bun run examples/langfuse-example.ts

# 3. Ver resultados en https://cloud.langfuse.com
```

## Recursos

- [Documentación de Langfuse](https://langfuse.com/docs)
- [GitHub de Langfuse](https://github.com/langfuse/langfuse)
- [Self-hosting Guide](https://langfuse.com/docs/deployment/local)
