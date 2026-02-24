# ⌨️ Especificación Técnica: CLI (Command Line Interface)

## Principios de Diseño

> "CLI poderoso pero simple. Cada comando hace una cosa bien."

---

## Nombre del Comando

```bash
robotin
```

Alias sugerido: `rt`

---

## Estructura de Comandos

```
robotin
├── init              # Inicializar proyecto
├── project, proj     # Gestión de proyectos
│   ├── list, ls
│   ├── create, new
│   ├── switch, sw
│   ├── delete, rm
│   └── info
├── add               # Agregar documentos
├── documents, docs   # Listar documentos
│   ├── list, ls
│   ├── show
│   └── delete, rm
├── query, q, ask     # Realizar consultas
├── chat              # Modo conversación interactivo
├── sessions          # Gestión de sesiones
│   ├── list, ls
│   ├── resume
│   └── delete, rm
├── status            # Estado del proyecto actual
├── config            # Configuración
│   ├── get
│   ├── set
│   └── list
└── version, -v, --version
```

---

## Comandos Detallados

### `robotin init`

Inicializa un nuevo proyecto en el directorio actual.

```bash
robotin init [nombre] [opciones]
```

**Opciones:**
```
-n, --name <nombre>      Nombre del proyecto
-d, --description <desc> Descripción
--default                Establecer como proyecto por defecto
-h, --help               Mostrar ayuda
```

**Ejemplos:**
```bash
# Inicializar con wizard interactivo
robotin init

# Inicializar directo
robotin init "Sistema de Pagos" --description "API de pagos"
```

**Salida:**
```
✓ Proyecto "Sistema de Pagos" creado
  ID: proj_abc123
  Ubicación: ~/.robotin/projects/proj_abc123
  
  Próximos pasos:
  1. Agrega documentos: robotin add <archivo>
  2. Realiza consultas: robotin query "¿Qué necesito saber?"
```

---

### `robotin project`

Gestión de proyectos.

#### `robotin project list`
```bash
robotin project list [opciones]
```

**Opciones:**
```
--json    Salida en formato JSON
```

**Salida:**
```
PROYECTOS

  Nombre              Documentos  Última actividad  
  ─────────────────────────────────────────────────
→ Sistema de Pagos    12 docs     hace 2 horas      
  Blog API            5 docs      hace 3 días       
  Auth Service        8 docs      hace 1 semana     

  → Proyecto activo
```

#### `robotin project create`
```bash
robotin project create <nombre> [opciones]
```

**Opciones:**
```
-d, --description <desc>  Descripción
-s, --switch              Cambiar a este proyecto
```

#### `robotin project switch`
```bash
robotin project switch <nombre-o-id>
```

**Salida:**
```
✓ Cambiado a proyecto "Blog API"
  5 documentos indexados
  Última consulta: hace 2 horas
```

#### `robotin project delete`
```bash
robotin project delete <nombre-o-id> [opciones]
```

**Opciones:**
```
-f, --force    No pedir confirmación
```

**Salida:**
```
⚠️  Estás a punto de eliminar "Blog API" y todos sus datos.

   5 documentos serán eliminados permanentemente.

¿Continuar? [y/N] y

✓ Proyecto "Blog API" eliminado
```

---

### `robotin add`

Agrega documentos al proyecto actual.

```bash
robotin add <archivo-o-directorio> [opciones]
```

**Opciones:**
```
-p, --project <id>       Proyecto destino (si no es el actual)
-t, --type <tipo>        Forzar tipo (txt|openapi|plantuml)
-w, --watch              Observar cambios y re-indexar
--metadata <json>        Metadata adicional
-h, --help               Mostrar ayuda
```

**Ejemplos:**
```bash
# Agregar archivo
robotin add ./docs/api.yaml

# Agregar directorio completo
robotin add ./docs/

# Agregar con metadata
robotin add ./payment.yaml --metadata '{"author":"john","version":"2.0"}'

# Observar cambios
robotin add ./docs/ --watch
```

**Salida (archivo único):**
```
📄 Procesando: api.yaml
   Tipo: OpenAPI 3.0
   Tamaño: 15.2 KB
   
   [████████████████████] 100%
   
✓ Indexado en 2.3s
  24 chunks generados
  156 tokens estimados
```

**Salida (directorio):**
```
📁 Procesando 12 archivos en ./docs/

  ✓ README.txt        (12 chunks)
  ✓ api.yaml          (24 chunks)
  ✓ architecture.puml (8 chunks)
  ✓ ...
  
  ─────────────────────────────
  Total: 12 archivos, 156 chunks
  Tiempo: 8.5s
```

---

### `robotin documents`

Gestión de documentos.

#### `robotin documents list`
```bash
robotin documents list [opciones]
```

**Opciones:**
```
-t, --type <tipo>    Filtrar por tipo
-s, --status <est>   Filtrar por estado
--json               Salida JSON
```

**Salida:**
```
DOCUMENTOS (12)

  Nombre              Tipo      Estado     Chunks  Tamaño   
  ──────────────────────────────────────────────────────────
  api.yaml            OpenAPI   ✓ index    24      15.2 KB  
  README.txt          Texto     ✓ index    12      5.4 KB   
  auth.puml           PlantUML  ✓ index    8       3.1 KB   
  legacy.txt          Texto     ⚠ error    -       2.8 KB   

  Leyenda: ✓ index  ⏳ processing  ⚠ error
```

#### `robotin documents show`
```bash
robotin documents show <nombre-o-id>
```

**Salida:**
```
📄 api.yaml

  ID:         doc_abc123
  Tipo:       OpenAPI 3.0
  Tamaño:     15.2 KB
  Estado:     ✓ index
  Chunks:     24
  Tokens:     ~1,534
  
  Metadata:
    Título:    Payment API
    Versión:   3.0.0
    Endpoints: 8
  
  Procesado:  2026-01-20 10:00:05
  
  Chunks:
  #1  [0-245]    POST /payments      
  #2  [246-512]  GET /payments/{id}  
  ...
```

#### `robotin documents delete`
```bash
robotin documents delete <nombre-o-id> [opciones]
```

**Opciones:**
```
-f, --force    No pedir confirmación
```

---

### `robotin query`

Realiza una consulta al sistema.

```bash
robotin query <pregunta> [opciones]
```

**Opciones:**
```
-p, --project <id>       Proyecto (si no es el actual)
-s, --session <id>       Sesión de conversación
-m, --mode <modo>        Modo: macro|micro|auto
--no-sources             Ocultar fuentes
--json                   Salida JSON
-h, --help               Mostrar ayuda
```

**Ejemplos:**
```bash
# Consulta simple
robotin query "¿Cómo funciona el sistema de pagos?"

# Modo macro (overview)
robotin query "Dame overview del sistema" --mode macro

# Modo micro (detalles)
robotin query "Explica el endpoint POST /payments" --mode micro
```

**Salida:**
```
🔍 ¿Cómo funciona el sistema de pagos?

El sistema de pagos utiliza Stripe como procesador principal. 
Consta de tres componentes:

1. API Gateway - Recibe requests y valida autenticación
2. Payment Service - Orquesta el flujo de pago
3. Stripe Integration - Comunicación con Stripe API

Base de datos: PostgreSQL para persistencia, Redis para cache.
Timeout configurado: 30 segundos.

─────────────────────────────────────
📚 Fuentes (5):
  1. api.yaml (chunks #1, #3, #7)
  2. architecture.puml (chunk #2)
  3. README.txt (chunk #5)

💡 Confianza: 95%
⏱️  Latencia: 1.2s
```

---

### `robotin chat`

Modo conversación interactivo.

```bash
robotin chat [opciones]
```

**Opciones:**
```
-p, --project <id>       Proyecto (si no es el actual)
-s, --session <id>       Reanudar sesión existente
--no-context             Iniciar sin contexto previo
```

**Ejemplo de sesión:**
```
$ robotin chat

🤖 Robotin Control - Modo conversación
Proyecto: Sistema de Pagos
Sesión: chat_xyz789

Comandos especiales:
  /macro    - Modo overview
  /micro    - Modo detallado
  /sources  - Mostrar/ocultar fuentes
  /save     - Guardar sesión con nombre
  /clear    - Limpiar contexto
  /quit     - Salir

─────────────────────────────────────

Tú: ¿Cómo funciona el sistema de pagos?

Robotin: El sistema de pagos utiliza Stripe como procesador...
         [respuesta completa]
         
Tú: ¿Y qué pasa si falla?

Robotin: Si el pago falla, el sistema implementa...
         [respuesta con contexto previo]
         
Tú: /sources

[Mostrando fuentes en cada respuesta...]

Tú: /quit

✓ Sesión guardada. Hasta luego!
```

---

### `robotin sessions`

Gestión de sesiones de conversación.

#### `robotin sessions list`
```bash
robotin sessions list [opciones]
```

**Salida:**
```
SESIONES

  Nombre                        Mensajes  Última actividad  
  ───────────────────────────────────────────────────────────
→ Consulta sobre autenticación  12        hace 2 horas      
  Dudas de arquitectura         8         ayer              
  Onboarding nuevo dev          24        hace 3 días       

  → Sesión activa
```

#### `robotin sessions resume`
```bash
robotin sessions resume <id-o-nombre>
```

**Salida:**
```
✓ Sesión reanudada: "Consulta sobre autenticación"
  12 mensajes previos cargados
  
Robotin: ¿En qué más puedo ayudarte sobre autenticación?
```

---

### `robotin status`

Muestra estado del proyecto actual.

```bash
robotin status [opciones]
```

**Opciones:**
```
--json    Salida JSON
```

**Salida:**
```
📊 ESTADO DEL PROYECTO: Sistema de Pagos

  Documentos:     12 (11 ✓ | 0 ⏳ | 1 ⚠)
  Chunks:         156
  Sesiones:       5
  Consultas:      128
  
  Cobertura:      ████████████░░░░░░░░ 75%
  
  ⚠️  Gaps detectados:
     • Manejo de errores no documentado
     • Estrategia de retry sin definir
     • Límites de rate limiting no especificados
  
  Última actividad: hace 2 horas
  Versión del índice: v1.2.3
```

---

### `robotin config`

Gestión de configuración.

#### `robotin config list`
```bash
robotin config list
```

**Salida:**
```
CONFIGURACIÓN

  General:
    defaultProject    Sistema de Pagos
    logLevel          info
    
  Procesamiento:
    chunkSize         512
    chunkOverlap      50
    embeddingModel    Xenova/all-MiniLM-L6-v2
    
  LLM:
    provider          ollama
    model             llama2:7b
    fallbackProvider  openai
    temperature       0
```

#### `robotin config get`
```bash
robotin config get <clave>

# Ejemplo:
robotin config get chunkSize
# → 512
```

#### `robotin config set`
```bash
robotin config set <clave> <valor>

# Ejemplo:
robotin config set chunkSize 1024
# → ✓ Configuración actualizada
```

---

## Variables de Entorno

El CLI respeta las siguientes variables:

```bash
ROBOTIN_DATA_DIR        # Directorio de datos (~/.robotin)
ROBOTIN_DEFAULT_PROJECT # ID de proyecto por defecto
ROBOTIN_LOG_LEVEL       # debug | info | warn | error
ROBOTIN_OLLAMA_HOST     # http://localhost:11434
ROBOTIN_OPENAI_KEY      # sk-...
```

---

## Configuración Global

Archivo: `~/.robotin/config.json`

```json
{
  "version": "1.0.0",
  "defaultProject": "proj_abc123",
  "logLevel": "info",
  "processing": {
    "chunkSize": 512,
    "chunkOverlap": 50,
    "embeddingModel": "Xenova/all-MiniLM-L6-v2"
  },
  "llm": {
    "provider": "ollama",
    "model": "llama2:7b",
    "fallbackProvider": "openai",
    "temperature": 0
  },
  "ui": {
    "colors": true,
    "progressBars": true,
    "showSources": true
  }
}
```

---

## Códigos de Salida

| Código | Significado |
|--------|-------------|
| 0 | Éxito |
| 1 | Error genérico |
| 2 | Error de validación de input |
| 3 | Recurso no encontrado |
| 4 | Error de permisos |
| 5 | Servicio no disponible (LLM) |
| 130 | Interrumpido por usuario (Ctrl+C) |

---

*Última actualización: 2026-01-30*
*Versión: 1.0*
