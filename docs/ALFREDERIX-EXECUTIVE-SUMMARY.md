# Alfrederix: Resumen Ejecutivo

## Propuesta de Arquitectura y Transformación

**Fecha**: Marzo 2026  
**Estado**: Propuesta para aprobación  
**Autor**: Arquitectura de Sistemas  

---

## 1. Contexto y Motivación

### Situación Actual
El sistema RoboRAG actual es un **monolito** que combina:
- Servidor HTTP Bun (~2,500 LOC en `main.ts`)
- Lógica de negocio completa (RAG, embeddings, knowledge graph)
- Servidor de archivos estáticos (SPA Vue.js)
- CLI integrado

**Problemas identificados**:
- Acoplamiento excesivo entre frontend y backend
- No puede desplegarse como servicio independiente
- Escalabilidad limitada
- Dificultad para incorporar nuevas fuentes de datos (YouTube, audio)

### Visión Alfrederix
Transformar RoboRAG en **Alfrederix**: un motor de conocimiento multimodal con RAG 2.0, procesamiento de audio/video, y arquitectura desacoplada.

---

## 2. Principios Arquitectónicos

### 2.1 Separación de Responsabilidades

```
┌─────────────────────────────────────────────────────────────────┐
│                    PRINCIPIO FUNDAMENTAL                        │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│   ADQUISICIÓN      PROCESAMIENTO        ALMACENAMIENTO          │
│     LOCAL      →       API/Cloud    →      LOCAL                │
│                                                                 │
│   • yt-dlp           • Transcripción      • Vector DB           │
│   • Download         • Diarización        • Knowledge G.        │
│   • File system      • Embeddings         • Metadata            │
│                                                                 │
│   ═══════════════════════════════════════════════════════       │
│                                                                 │
│   Ventaja: Control sobre fuentes + Calidad de procesamiento     │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 Estructura de Repositorios

```
┌─────────────────────────────────────────────────────────────────┐
│                 MULTI-REPOSITORIO                               │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│   github.com/alfrederix                                         │
│   ├── alfrederix-core        # Backend API (Bun/TS)            │
│   ├── alfrederix-ui          # Frontend Vue.js                 │
│   ├── alfrederix-cli         # CLI standalone                  │
│   └── alfrederix-constructor # Meta-repo orquestador           │
│                                                                 │
│   Cada repo: independiente, versionable, desplegable            │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 2.3 Tecnologías Clave

| Componente | Tecnología | Justificación |
|------------|------------|---------------|
| **Adquisición** | yt-dlp, ffmpeg | Local, sin límites de API |
| **Transcripción** | Groq Whisper API | $0.04/hora, baja latencia |
| **Diarización** | Pyannote (API/local) | Speaker detection |
| **Embeddings** | Xenova/local | Costo cero |
| **Vector DB** | LanceDB (actual) / Pinecone | Búsqueda semántica |
| **Knowledge Graph** | Neo4j | Razonamiento estructural |
| **API** | Hono/Fastify + Bun | Performance |
| **Frontend** | Vue 3 + TypeScript | Mantenible |

---

## 3. Capacidades Nuevas

### 3.1 Fuentes de Datos

| Fuente | Formato | Adquisición | Procesamiento |
|--------|---------|-------------|---------------|
| **YouTube** | Video/Audio | yt-dlp local | Whisper API + Diarización |
| **Audio URL** | MP3, WAV, OGG, M4A | Download local | Whisper API |
| **Archivos locales** | PDF, DOCX, MD | File system | Parser nativo |
| **Podcasts** | RSS/Audio | Feed fetch + download | Whisper API |

### 3.2 Técnicas RAG 2.0 (del documento de investigación)

```
┌─────────────────────────────────────────────────────────────────┐
│                    RAG 2.0 IMPLEMENTACIÓN                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ✅ Parent-Child Chunks (512/140 chars)                         │
│  ✅ Hybrid Retrieval (BM25 + Vector + RRF)                      │
│  ✅ Recursive RAG (Multi-hop reasoning)                         │
│  ✅ Knowledge Graph (Neo4j)                                     │
│  ✅ Sequential Reasoning (LangGraph)                            │
│  ✅ Anti-Hallucination Stack (CoVe, Citations)                  │
│  🔄 Self-RAG (Decisión autónoma) - Futuro                       │
│  🔄 Agentic RAG (Orquestación) - Futuro                         │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 3.3 Procesamiento de Audio Avanzado

```typescript
// Ejemplo de flujo YouTube
const result = await alfrederix.ingest.youtube({
  url: "https://youtube.com/watch?v=xxx",
  options: {
    transcribe: true,
    diarize: true,        // Detectar locutores
    extractFrames: true,  // Para contexto visual
    language: "auto",     // Auto-detectar idioma
  }
});

// Resultado:
{
  documentId: "uuid",
  segments: [
    { speaker: "SPEAKER_00", text: "...", start: 0.0, end: 5.2 },
    { speaker: "SPEAKER_01", text: "...", start: 5.3, end: 12.1 },
  ],
  entities: ["Machine Learning", "Neural Networks"],
  topics: ["AI", "Education"],
  thumbnail: "/path/to/thumb.jpg",
}
```

---

## 4. Arquitectura de Despliegue

### 4.1 Escenarios Soportados

```
Escenario 1: Desarrollo (Monolito)
┌─────────────────────────────────────┐
│  Alfrederix Core + UI (localhost)   │
│  Port: 3456                         │
│  SQLite + LanceDB (local)           │
└─────────────────────────────────────┘

Escenario 2: Producción API Standalone
┌─────────────────────────────────────┐      ┌──────────────────┐
│  Alfrederix Core (Docker)           │◀────▶│  Frontend        │
│  Port: 3000                         │  API  │  (Vercel)        │
│  Neo4j + LanceDB + API externas     │      │                  │
└─────────────────────────────────────┘      └──────────────────┘

Escenario 3: CLI + API Remota
┌──────────────┐      ┌──────────────────┐
│  CLI Local   │◀────▶│  Alfrederix Core │
│  (Bun/Node)  │  API  │  (Cloud)         │
└──────────────┘      └──────────────────┘
```

### 4.2 Infraestructura Recomendada

```yaml
# docker-compose.production.yml
version: '3.8'
services:
  core:
    image: alfrederix/core:v1.0.0
    environment:
      - NODE_ENV=production
      - DATABASE_URL=postgres://...
      - NEO4J_URI=bolt://neo4j:7687
      - GROQ_API_KEY=${GROQ_API_KEY}
    depends_on:
      - neo4j
      - postgres
      
  neo4j:
    image: neo4j:5-community
    volumes:
      - neo4j-data:/data
      
  postgres:
    image: postgres:16
    volumes:
      - postgres-data:/var/lib/postgresql/data
```

---

## 5. Plan de Implementación

### Fases y Timeline

```
Mes 1: Fundamentos
├── Semana 1-2: Setup repos + Extracción core
│   ├── Crear organización GitHub
│   ├── Migrar código a repos separados
│   └── Setup CI/CD
│
├── Semana 3-4: API Contract + Integración
│   ├── Definir API REST contract
│   ├── Conectar UI con Core vía API
│   └── Tests de integración
│
Mes 2: Capacidades Multimedia
├── Semana 5-6: YouTube + Audio Processing
│   ├── Implementar yt-dlp integration
│   ├── Groq Whisper API integration
│   └── Diarización con Pyannote
│
├── Semana 7-8: Knowledge Graph
│   ├── Setup Neo4j
│   ├── Migrar KG en memoria a Neo4j
│   └── Implementar navegación de grafo
│
Mes 3: RAG 2.0 + Anti-Hallucination
├── Semana 9-10: Técnicas Avanzadas
│   ├── Parent-Child chunking
│   ├── Hybrid retrieval (RRF)
│   └── Recursive RAG
│
├── Semana 11-12: Anti-Hallucination Stack
│   ├── Chain-of-Verification
│   ├── Citations obligatorias
│   └── Temperature adaptativa
│
Mes 4: Polish + Deploy
├── Semana 13-14: Memoria y Personalización
│   ├── User profiles en KG
│   ├── Conversation memory
│   └── Personalización de respuestas
│
├── Semana 15-16: Producción
│   ├── Docker containers
│   ├── Documentación completa
│   └── Deploy a producción
```

### Costos Estimados (100h audio/mes)

| Componente | Solución | Costo/mes |
|------------|----------|-----------|
| Transcripción | Groq Whisper Turbo | $4.00 |
| Diarización | Pyannote local/cloud | $50-100 |
| Embeddings | Local (Xenova) | $0 |
| Neo4j | AuraDB Free / Self-hosted | $0-50 |
| Hosting | VPS / Cloud | $20-100 |
| **Total** | | **$74-254/mes** |

---

## 6. APIs de TTS/STT Investigadas

### Groq (Recomendada para STT)
- **Whisper Large V3 Turbo**: $0.04/hora, 12% WER
- **Whisper Large V3**: $0.111/hora, 10.3% WER
- **Soporte**: Múltiples idiomas, timestamps
- **Límites**: 25MB (free), 100MB (dev) por archivo

### Deepgram Nova-2 (Alternativa)
- **Costo**: $0.0043/minuto (~$0.26/hora)
- **Diarización**: Incluida
- **Latencia**: ~100ms
- **Calidad**: Superior a Whisper en algunos benchmarks

### Alibaba Qwen TTS (Opción China)
- **Modelos**: qwen3-tts-flash, qwen3-tts-instruct-flash
- **Características**: Voice cloning, voice design
- **Región**: Singapur o Beijing
- **SDK**: Python, Java, Node.js

### Xiaomi MiMo-V2-TTS (Nuevo)
- **Training**: 100M horas de datos
- **Features**: Control emocional por descripción natural
- **Capacidades**: Speech + Singing en mismo modelo
- **Estado**: Recién anunciado (Marzo 2026)

---

## 7. Decisiones Clave Pendientes

### 7.1 Tecnología de Diarización

| Opción | Pros | Contras | Recomendación |
|--------|------|---------|---------------|
| **Pyannote API** | Fácil integración | Costo, latencia | Fase inicial |
| **Pyannote Local** | Sin costos operativos | Requiere GPU | Fase media |
| **Deepgram (todo en uno)** | STT + Diarización | Costo más alto | Si presupuesto permite |

### 7.2 Base de Datos Vectorial

| Opción | Pros | Contras | Recomendación |
|--------|------|---------|---------------|
| **LanceDB (actual)** | Local, rápida | Menos features | Mantener por ahora |
| **Pinecone** | Escalable, managed | Costo, vendor lock-in | Evaluar en futuro |
| **Weaviate** | Open source, flexible | Setup complejo | Opción self-hosted |

---

## 8. Riesgos y Mitigaciones

| Riesgo | Impacto | Probabilidad | Mitigación |
|--------|---------|--------------|------------|
| Breaking changes en migración | Alto | Alta | Mantener API v0 durante transición |
| Costos de APIs de transcripción | Medio | Media | Fallback a Whisper local |
| Complejidad Neo4j | Medio | Media | Capacitación, documentación |
| YouTube cambia TOS | Alto | Baja | Múltiples fuentes de backup |
| Calidad diarización | Medio | Media | Validar con tests, fallback manual |

---

## 9. Documentos Relacionados

| Documento | Descripción | Ubicación |
|-----------|-------------|-----------|
| **Architecture Plan** | Plan detallado de arquitectura | `docs/ALFREDERIX-ARCHITECTURE-PLAN.md` |
| **Multimedia Processing** | Estrategia audio/video | `docs/ALFREDERIX-MULTIMEDIA-PROCESSING.md` |
| **Repo Structure** | Estructura de repositorios | `docs/ALFREDERIX-REPO-STRUCTURE.md` |
| **Research Document** | Documento de investigación RAG 2.0 | `docs/Alfrederix_ Motor de Conocimiento...pdf` |

---

## 10. Próximos Pasos

### Inmediatos (Esta semana)
1. [ ] Aprobar propuesta de arquitectura
2. [ ] Crear organización GitHub `alfrederix`
3. [ ] Crear repositorios vacíos con templates
4. [ ] Asignar responsables por componente

### Corto plazo (Mes 1)
1. [ ] Comenzar migración de código (Fase 1)
2. [ ] Setup CI/CD pipelines
3. [ ] Implementar API contract básico
4. [ ] POC de YouTube + Whisper integration

### Mediano plazo (Mes 2-3)
1. [ ] Completar features RAG 2.0
2. [ ] Implementar Neo4j Knowledge Graph
3. [ ] Tests de integración end-to-end
4. [ ] Documentación de API

---

## 11. Conclusión

Alfrederix representa una **evolución arquitectónica significativa**:

✅ **Desacoplamiento**: Backend, Frontend y CLI independientes  
✅ **Escalabilidad**: Cada componente escala por separado  
✅ **Nuevas capacidades**: YouTube, audio, video, diarización  
✅ **RAG 2.0**: Técnicas de vanguardia anti-alucinaciones  
✅ **Flexibilidad**: Local o cloud, según necesidades  

**Inversión requerida**: ~4 meses de desarrollo  
**ROI esperado**: Motor de conocimiento multimodal enterprise-grade  

---

**Recomendación**: Proceder con la implementación. La arquitectura propuesta posiciona a Alfrederix como una solución de vanguardia en el espacio de RAG multimodal.

---

*Documento preparado para revisión y aprobación de stakeholders.*
