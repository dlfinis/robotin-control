# Llama-Deploy Dockerfile
# Construye el servicio de queries como microservicio

FROM oven/bun:1.3.10-alpine AS base

# Instalar dependencias necesarias
RUN apk add --no-cache nodejs npm

WORKDIR /app

# Copiar archivos de configuración
COPY package.json bun.lock ./

# Instalar dependencias
RUN bun install --frozen-lockfile

# Copiar código fuente
COPY src ./src
COPY tsconfig.json ./
COPY .env ./

# Etapa de construcción
FROM base AS builder

# Compilar TypeScript
RUN bun build src/core/langgraph/index.ts --outdir=dist --target=bun

# Etapa de producción
FROM oven/bun:1.3.10-alpine AS production

WORKDIR /app

# Copiar dependencias y build
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./
COPY src/core/langgraph/llamadeploy/deployment.yaml ./

# Variables de entorno
ENV NODE_ENV=production
ENV LLAMADEPLOY_PORT=8000

# Puerto expuesto
EXPOSE 8000 8080 9090

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD bun run -e "fetch('http://localhost:8000/health').then(r => r.ok ? process.exit(0) : process.exit(1))"

# Comando de inicio
CMD ["bun", "run", "llamaindex", "deploy", "--config", "deployment.yaml"]
