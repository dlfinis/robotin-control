# 🎯 Brief del Proyecto: Robotin Control

## Nombre del Sistema
**Robotin Control** (SCCP - Sistema Cognitivo Contextualizado para Gestión de Proyectos)

---

## Propósito Principal

Crear un asistente cognitivo especializado en proyectos técnicos (arquitectura, ingeniería, diseño, desarrollo de software, etc.) que:

- **Comprenda y recuerde** el contexto único de cada proyecto
- **Responda con fidelidad al conocimiento real** del proyecto, evitando alucinaciones
- **Conecte coherentemente** apuntes, transcripciones, diagramas, definiciones y decisiones
- **Sea determinista**: ante los mismos inputs, produce la misma salida
- **Gestione vacíos de información con honestidad epistémica**

---

## Problema que Resuelve

Los equipos técnicos pierden tiempo buscando información dispersa en:
- Documentos técnicos (PDF, Word, Markdown)
- Transcripciones de reuniones
- Apuntes personales
- Diagramas y planos
- Archivos de definición (BIM, CAD, JSON, YAML)

Los chatbots genéricos **alucinan** o carecen de **contexto específico** del proyecto.

---

## Solución Propuesta

Un sistema de conocimiento persistente que:

1. **Ingesta** y estructura información de múltiples fuentes (TXT, PDF, Word, MD)
2. **Chunking semántico** con LlamaIndex para preservar estructura
3. **Embeddings vectoriales** para búsqueda semántica (no solo keywords)
4. Mantiene un **grafo de conocimiento** conectado
5. Responde basándose **únicamente en fuentes verificables**
6. Declara honestamente cuando **no tiene información**

---

## Diferenciador Clave: Búsqueda Semántica

| Aspecto | Sistemas Tradicionales | Robotin Control |
|---------|----------------------|-----------------|
| Búsqueda | Keywords exactas | **Embeddings semánticos** |
| "¿Qué es vender?" | ❌ "fuera del alcance" | ✅ "ayudar a comprar" |
| Sinónimos | ❌ No detecta | ✅ Detecta automáticamente |
| Contexto | ❌ Palabras exactas | ✅ Significado conceptual |

**Proveedores de Embeddings:**
- 🏠 **all-MiniLM-L6-v2** (local, gratis, 384d) - DEFAULT
- 🌐 **OpenAI** (text-embedding-3-small, 1536d)
- ⚡ **Mistral** (mistral-embed, 1024d)

---

## Usuarios Objetivo

- Arquitectos y diseñadores
- Ingenieros de software
- Gestores de proyectos técnicos
- Equipos de desarrollo
- Consultores técnicos

---

## Éxito del Proyecto

El sistema es exitoso cuando:

| Criterio | Métrica |
|----------|---------|
| ✅ Responde sin alucinar | 100% trazable a fuentes |
| ✅ Mantiene contexto | Entre sesiones, entre usuarios |
| ✅ Detecta vacíos | Proactivamente sugiere documentación |
| ✅ Es determinista | Mismo input = mismo output |
| ✅ Reduce tiempo de búsqueda | -70% vs búsqueda manual |
| ✅ Búsqueda semántica | Encuentra conceptos, no solo palabras |

---

## Alcance Actual (Versión Actual)

### Soporta
- **Formatos**: TXT, Markdown, PDF, Word (via Unstructured)
- **Chunking**: LlamaIndex (sentence, paragraph, markdown)
- **Embeddings**: Local (all-MiniLM), OpenAI, Mistral
- **Búsqueda**: Híbrida (embeddings + keywords)
- **Interfaces**: Web completa (Vue 3 + PrimeVue)
- **Evaluación**: Página de tests sistemáticos

### Features Implementadas
- ✅ Ingesta de documentos con parsing avanzado
- ✅ Chunking semántico con LlamaIndex
- ✅ Embeddings locales (gratis) por defecto
- ✅ Búsqueda semántica híbrida
- ✅ Knowledge Graph por proyecto
- ✅ Streaming de respuestas
- ✅ Evaluación de modelo con tests
- ✅ Settings configurables

---

## Stack Tecnológico Actual

| Capa | Tecnología | Estado |
|------|------------|--------|
| Runtime | **Bun 1.3.8** | ✅ Estable |
| Frontend | **Vue 3.4 + PrimeVue 4.5** | ✅ Actualizado |
| Chunking | **LlamaIndex 0.12.1** | ✅ Nuevo |
| Parsing | **Unstructured 0.30.3** | ✅ Nuevo |
| Embeddings | **all-MiniLM-L6-v2** (local) | ✅ Default |
| Embeddings | OpenAI/Mistral | ✅ Opcional |
| LLM | **DeepSeek API** | ✅ Activo |
| Storage | In-memory (Map) | ⚠️ Temporal |

---

## Instalación y Uso

### Requisitos
- [Bun](https://bun.sh) >= 1.3.8
- 4GB RAM mínimo (para modelo de embeddings local)

### Instalación

```bash
# Clonar repositorio
git clone <repo-url>
cd robotin-control

# Instalar dependencias
bun install
cd web && bun install && cd ..

# Configurar entorno (opcional - para OpenAI/Mistral)
cp .env.example .env.local
# Editar .env.local con tus API keys si quieres usar OpenAI/Mistral

# Ejecutar en desarrollo
bun run dev

# O compilar y ejecutar
bun run build
bun start
```

### Configuración de Embeddings

**Opción 1: Local (Gratis, Default)**
```bash
# No requiere configuración
# Usa all-MiniLM-L6-v2 automáticamente
```

**Opción 2: OpenAI**
```bash
# En .env.local:
EMBEDDING_PROVIDER=openai
OPENAI_API_KEY=sk-...
```

**Opción 3: Mistral**
```bash
# En .env.local:
EMBEDDING_PROVIDER=mistral
MISTRAL_API_KEY=...
```

También configurable desde la UI: Settings → Embeddings Configuration

---

## Uso Básico

1. **Cargar proyecto de ejemplo**: Settings → Load Example Project
2. **Hacer preguntas**: "¿Qué es vender?" → El sistema encontrará "ayudar a comprar"
3. **Evaluar modelo**: Ir a Model Evaluation → Run All Tests
4. **Ver conversation flow**: Run Conversation Test para ver contexto acumulado

---

## Roadmap

### Completado ✅
- Sprint 1-6: Fundación, Ingesta, Query, Contexto, Web, Visualización
- Sprint 7: Embeddings semánticos + Evaluación

### Próximos (Sprint 8+)
- Persistencia de datos (archivo/DB)
- Caché de embeddings
- Métricas de evaluación (precisión, recall)
- Comparación A/B embeddings vs keywords
- Multi-proyecto avanzado

---

## Lecciones Aprendidas

1. **Keywords ≠ Semántica** - Los usuarios preguntan en lenguaje natural
2. **Embeddings locales funcionan** - all-MiniLM es suficiente para la mayoría de casos
3. **Evaluación sistemática es crítica** - Sin tests no sabemos si mejoramos
4. **Chunking semántico > Chunking básico** - LlamaIndex preserva estructura
5. **UX de debug acelera desarrollo** - Copy/paste de resultados, logs visibles
