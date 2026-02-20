# 🚀 RoboRAG - Monolito SPA

## Arquitectura

```
┌─────────────────────────────────────────┐
│           Bun Process                   │
│  ┌─────────────┐    ┌──────────────┐   │
│  │  Vue 3 SPA  │◄──►│  Core Services│   │
│  │  (PrimeVue) │    │  (Directo)    │   │
│  └─────────────┘    └──────────────┘   │
│         │                                    │
│    ┌────┴────┐                           │
│    │ LanceDB │  ← Vectores               │
│    │ SQLite  │  ← Metadatos              │
│    └─────────┘                           │
└─────────────────────────────────────────┘
```

**Sin servidor HTTP intermedio.** El frontend se comunica directamente con el backend mediante llamadas a funciones.

## Inicio Rápido

```bash
# 1. Instalar dependencias
bun install
cd web && bun install && cd ..

# 2. Build del frontend
bun run build

# 3. Iniciar aplicación
bun run dev
```

La aplicación estará disponible en **http://localhost:3456**

## Desarrollo

```bash
# Modo watch (reinicia automáticamente)
bun run dev:watch
```

## Estructura

```
robotin-control/
├── src/
│   ├── app/              # Entry point del monolito
│   ├── core/             # Servicios del backend
│   │   ├── storage/      # LanceDB + SQLite
│   │   ├── query/        # Query engine
│   │   ├── embedder/     # Embeddings
│   │   └── llm/          # LLM providers
│   └── utils/            # Utilidades
├── web/                  # Frontend Vue 3
│   ├── src/
│   │   ├── views/        # Páginas
│   │   ├── stores/       # Pinia
│   │   └── services/     # API directa
│   └── dist/             # Build output
└── data/                 # Base de datos local
```

## Cómo funciona

1. **Bun** ejecuta `src/app/index.ts`
2. Este archivo:
   - Inicializa los servicios del core (storage, query, etc.)
   - Expone la API globalmente como `window.roboregApi`
   - Sirve el frontend Vue desde `web/dist/`
3. El frontend Vue carga y se comunica con `window.roboregApi` directamente
4. **Sin HTTP, sin CORS, sin puertos separados**

## Ventajas

- ⚡ **Rápido**: Sin overhead de HTTP/WebSocket
- 🎯 **Simple**: Un solo proceso, un solo puerto
- 🔒 **Seguro**: Sin exposición de API externa
- 📦 **Portable**: Un solo ejecutable Bun

## Variables de Entorno

```bash
PORT=3456              # Puerto del servidor
LOG_LEVEL=info         # Nivel de logs
```

## Comandos

```bash
bun run dev         # Iniciar aplicación
bun run dev:watch   # Modo desarrollo con watch
bun run build       # Build del frontend
bun run typecheck   # Verificar tipos
```
