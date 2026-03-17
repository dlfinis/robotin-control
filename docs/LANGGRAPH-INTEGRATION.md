# LangGraph.js & LlamaIndex Integration

## 🎯 Resumen

Se ha integrado **LangGraph.js** y **LlamaIndex Workflows** como alternativas modernas al Query Engine existente. Esto proporciona:

- **Graph-based workflows** con estado inmutable
- **Human-in-the-loop** nativo
- **Parallel execution** donde sea posible
- **Conditional edges** para flujos complejos
- **Deployment como microservicios** con llama-deploy

## 📁 Estructura

```
src/core/langgraph/
├── index.ts              # Exportaciones principales
├── state.ts              # Definición de estado
├── query-graph.ts        # Grafo LangGraph.js
├── workflow.ts           # Workflow LlamaIndex
├── adapter.ts            # Adaptador compatible con API existente
└── nodes/                # Nodos individuales
    ├── retrieve.ts
    ├── analyze.ts
    ├── synthesize.ts
    └── verify.ts
```

> **Nota:** La configuración de deployment (Docker/K8s) se agregará en fase de producción.

## 🚀 Uso Rápido

### Opción 1: LangGraph.js (Recomendado para flujos complejos)

```typescript
import { executeQuery } from "@/core/langgraph";

const result = await executeQuery(
  "What is the architecture?",
  "project-id",
  { enableVerification: true }
);

console.log(result.answer);
console.log(result.confidence);
console.log(result.reasoningSteps);
```

### Opción 2: LlamaIndex Workflows (Si ya usas LlamaIndex)

```typescript
import { executeWorkflow } from "@/core/langgraph";

const result = await executeWorkflow(
  "What is the architecture?",
  "project-id"
);
```

### Opción 3: Adaptador (Compatible con API existente)

```typescript
import { createLangGraphAdapter } from "@/core/langgraph";

const adapter = createLangGraphAdapter({
  engine: "langgraph",
  enableVerification: true,
});

// Misma interfaz que QueryEngine existente
const result = await adapter.query(question, {
  projectId,
  reasoningVisibility: "visible",
});
```

## 🔄 Flujo del Grafo

```
START → retrieve → analyze → [needsMoreContext?] → expandQuery → retrieve
                              ↓ no
                        synthesize → verify → END
```

### Nodos

1. **retrieve**: Busca chunks relevantes usando hybrid search
2. **analyze**: Analiza intención y determina si necesita más contexto
3. **expandQuery**: Expande la query con keywords (loop condicional)
4. **synthesize**: Genera respuesta usando LLM
5. **verify**: Verifica calidad y ajusta confianza

## 📊 Comparación: Antes vs Después

| Aspecto | Implementación Propia | LangGraph.js |
|---------|---------------------|--------------|
| **Lines of Code** | ~500 (QueryEngineDI) | ~200 (integración) |
| **State Management** | Manual | Inmutable + Channels |
| **Conditional Logic** | if/else complejos | Conditional edges |
| **Human-in-the-loop** | No implementado | Nativo |
| **Parallel Execution** | No | Soporte nativo |
| **Persistence** | Manual | Checkpointers |
| **Observability** | Logs básicos | LangSmith integrado |

## 🚢 Deployment (Fase Futura)

> **Nota:** El deployment con Docker/Kubernetes es opcional y se recomienda para fases avanzadas de producción.

### Opción 1: Bun/Node Directo (Recomendado para desarrollo)

```bash
# Ejecutar directamente
bun run src/main.ts

# O con PM2 para producción simple
pm2 start bun --name "robotin" -- run src/main.ts
```

### Opción 2: Llama-Deploy (Fase de Escalabilidad)

```bash
# Instalar llama-deploy (cuando sea necesario)
pip install llama-deploy

# Configurar deployment.yaml
# Ver docs/llamadeploy-example.yaml (plantilla de referencia)
```

### Opción 3: Docker/Kubernetes (Fase Enterprise)

> Para cuando necesites orquestación y auto-scaling

```bash
# Construir imagen (cuando sea necesario)
docker build -t robotin-query-service -f Dockerfile .

# O usar Kubernetes
kubectl apply -f k8s/
```

## 🔧 Configuración

### Variables de Entorno

```bash
# Para LangGraph
OPENAI_API_KEY=sk-...
LANGCHAIN_API_KEY=ls-...  # Opcional, para LangSmith
LANGCHAIN_PROJECT=robotin

# Para LlamaIndex
LLAMA_CLOUD_API_KEY=llx-...  # Opcional

# Para llama-deploy
LLAMADEPLOY_PORT=8000
```

### Opciones del Adaptador

```typescript
const adapter = createLangGraphAdapter({
  // Engine: "langgraph" | "llamaindex" | "legacy"
  engine: "langgraph",
  
  // Habilitar nodo de verificación
  enableVerification: true,
  
  // Máximo de iteraciones de expansión
  maxIterations: 3,
});
```

## 🧪 Testing

```bash
# Ejecutar ejemplo
bun run examples/langgraph-example.ts

# Comparar engines
bun run -e "
  import { compareEngines } from '@/core/langgraph';
  const result = await compareEngines('test query', 'project-1');
  console.log(result);
"
```

## 📈 Beneficios

1. **Menos Código**: ~60% reducción en código propio
2. **Más Features**: Human-in-the-loop, persistence, parallel execution
3. **Mejor Testing**: Código probado por la comunidad
4. **Observabilidad**: Integración con LangSmith
5. **Escalabilidad**: llama-deploy para microservicios
6. **Mantenibilidad**: Menos código = menos bugs

## 🔮 Roadmap

### Fase 1: Integración (Actual)
- [x] Integrar LangGraph.js como alternativa
- [x] Adaptador compatible con API existente
- [ ] Pruebas y validación

### Fase 2: Observabilidad (Próxima)
- [ ] Integrar LangSmith para tracing
- [ ] Dashboard de métricas
- [ ] Alertas de anomalías

### Fase 3: Producción (Futuro)
- [ ] Persistencia de estado (Redis/PostgreSQL)
- [ ] Human-in-the-loop UI
- [ ] Configuración de deployment (Docker/K8s) - **Opcional**
- [ ] Auto-scaling con llama-deploy - **Opcional**

## 📚 Recursos

- [LangGraph.js Docs](https://langchain-ai.github.io/langgraphjs/)
- [LlamaIndex Workflows](https://docs.llamaindex.ai/en/stable/module_guides/workflow/)
- [Llama-Deploy](https://github.com/run-llama/llama_deploy)
- [LangSmith](https://docs.smith.langchain.com/)

## 💡 Recomendaciones

1. **Empezar con el Adaptador**: Permite migrar gradualmente
2. **Probar ambos engines**: LangGraph vs LlamaIndex workflows
3. **Usar llama-deploy**: Para producción con múltiples réplicas
4. **Integrar LangSmith**: Para observabilidad completa

## ❓ FAQ

### ¿Puedo usar ambos sistemas al mismo tiempo?
Sí, el adaptador permite cambiar entre engines vía la opción `engine`.

### ¿Es compatible con el código existente?
Sí, el adaptador mantiene la misma interfaz que `QueryEngineDI`.

### ¿Necesito migrar todo de una vez?
No, puedes migrar gradualmente usando el adaptador con `engine: "legacy"`.

### ¿Funciona con Bun?
Sí, todas las dependencias son compatibles con Bun.

### ¿Cuál engine debo usar?
- **LangGraph.js**: Flujos complejos con human-in-the-loop
- **LlamaIndex**: Si ya usas LlamaIndex extensivamente
