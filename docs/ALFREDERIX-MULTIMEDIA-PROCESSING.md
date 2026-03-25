# Alfrederix: Adquisición y Procesamiento Multimedia

## Principio Fundamental

> **Adquisición = Local** | **Procesamiento = API/Cloud** | **Almacenamiento = Local**

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    FLUJO DE DATOS MULTIMEDIA                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   FUENTES                    ADQUISICIÓN              PROCESAMIENTO         │
│   (Local)                    (Local)                  (API/Cloud)           │
│                                                                             │
│  ┌───────────┐              ┌──────────────┐         ┌──────────────────┐   │
│  │ YouTube   │─────────────▶│  yt-dlp      │────────▶│ Whisper API      │   │
│  │ URL       │   descarga   │  (local)     │  audio  │ (Groq/Whisper)   │   │
│  └───────────┘              └──────────────┘         └──────────────────┘   │
│                                                             │               │
│  ┌───────────┐              ┌──────────────┐                ▼               │
│  │ Audio URL │─────────────▶│  Download    │────────▶┌──────────────┐      │
│  │ (directa) │              │  (fetch)     │         │ Diarization  │      │
│  └───────────┘              └──────────────┘         │ (Pyannote)   │      │
│                                                      └──────────────┘      │
│  ┌───────────┐              ┌──────────────┐                │               │
│  │ Archivo   │─────────────▶│  File System │───────────────┤               │
│  │ Local     │   (wav,      │  (local)     │               ▼               │
│  │ (wav,     │    ogg,      └──────────────┘        ┌──────────────┐       │
│  │  m4a,     │    m4a)                            │ Embeddings   │       │
│  │  mp3)     │                                      │ (API/Local)  │       │
│  └───────────┘                                      └──────────────┘       │
│                                                            │                │
│                                                            ▼                │
│                                                   ┌──────────────────┐      │
│                                                   │  ALMACENAMIENTO  │      │
│                                                   │  (Local)         │      │
│                                                   │  ├─ Vector DB    │      │
│                                                   │  ├─ Knowledge G. │      │
│                                                   │  └─ Metadata     │      │
│                                                   └──────────────────┘      │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Adquisición Local (Sin Dependencia de APIs Externas)

### 1. YouTube Audio Extraction

**Herramienta**: yt-dlp (descarga local, no requiere API key)

```typescript
// src/alfrederix/ingestion/sources/youtube.source.ts
export class YouTubeSource implements AudioSource {
  async extractAudio(url: string, options: ExtractionOptions): Promise<AudioExtraction> {
    // Usa yt-dlp localmente - no depende de API de Google/YouTube
    const command = [
      'yt-dlp',
      '-f', 'bestaudio',           // Mejor calidad de audio
      '--extract-audio',            // Extraer solo audio
      '--audio-format', 'wav',      // Formato WAV para procesamiento
      '--audio-quality', '0',       // Mejor calidad
      '--output', `${tempDir}/%(id)s.%(ext)s`,
      '--write-info-json',          // Metadatos del video
      '--write-thumbnail',          // Thumbnail para contexto visual
      url
    ];
    
    // Ejecuta localmente
    await execa(command);
    
    return {
      audioPath: `${tempDir}/${videoId}.wav`,
      metadata: await this.parseMetadata(`${tempDir}/${videoId}.info.json`),
      duration: metadata.duration,
      title: metadata.title,
      description: metadata.description,
      channel: metadata.channel,
      uploadDate: metadata.upload_date,
    };
  }
}
```

**Ventajas**:
- ✅ Sin límites de API de YouTube
- ✅ Sin costos por descarga
- ✅ Metadatos completos
- ✅ Thumbnails disponibles
- ✅ Transcripciones automáticas (si existen) como bonus

### 2. Audio URLs Directas

```typescript
// src/alfrederix/ingestion/sources/url-audio.source.ts
export class URLAudioSource implements AudioSource {
  async extractAudio(url: string): Promise<AudioExtraction> {
    // Descarga directa vía fetch/stream
    const response = await fetch(url);
    const buffer = await response.arrayBuffer();
    
    // Detectar formato del Content-Type o extensión
    const format = this.detectFormat(url, response.headers);
    
    // Convertir a WAV estándar si es necesario (usando ffmpeg local)
    const wavPath = await this.convertToWav(buffer, format);
    
    return {
      audioPath: wavPath,
      sourceUrl: url,
      format: 'wav',
      downloadedAt: new Date(),
    };
  }
}
```

**Formatos soportados**:
- WAV (nativo)
- OGG/Vorbis
- M4A/AAC
- MP3
- FLAC
- WebM audio

### 3. Archivos Locales

```typescript
// src/alfrederix/ingestion/sources/local-file.source.ts
export class LocalFileSource implements AudioSource {
  async extractAudio(filePath: string): Promise<AudioExtraction> {
    // Validar archivo existe
    // Detectar formato
    // Normalizar a WAV si es necesario
    // Extraer metadatos (ffprobe)
    
    return {
      audioPath: normalizedPath,
      originalPath: filePath,
      format: detectedFormat,
      size: fileStats.size,
      duration: metadata.duration,
      sampleRate: metadata.sampleRate,
      channels: metadata.channels,
    };
  }
}
```

---

## Procesamiento por API (STT + Diarización)

### Opciones de APIs de Transcripción

| API | Costo | Diarización | Latencia | Calidad | Requiere GPU Local |
|-----|-------|-------------|----------|---------|-------------------|
| **Groq Whisper** | $0.04/hora (turbo) | ❌ No | ~100ms | ⭐⭐⭐⭐ | ❌ No |
| **Groq Whisper Large** | $0.111/hora | ❌ No | ~200ms | ⭐⭐⭐⭐⭐ | ❌ No |
| **WhisperX + Pyannote** (self-hosted) | Solo infraestructura | ✅ Sí | Variable | ⭐⭐⭐⭐⭐ | ✅ Sí |
| **Deepgram Nova-2** | $0.0043/minuto | ✅ Sí | ~100ms | ⭐⭐⭐⭐⭐ | ❌ No |
| **AssemblyAI** | $0.37/hora | ✅ Sí | ~200ms | ⭐⭐⭐⭐⭐ | ❌ No |

### Estrategia Recomendada: API-First con Fallback Local

```typescript
// src/alfrederix/processing/audio-processor.ts
export class AudioProcessor {
  private primaryAPI: TranscriptionAPI;
  private fallbackAPI?: TranscriptionAPI;
  private localProcessor?: LocalWhisperProcessor;
  
  constructor(config: ProcessorConfig) {
    // API primaria: Groq Whisper (rápida, barata)
    this.primaryAPI = new GroqTranscriptionAPI({
      apiKey: config.groqApiKey,
      model: 'whisper-large-v3-turbo', // rápido y económico
    });
    
    // Fallback: Whisper local si las APIs fallan
    if (config.enableLocalFallback) {
      this.localProcessor = new LocalWhisperProcessor({
        model: 'base', // modelo ligero para fallback
      });
    }
  }
  
  async process(audioPath: string, options: ProcessOptions): Promise<ProcessedAudio> {
    // Paso 1: Transcripción
    let transcription: TranscriptionResult;
    
    try {
      transcription = await this.primaryAPI.transcribe(audioPath, {
        language: options.language,
        responseFormat: 'verbose_json',
        timestampGranularities: ['word', 'segment'],
      });
    } catch (error) {
      if (this.localProcessor) {
        transcription = await this.localProcessor.transcribe(audioPath);
      } else {
        throw error;
      }
    }
    
    // Paso 2: Diarización (si se requiere y API no lo incluye)
    if (options.enableDiarization && !this.primaryAPI.supportsDiarization) {
      const diarization = await this.runDiarization(audioPath);
      transcription = this.mergeTranscriptionWithDiarization(transcription, diarization);
    }
    
    // Paso 3: Segmentación por locutor
    const segments = this.segmentBySpeaker(transcription);
    
    return {
      segments,
      fullText: transcription.text,
      speakers: this.extractUniqueSpeakers(segments),
      metadata: {
        duration: transcription.duration,
        language: transcription.language,
        confidence: transcription.confidence,
      },
    };
  }
}
```

### Implementación con Groq (Recomendada)

```typescript
// src/alfrederix/processing/apis/groq-transcription.ts
export class GroqTranscriptionAPI implements TranscriptionAPI {
  async transcribe(audioPath: string, options: TranscribeOptions): Promise<TranscriptionResult> {
    const client = new Groq({ apiKey: this.apiKey });
    
    // El archivo se envía a la API de Groq para procesamiento
    const fileStream = createReadStream(audioPath);
    
    const transcription = await client.audio.transcriptions.create({
      file: fileStream,
      model: options.model || 'whisper-large-v3-turbo',
      language: options.language,
      response_format: 'verbose_json',
      timestamp_granularities: ['word', 'segment'],
      prompt: options.prompt, // Contexto para mejorar precisión
    });
    
    return {
      text: transcription.text,
      segments: transcription.segments.map(s => ({
        start: s.start,
        end: s.end,
        text: s.text,
        words: s.words?.map(w => ({
          word: w.word,
          start: w.start,
          end: w.end,
        })),
      })),
      language: transcription.language,
      duration: transcription.duration,
    };
  }
  
  get supportsDiarization(): boolean {
    return false; // Groq Whisper no soporta diarización nativa
  }
}
```

### Diarización con Pyannote (API o Local)

```typescript
// src/alfrederix/processing/diarization/pyannote-diarization.ts
export class PyannoteDiarization {
  async diarize(audioPath: string): Promise<DiarizationResult> {
    // Opción A: HuggingFace Inference API (cloud)
    // Opción B: Self-hosted en servidor con GPU
    // Opción C: Local (requiere GPU potente)
    
    const diarization = await this.runPipeline(audioPath);
    
    return {
      segments: diarization.map(d => ({
        speaker: d.speaker,
        start: d.start,
        end: d.end,
        confidence: d.confidence,
      })),
      speakerCount: new Set(diarization.map(d => d.speaker)).size,
    };
  }
}
```

---

## Integración de YouTube + Transcripción

```typescript
// src/alfrederix/ingestion/youtube-processor.ts
export class YouTubeProcessor {
  constructor(
    private youtubeSource: YouTubeSource,
    private audioProcessor: AudioProcessor,
    private contentEnricher: ContentEnricher,
  ) {}
  
  async processYouTubeVideo(url: string, projectId: string): Promise<IngestionResult> {
    // 1. ADQUISICIÓN LOCAL
    console.log('📥 Descargando audio de YouTube...');
    const extraction = await this.youtubeSource.extractAudio(url, {
      quality: 'best',
      format: 'wav',
    });
    
    // 2. PROCESAMIENTO POR API
    console.log('🎯 Enviando a API de transcripción...');
    const processed = await this.audioProcessor.process(extraction.audioPath, {
      language: 'es', // Auto-detectar o especificar
      enableDiarization: true,
      prompt: `Contexto: ${extraction.title}\n${extraction.description?.slice(0, 200)}`,
    });
    
    // 3. ENRIQUECIMIENTO DE CONTENIDO
    console.log('🧠 Analizando contenido...');
    const enriched = await this.contentEnricher.enrich({
      transcript: processed,
      videoMetadata: extraction.metadata,
      thumbnail: extraction.thumbnailPath,
    });
    
    // 4. ALMACENAMIENTO LOCAL
    console.log('💾 Almacenando en Knowledge Graph...');
    const document = await this.storeInKnowledgeBase({
      projectId,
      source: 'youtube',
      sourceUrl: url,
      title: extraction.title,
      content: enriched.segments,
      metadata: {
        channel: extraction.channel,
        uploadDate: extraction.uploadDate,
        duration: extraction.duration,
        speakers: processed.speakers,
        topics: enriched.topics,
        entities: enriched.entities,
      },
    });
    
    // 5. LIMPIEZA
    await this.cleanup(extraction.audioPath);
    
    return {
      documentId: document.id,
      chunksCreated: document.chunks.length,
      speakers: processed.speakers.length,
      duration: extraction.duration,
    };
  }
}
```

---

## Arquitectura de Repositorios Separados

El usuario solicita separar Alfrederix en múltiples repositorios:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    ESTRUCTURA DE REPOSITORIOS                               │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │                    alfrederix-constructor (Meta Repo)                 │  │
│  │  ├─ README.md              # Documentación de construcción            │  │
│  │  ├─ docker-compose.yml     # Orquestación completa                    │  │
│  │  ├─ Makefile               # Scripts de construcción                  │  │
│  │  ├─ .gitmodules            # Referencias a sub-repos                  │  │
│  │  └─ scripts/               # Scripts de setup y deploy                │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                    │                                        │
│         ┌──────────────────────────┼──────────────────────────┐              │
│         ▼                          ▼                          ▼              │
│  ┌─────────────┐          ┌─────────────────┐        ┌─────────────────┐     │
│  │  alfrederix │          │  alfrederix-ui  │        │ alfrederix-cli  │     │
│  │   -core     │          │   (Frontend)    │        │   (CLI Tool)    │     │
│  │             │          │                 │        │                 │     │
│  │  Motor de   │◀────────▶│  Vue.js SPA     │        │  Bun/Node CLI   │     │
│  │  inferencia │   API    │  Independiente  │        │  Standalone     │     │
│  │  y conoc.   │          │                 │        │                 │     │
│  │             │          │  Despliegue:    │        │  Despliegue:    │     │
│  │  Stack:     │          │  - Vercel       │        │  - npm/bun      │     │
│  │  - Bun/TS   │          │  - Netlify      │        │  - Homebrew     │     │
│  │  - Neo4j    │          │  - Self-hosted  │        │  - Docker       │     │
│  │  - LanceDB  │          │                 │        │                 │     │
│  │  - SQLite   │          │  Consume:       │        │  Consume:       │     │
│  │             │          │  - Alfrederix   │        │  - Alfrederix   │     │
│  │  Expone:    │          │    API          │        │    API (opt)    │     │
│  │  - REST API │          │                 │        │  - O Core local │     │
│  │  - GraphQL  │          │                 │        │                 │     │
│  │  - gRPC     │          │                 │        │                 │     │
│  │  - MCP      │          │                 │        │                 │     │
│  │             │          │                 │        │                 │     │
│  │  Despliegue:│          │                 │        │                 │     │
│  │  - Docker   │          │                 │        │                 │     │
│  │  - Cloud    │          │                 │        │                 │     │
│  │  - On-prem  │          │                 │        │                 │     │
│  └─────────────┘          └─────────────────┘        └─────────────────┘     │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Repositorio: `alfrederix-core`

```
alfrederix-core/
├── README.md
├── package.json
├── tsconfig.json
├── docker/
│   ├── Dockerfile
│   ├── docker-compose.yml
│   └── entrypoint.sh
├── src/
│   ├── index.ts                    # Exporta createAlfrederix()
│   ├── server.ts                   # HTTP server entry point
│   ├── cli.ts                      # CLI entry point
│   ├── core/
│   │   ├── ingestion/
│   │   │   ├── sources/
│   │   │   │   ├── youtube.source.ts
│   │   │   │   ├── url-audio.source.ts
│   │   │   │   └── local-file.source.ts
│   │   │   ├── youtube-processor.ts
│   │   │   └── index.ts
│   │   ├── processing/
│   │   │   ├── apis/
│   │   │   │   ├── groq-transcription.ts
│   │   │   │   ├── deepgram-transcription.ts
│   │   │   │   └── assemblyai-transcription.ts
│   │   │   ├── diarization/
│   │   │   │   └── pyannote-diarization.ts
│   │   │   ├── audio-processor.ts
│   │   │   └── index.ts
│   │   ├── storage/
│   │   │   ├── vector-store.ts
│   │   │   ├── knowledge-graph.ts
│   │   │   └── metadata-store.ts
│   │   ├── retrieval/
│   │   ├── generation/
│   │   └── knowledge/
│   ├── api/
│   │   ├── rest/
│   │   ├── graphql/
│   │   └── mcp/
│   └── types/
├── tests/
└── docs/
    ├── API.md
    ├── DEPLOYMENT.md
    └── CONFIGURATION.md
```

### Repositorio: `alfrederix-ui`

```
alfrederix-ui/
├── README.md
├── package.json
├── vite.config.ts
├── src/
│   ├── main.ts
│   ├── App.vue
│   ├── components/
│   ├── views/
│   ├── stores/
│   ├── services/
│   │   └── api.ts              # Cliente API para alfrederix-core
│   └── types/
├── public/
└── docs/
    └── DEPLOYMENT.md           # Guía para deploy en Vercel/Netlify
```

### Repositorio: `alfrederix-cli`

```
alfrederix-cli/
├── README.md
├── package.json
├── bin/
│   └── alfrederix
├── src/
│   ├── index.ts                # Entry point CLI
│   ├── commands/
│   │   ├── init.ts
│   │   ├── ingest.ts
│   │   ├── query.ts
│   │   └── config.ts
│   ├── client/
│   │   └── api-client.ts       # HTTP client para alfrederix-core
│   └── utils/
└── docs/
    └── INSTALL.md
```

### Repositorio: `alfrederix-constructor` (Meta)

```
alfrederix-constructor/
├── README.md
├── docker-compose.yml          # Compose completo con todos los servicios
├── Makefile
├── .gitmodules
├── scripts/
│   ├── setup.sh               # Script de setup inicial
│   ├── build.sh               # Build de todos los componentes
│   └── deploy.sh              # Deploy a producción
└── docs/
    ├── ARCHITECTURE.md
    ├── SELF_HOSTING.md
    └── CLOUD_DEPLOYMENT.md
```

---

## Roadmap de Cloud Processing (Futuro)

Aunque inicialmente el procesamiento es por API externas, se deja preparada la arquitectura para migrar a procesamiento propio en cloud:

```
Fase 1: API-First (Actual)
┌─────────────────────────────────────────────────────┐
│  Alfrederix Core                                    │
│  ├─ Adquisición: Local (yt-dlp, download)          │
│  ├─ Procesamiento: APIs externas (Groq, etc)       │
│  └─ Almacenamiento: Local                          │
└─────────────────────────────────────────────────────┘

Fase 2: Hybrid (Futuro cercano)
┌─────────────────────────────────────────────────────┐
│  Alfrederix Core                                    │
│  ├─ Adquisición: Local                             │
│  ├─ Procesamiento: APIs + Workers cloud (opcional) │
│  │   ├─ Transcripción: GPU cloud propio            │
│  │   └─ Embeddings: API/local                      │
│  └─ Almacenamiento: Local/Cloud                    │
└─────────────────────────────────────────────────────┘

Fase 3: Full Cloud (Escalado)
┌─────────────────────────────────────────────────────┐
│  Alfrederix Core (Kubernetes)                       │
│  ├─ Adquisición: Workers distribuidos              │
│  ├─ Procesamiento: GPU cluster propio              │
│  ├─ Almacenamiento: S3 + Neo4j Aura + Pinecone     │
│  └─ CDN para assets                                │
└─────────────────────────────────────────────────────┘
```

### Workers de Procesamiento (Arquitectura preparada)

```typescript
// src/alfrederix/processing/workers/transcription-worker.ts
// Esta interfaz permite cambiar de API a workers propios sin cambiar el core

export interface TranscriptionWorker {
  process(job: TranscriptionJob): Promise<TranscriptionResult>;
}

// Implementación actual: API externa
export class APITranscriptionWorker implements TranscriptionWorker {
  async process(job: TranscriptionJob): Promise<TranscriptionResult> {
    return this.groqAPI.transcribe(job.audioPath);
  }
}

// Implementación futura: Worker propio en GPU
export class GPUTranscriptionWorker implements TranscriptionWorker {
  constructor(private gpuCluster: GPUCluster) {}
  
  async process(job: TranscriptionJob): Promise<TranscriptionResult> {
    // Enviar a worker en GPU cloud propia
    return this.gpuCluster.submitJob({
      type: 'transcription',
      model: 'whisper-large-v3',
      audioPath: job.audioPath,
    });
  }
}
```

---

## Costos Estimados

### Escenario: Procesamiento 100 horas de audio/mes

| Componente | Solución | Costo Estimado/mes |
|------------|----------|-------------------|
| **Adquisición** | yt-dlp local | $0 (infraestructura propia) |
| **Transcripción** | Groq Whisper Turbo | $4.00 (100h × $0.04) |
| **Diarización** | Pyannote local (GPU) | $50-100 (instancia GPU cloud) |
| **Embeddings** | Local (Xenova) | $0 |
| **Almacenamiento** | Local | $0 |
| **TOTAL** | | **$54-104/mes** |

Comparación: Usar AssemblyAI para todo = $37/mes (sin diarización) o $74/mes (con diarización)

---

## Conclusión

Esta arquitectura proporciona:

1. **Independencia de adquisición**: No dependemos de APIs de Google/YouTube
2. **Flexibilidad de procesamiento**: Podemos usar APIs externas o migrar a propio
3. **Escalabilidad**: Arquitectura preparada para crecer a procesamiento cloud
4. **Separación de responsabilidades**: Repos independientes para cada componente
5. **Costos controlados**: Empezamos con APIs económicas, escalar cuando justifique
