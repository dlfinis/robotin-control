# Llama-Deploy Configuration

Esta carpeta contiene la configuración para desplegar el Query Engine como microservicios usando **llama-deploy**.

## ¿Qué es llama-deploy?

Llama-deploy permite desplegar workflows de LlamaIndex como microservicios escalables con:

- **Arquitectura Hub-and-Spoke**: Control plane centralizado
- **Escalabilidad independiente**: Cada servicio escala por separado
- **Fault tolerance**: Retry mechanisms y failure handling
- **Async-first**: Diseñado para alta concurrencia
- **State management**: Persistencia de estado entre servicios

## Estructura

```
llamadeploy/
├── deployment.yaml    # Configuración de deployment
├── Dockerfile         # Container definition
└── README.md          # Este archivo
```

## Usage

### Local Development

```bash
# Instalar llama-deploy
pip install llama-deploy

# Desplegar localmente
llamactl deploy --config deployment.yaml
```

### Con Docker

```bash
# Construir imagen
docker build -t robotin-query-service -f Dockerfile ../../..

# Ejecutar
docker run -p 8000:8000 -p 8080:8080 robotin-query-service
```

### Kubernetes

```bash
# Generar manifiestos
llamactl generate-k8s --config deployment.yaml --output k8s/

# Aplicar
kubectl apply -f k8s/
```

## API Endpoints

Una vez desplegado, los siguientes endpoints están disponibles:

| Endpoint | Método | Descripción |
|----------|--------|-------------|
| `/api/query` | POST | Ejecutar query |
| `/api/query/stream` | POST | Streaming response |
| `/api/query/langgraph` | POST | Usar LangGraph |
| `/health` | GET | Health check |
| `/metrics` | GET | Prometheus metrics |

## Ejemplo de Request

```bash
curl -X POST http://localhost:8080/api/query \
  -H "Content-Type: application/json" \
  -d '{
    "query": "What is the architecture?",
    "projectId": "proj-123"
  }'
```

## Scaling

```bash
# Escalar a 5 réplicas
llamactl scale query_workflow --replicas=5

# Ver estado
llamactl status

# Logs
llamactl logs query_workflow
```

## Recursos

- [Llama-Deploy Docs](https://docs.llamaindex.ai/en/stable/module_guides/deploying/llama_deploy/)
- [GitHub](https://github.com/run-llama/llama_deploy)
