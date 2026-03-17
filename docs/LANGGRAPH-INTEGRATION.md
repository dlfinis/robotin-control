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
├── nodes/                # Nodos individuales
│   ├── retrieve.ts
│   ├── analyze.ts
│   ├── synthesize.ts
│   └── verify.ts
└── llamadeploy/          # Configuración de deployment
    ├── deployment.yaml
    ├── Dockerfile
    └── README.md
```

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

## 🚢 Deployment con Llama-Deploy

### Local

```bash
# Instalar llama-deploy
pip install llama-deploy

# Desplegar
cd src/core/langgraph/llamadeploy
llamactl deploy --config deployment.yaml
```

### Docker

```bash
docker build -t robotin-query-service -f src/core/langgraph/llamadeploy/Dockerfile .
docker run -p 8000:8000 robotin-query-service
```

### Kubernetes

```bash
llamactl generate-k8s --config deployment.yaml --output k8s/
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

- [ ] Integrar LangSmith para observabilidad avanzada
- [ ] Implementar human-in-the-loop UI
- [ ] Agregar persistencia con Redis/PostgreSQL
- [ ] Configurar auto-scaling con llama-deploy
- [ ] Migrar completamente desde QueryEngineDI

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
