# 🔌 Especificación Técnica: Contrato de API

## Principios de Diseño

> "APIs explícitas, versionadas y documentadas. Cada endpoint es un contrato."

---

## Base URL

```
Desarrollo: http://localhost:3000/api/v1
Producción:  https://api.robotin.local/api/v1
```

---

## Autenticación (MVP)

Para el MVP, autenticación simple por API key o sin auth (local only).

```http
Authorization: Bearer <api-key>
# o
X-Project-ID: <project-id>  # Header requerido para operaciones de proyecto
```

---

## Formato de Respuesta

### Éxito
```json
{
  "success": true,
  "data": { ... },
  "meta": {
    "timestamp": "2026-01-30T20:00:00Z",
    "requestId": "uuid"
  }
}
```

### Error
```json
{
  "success": false,
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "message": "Project with id 'abc' not found",
    "details": { ... }
  },
  "meta": {
    "timestamp": "2026-01-30T20:00:00Z",
    "requestId": "uuid"
  }
}
```

### Códigos de Error
| Código | HTTP | Descripción |
|--------|------|-------------|
| `VALIDATION_ERROR` | 400 | Input inválido |
| `RESOURCE_NOT_FOUND` | 404 | Recurso no existe |
| `RESOURCE_CONFLICT` | 409 | Conflicto (ej: nombre duplicado) |
| `RATE_LIMITED` | 429 | Demasiadas requests |
| `INTERNAL_ERROR` | 500 | Error interno |
| `SERVICE_UNAVAILABLE` | 503 | LLM o servicio externo no disponible |

---

## Endpoints

### Proyectos

#### Listar Proyectos
```http
GET /projects
```

**Response 200**
```json
{
  "success": true,
  "data": {
    "projects": [
      {
        "id": "uuid",
        "name": "Sistema de Pagos",
        "description": "API de pagos con Stripe",
        "documentCount": 12,
        "chunkCount": 156,
        "createdAt": "2026-01-15T10:00:00Z",
        "updatedAt": "2026-01-30T15:00:00Z"
      }
    ]
  },
  "meta": { ... }
}
```

---

#### Crear Proyecto
```http
POST /projects
Content-Type: application/json

{
  "name": "Sistema de Pagos",
  "description": "API de pagos con Stripe",
  "config": {
    "chunkSize": 512,
    "chunkOverlap": 50
  }
}
```

**Response 201**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "name": "Sistema de Pagos",
    "description": "API de pagos con Stripe",
    "config": {
      "chunkSize": 512,
      "chunkOverlap": 50
    },
    "createdAt": "2026-01-30T20:00:00Z",
    "updatedAt": "2026-01-30T20:00:00Z"
  }
}
```

---

#### Obtener Proyecto
```http
GET /projects/:id
```

**Response 200**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "name": "Sistema de Pagos",
    "description": "API de pagos con Stripe",
    "config": { ... },
    "stats": {
      "documentCount": 12,
      "chunkCount": 156,
      "sessionCount": 5,
      "queryCount": 128,
      "lastActivity": "2026-01-30T18:00:00Z"
    },
    "gaps": [
      {
        "type": "missing_documentation",
        "topic": "Manejo de errores",
        "severity": "high"
      }
    ],
    "createdAt": "2026-01-15T10:00:00Z",
    "updatedAt": "2026-01-30T15:00:00Z"
  }
}
```

---

#### Actualizar Proyecto
```http
PATCH /projects/:id
Content-Type: application/json

{
  "name": "Nuevo nombre",
  "description": "Nueva descripción"
}
```

---

#### Eliminar Proyecto
```http
DELETE /projects/:id
```

**Response 204** (No content)

---

### Documentos

#### Listar Documentos
```http
GET /projects/:projectId/documents

# Query params
?status=indexed&type=openapi&limit=20&offset=0
```

**Response 200**
```json
{
  "success": true,
  "data": {
    "documents": [
      {
        "id": "uuid",
        "type": "openapi",
        "fileName": "payment-api.yaml",
        "fileSize": 15234,
        "status": "indexed",
        "chunkCount": 24,
        "metadata": {
          "version": "3.0.0",
          "title": "Payment API",
          "endpointCount": 8
        },
        "createdAt": "2026-01-20T10:00:00Z"
      }
    ],
    "pagination": {
      "total": 12,
      "limit": 20,
      "offset": 0,
      "hasMore": false
    }
  }
}
```

---

#### Subir Documento
```http
POST /projects/:projectId/documents
Content-Type: multipart/form-data

file: <binary>
metadata: {"source": "github", "author": "john"}  # opcional
```

**Response 202** (Accepted - procesamiento async)
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "type": "openapi",
    "fileName": "payment-api.yaml",
    "status": "processing",
    "uploadUrl": "/projects/:id/documents/:docId",
    "estimatedTime": "5s"
  }
}
```

---

#### Obtener Documento
```http
GET /projects/:projectId/documents/:id
```

**Response 200**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "projectId": "uuid",
    "type": "openapi",
    "fileName": "payment-api.yaml",
    "fileSize": 15234,
    "hash": "abc123...",
    "status": "indexed",
    "metadata": { ... },
    "chunkCount": 24,
    "tokenCount": 1534,
    "processingTimeMs": 2450,
    "errorMessage": null,
    "createdAt": "2026-01-20T10:00:00Z",
    "updatedAt": "2026-01-20T10:00:05Z"
  }
}
```

---

#### Obtener Chunks de Documento
```http
GET /projects/:projectId/documents/:id/chunks
```

**Response 200**
```json
{
  "success": true,
  "data": {
    "chunks": [
      {
        "id": "uuid",
        "content": "POST /payments...",
        "positionStart": 0,
        "positionEnd": 245,
        "metadata": {
          "section": "Endpoints",
          "type": "code",
          "apiContext": {
            "endpoint": "/payments",
            "method": "POST"
          }
        }
      }
    ]
  }
}
```

---

#### Eliminar Documento
```http
DELETE /projects/:projectId/documents/:id
```

**Response 204**

---

### Consultas

#### Realizar Consulta
```http
POST /projects/:projectId/query
Content-Type: application/json

{
  "query": "¿Cómo funciona el sistema de pagos?",
  "sessionId": "uuid",           # opcional
  "mode": "macro",               # "macro" | "micro" | "auto"
  "filters": {                   # opcional
    "documentTypes": ["openapi"],
    "dateAfter": "2026-01-01"
  },
  "options": {
    "includeSources": true,
    "maxSources": 5
  }
}
```

**Response 200**
```json
{
  "success": true,
  "data": {
    "response": {
      "content": "El sistema de pagos utiliza Stripe como procesador...",
      "type": "macro",
      "confidence": 0.95
    },
    "sources": [
      {
        "chunkId": "uuid",
        "documentId": "uuid",
        "documentName": "payment-api.yaml",
        "content": "...",
        "relevance": 0.92,
        "metadata": { ... }
      }
    ],
    "gaps": [
      {
        "type": "missing_information",
        "topic": "Plan de contingencia",
        "suggestion": "Documentar estrategia de fallback"
      }
    ],
    "meta": {
      "queryId": "uuid",
      "latencyMs": 1450,
      "tokensUsed": 342,
      "isCached": false
    }
  }
}
```

---

#### Streaming de Consulta (Server-Sent Events)
```http
POST /projects/:projectId/query/stream
Content-Type: application/json
Accept: text/event-stream

{
  "query": "¿Cómo funciona...?"
}
```

**Response** (SSE stream)
```
event: start
data: {"queryId": "uuid"}

event: sources
data: {"sources": [...]}

event: delta
data: {"content": "El sistema"}

event: delta
data: {"content": " de pagos"}

event: complete
data: {"confidence": 0.95, "tokensUsed": 342}
```

---

### Sesiones

#### Listar Sesiones
```http
GET /projects/:projectId/sessions
```

**Response 200**
```json
{
  "success": true,
  "data": {
    "sessions": [
      {
        "id": "uuid",
        "name": "Consulta sobre autenticación",
        "messageCount": 12,
        "lastActivity": "2026-01-30T18:00:00Z",
        "createdAt": "2026-01-30T17:00:00Z"
      }
    ]
  }
}
```

---

#### Crear Sesión
```http
POST /projects/:projectId/sessions
Content-Type: application/json

{
  "name": "Consulta sobre pagos"
}
```

**Response 201**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "projectId": "uuid",
    "name": "Consulta sobre pagos",
    "context": [],
    "messageCount": 0,
    "createdAt": "2026-01-30T20:00:00Z"
  }
}
```

---

#### Obtener Sesión con Historial
```http
GET /projects/:projectId/sessions/:id
```

**Response 200**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "projectId": "uuid",
    "name": "Consulta sobre pagos",
    "context": [
      {
        "role": "user",
        "content": "¿Cómo funciona el sistema de pagos?",
        "timestamp": "2026-01-30T20:00:00Z"
      },
      {
        "role": "assistant",
        "content": "El sistema de pagos utiliza Stripe...",
        "timestamp": "2026-01-30T20:00:02Z",
        "sources": [...]
      }
    ],
    "messageCount": 2,
    "lastActivity": "2026-01-30T20:00:02Z",
    "createdAt": "2026-01-30T20:00:00Z"
  }
}
```

---

#### Eliminar Sesión
```http
DELETE /projects/:projectId/sessions/:id
```

**Response 204**

---

### Estado del Proyecto

#### Obtener Estado Actual
```http
GET /projects/:projectId/state
```

**Response 200**
```json
{
  "success": true,
  "data": {
    "version": 5,
    "state": {
      "phase": "development",
      "objectives": ["Implementar checkout", "Integrar Stripe"],
      "assumptions": ["Stripe disponible en región"],
      "constraints": [
        {"type": "regulatory", "description": "PCI DSS compliance"}
      ],
      "decisions": [
        {
          "id": "uuid",
          "description": "Usar Stripe sobre PayPal",
          "date": "2026-01-15T10:00:00Z",
          "author": "john",
          "status": "accepted"
        }
      ],
      "blockers": []
    },
    "updatedAt": "2026-01-30T15:00:00Z",
    "updatedBy": "john"
  }
}
```

---

#### Actualizar Estado
```http
POST /projects/:projectId/state
Content-Type: application/json

{
  "state": {
    "phase": "testing",
    "objectives": ["Implementar checkout", "Integrar Stripe", "Tests E2E"]
  },
  "changeReason": "Avance a fase de testing",
  "author": "john"
}
```

**Response 201**
```json
{
  "success": true,
  "data": {
    "version": 6,
    "state": { ... },
    "createdAt": "2026-01-30T20:00:00Z",
    "author": "john"
  }
}
```

---

#### Historial de Estado
```http
GET /projects/:projectId/state/history
```

**Response 200**
```json
{
  "success": true,
  "data": {
    "versions": [
      {
        "version": 6,
        "changeReason": "Avance a fase de testing",
        "author": "john",
        "createdAt": "2026-01-30T20:00:00Z"
      },
      {
        "version": 5,
        "changeReason": "Nueva decisión sobre arquitectura",
        "author": "jane",
        "createdAt": "2026-01-28T14:00:00Z"
      }
    ]
  }
}
```

---

### Analytics y Métricas

#### Estadísticas del Proyecto
```http
GET /projects/:projectId/stats
```

**Response 200**
```json
{
  "success": true,
  "data": {
    "documents": {
      "total": 12,
      "byType": {
        "txt": 5,
        "openapi": 4,
        "plantuml": 3
      },
      "totalSize": 245000
    },
    "chunks": {
      "total": 156,
      "avgPerDocument": 13
    },
    "queries": {
      "total": 128,
      "thisWeek": 23,
      "avgLatencyMs": 1200,
      "cacheHitRate": 0.15
    },
    "knowledge": {
      "coverage": 0.75,
      "gaps": 3,
      "lastUpdated": "2026-01-30T18:00:00Z"
    }
  }
}
```

---

#### Logs de Consulta
```http
GET /projects/:projectId/queries

?limit=20&offset=0&startDate=2026-01-01&endDate=2026-01-31
```

**Response 200**
```json
{
  "success": true,
  "data": {
    "queries": [
      {
        "id": "uuid",
        "query": "¿Cómo funciona...?",
        "confidence": 0.95,
        "latencyMs": 1450,
        "createdAt": "2026-01-30T20:00:00Z"
      }
    ]
  }
}
```

---

## WebSocket (Futuro)

Para actualizaciones en tiempo real:

```
ws://localhost:3000/ws/projects/:projectId

# Eventos:
- document.processing
- document.indexed
- document.error
- query.completed
- state.updated
```

---

## Rate Limiting

```http
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 99
X-RateLimit-Reset: 1706652000
```

Límites MVP:
- 100 requests/minuto por IP
- 10 queries/minuto por proyecto

---

*Última actualización: 2026-01-30*
*Versión: 1.0*
