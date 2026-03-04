# 🔬 Revisión Tecnológica 2025 - Mejores Opciones para Robotin Control

> Análisis crítico de las tecnologías seleccionadas vs alternativas actuales

---

## 1. Chunking Strategies

### Estado Actual
Usamos chunking por tamaño fijo (512 tokens) con overlap de 50 tokens.

### Mejores Alternativas 2025

| Estrategia | Pros | Contras | Recomendación |
|------------|------|---------|---------------|
| **Semantic Chunking** (actual) | Preserva contexto semántico, detecta código | Puede ser lento en documentos grandes | ✅ Mantener, mejorar |
| **Agentic Chunking** (nuevo) | Usa LLM para decidir cortes óptimos | Costoso, lento | 🟡 Evaluar post-MVP |
| **Hierarchical Chunking** | Múltiples niveles de granularidad | Complejidad alta | 🟡 Para v2.0 |
| **Late Chunking** (Jina AI) | Embeddings a nivel de token luego agrupa | Muy preciso, requiere modelo específico | 🟡 Investigación |

### Recomendación Chunking
```typescript
// Mejora propuesta: Chunking híbrido
interface ChunkingStrategy {
  // Para documentos estructurados (OpenAPI, PlantUML)
  structural: 'preserve-blocks' | 'by-section';
  
  // Para texto libre
  semantic: {
    maxTokens: number;
    overlapTokens: number;
    respectBoundaries: 'sentence' | 'paragraph' | 'section';
  };
  
  // Para código/diagramas
  code: {
    preserveBlocks: boolean;
    minBlockSize: number;
  };
}
```

---

## 2. Embedding Models

### Estado Actual
`Xenova/all-MiniLM-L6-v2` (384 dims, ~80MB)

### Mejores Opciones 2025 (MTEB Leaderboard)

| Modelo | Dim | Tamaño | MTEB Score | Idiomas | Recomendación |
|--------|-----|--------|------------|---------|---------------|
| **BGE-M3** (BAAI) | 1024 | 2.2GB | 72.98 | 100+ | 🥇 **Mejor opción** |
| **GTE-large** (Alibaba) | 1024 | 1.2GB | 72.21 | Multilingüe | 🥈 Alternativa |
| **E5-mistral-7b** | 4096 | 14GB | 72.63 | Inglés | ❌ Demasiado grande |
| **Nomic-Embed-v1.5** | 768 | 550MB | 68.98 | Inglés | 🥉 Balance |
| **all-MiniLM-L6-v2** (actual) | 384 | 80MB | 64.33 | Inglés | ⚠️ Quedó atrás |
| ** multilingual-e5-large** | 1024 | 2.2GB | 69.53 | 100+ | 🟡 Buena opción |

### Análisis BGE-M3 (Recomendado)
```yaml
Ventajas:
  - SOTA en MTEB (Enero 2025)
  - Soporta 100+ idiomas nativamente
  - Dense + Sparse + Multi-vector retrieval
  - Long-context (8192 tokens)
  - ColBERT-style token-level embeddings

Desventajas:
  - 2.2GB (vs 80MB actual)
  - Requiere más RAM
  - Primera carga más lenta

Uso recomendado:
  - Proyectos multilingües
  - Cuando la precisión es crítica
  - Con hardware suficiente (8GB+ RAM)
```

### Implementación Propuesta
```typescript
// src/core/embedder/strategies/
export interface EmbeddingStrategy {
  readonly name: string;
  readonly dimensions: number;
  readonly maxTokens: number;
  readonly multilingual: boolean;
  
  embed(text: string): Promise<Float32Array>;
  embedBatch(texts: string[]): Promise<Float32Array[]>;
}

// Estrategias disponibles
export class BGEM3Strategy implements EmbeddingStrategy { }
export class NomicEmbedStrategy implements EmbeddingStrategy { }
export class MiniLMStrategy implements EmbeddingStrategy { } // Fallback ligero
```

---

## 3. Proveedores de LLM (OpenAI-Compatible)

### Estado Actual
LM Studio (local) + OpenAI (fallback)

### Opciones OpenAI-Compatible 2025

| Proveedor | Modelo Destacado | Precio (1M tokens) | Contexto | Ventaja |
|-----------|------------------|-------------------|----------|---------|
| **DeepSeek** | V3.2-Exp | $0.28 input / $0.42 output | 64K | 🥇 **95% más barato** |
| **Kimi (Moonshot)** | K2.5 | ~$0.50 | 256K | 🥈 Mejor contexto largo |
| **OpenAI** | GPT-4o | $2.50 / $10.00 | 128K | 🥉 Calidad de referencia |
| **Together AI** | Llama 3.3 70B | $0.90 / $0.90 | 128K | Open source |
| **Groq** | Mixtral 8x7B | $0.27 / $0.27 | 32K | Velocidad extrema |

### DeepSeek - Análisis Detallado
```yaml
Precios (Enero 2025):
  DeepSeek-V3.2-Exp:
    input: $0.28 / 1M tokens
    output: $0.42 / 1M tokens
    cache_hit: $0.07 / 1M tokens
  
Comparación vs OpenAI GPT-4o:
  - Input: 9x más barato ($0.28 vs $2.50)
  - Output: 24x más barato ($0.42 vs $10.00)
  
Calidad:
  - MMLU: 87.2% (vs GPT-4 86.6%)
  - HumanEval: 82.6% (vs GPT-4 67%)
  - MATH: 56.3% (vs GPT-4 52.9%)

API: 100% compatible OpenAI
  baseURL: https://api.deepseek.com
  model: deepseek-chat
```

### Kimi (Moonshot) - Análisis Detallado
```yaml
Precios (Enero 2025):
  Kimi-K2.5:
    input: ~$0.50 / 1M tokens
    output: ~$1.50 / 1M tokens

Ventajas únicas:
  - Contexto: 256K tokens (2x GPT-4)
  - Trillion-parameter model
  - Excelente para documentos largos
  - Tool calling nativo
  
API: Compatible OpenAI
  baseURL: https://api.moonshot.cn/v1
  model: kimi-k2.5
```

### Arquitectura de LLM Providers Propuesta
```typescript
// src/core/llm/providers/
interface LLMProvider {
  readonly name: string;
  readonly baseURL: string;
  readonly defaultModel: string;
  readonly maxContext: number;
  
  chat(messages: Message[], options?: LLMOptions): Promise<LLMResponse>;
  isAvailable(): Promise<boolean>;
  estimateCost(tokens: number): number;
}

// Implementaciones
class LMStudioProvider implements LLMProvider { }
class DeepSeekProvider implements LLMProvider { }
class KimiProvider implements LLMProvider { }
class OpenAIProvider implements LLMProvider { }

// Router inteligente
class LLMRouter {
  // Prioridad: Costo > Calidad > Velocidad
  // Fallback automático
  // Balanceo de carga
}
```

---

## 4. Comparación de Costos (Escenario: 1M tokens/día)

| Proveedor | Costo Mensual | Ahorro vs OpenAI |
|-----------|---------------|------------------|
| **DeepSeek** | ~$21 | 90% |
| **Kimi** | ~$60 | 70% |
| **Groq** | ~$16 | 93% |
| **OpenAI** | ~$375 | - |

---

## 5. Recomendaciones de Implementación

### Cambios Inmediatos (Sprint 2/3)

1. **Agregar DeepSeek como provider**
   - Mejor relación calidad/precio
   - Drop-in replacement de OpenAI
   - Ideal para fallback

2. **Agregar Kimi como opción premium**
   - Para documentos muy largos (>100K)
   - Cuando el contexto es crítico

3. **Mejorar chunking**
   - Detectar automáticamente estructura
   - Usar headers como boundaries
   - Preservar tablas y listas

### Cambios Post-MVP

4. **Evaluar BGE-M3**
   - Si necesitamos multilingüe
   - Si el hardware lo permite
   - A/B testing con MiniLM

5. **Implementar LLM Router**
   - Selección automática por costo
   - Fallback en cascada
   - Analytics de uso

---

## 6. Configuración Recomendada Actualizada

```typescript
// src/config/index.ts - Nuevas opciones
const configSchema = z.object({
  // ... existing config
  
  // LLM Providers (prioridad de uso)
  llmProvider: z.enum(['lmstudio', 'deepseek', 'kimi', 'openai']).default('lmstudio'),
  llmFallbackChain: z.array(z.string()).default(['deepseek', 'kimi', 'openai']),
  
  // DeepSeek
  deepseekApiKey: z.string().optional(),
  deepseekModel: z.string().default('deepseek-chat'),
  
  // Kimi
  kimiApiKey: z.string().optional(),
  kimiModel: z.string().default('kimi-k2.5'),
  
  // Embeddings
  embeddingStrategy: z.enum(['minilm', 'bge-m3', 'nomic']).default('minilm'),
  
  // Chunking
  chunkingStrategy: z.enum(['fixed', 'semantic', 'hybrid']).default('hybrid'),
});
```

---

## 7. Decisiones Pendientes

| Decisión | Opciones | Recomendación |
|----------|----------|---------------|
| Embedding default | MiniLM vs BGE-M3 | Mantener MiniLM para MVP, evaluar BGE-M3 en v0.2 |
| LLM primario | LM Studio vs DeepSeek | LM Studio local, DeepSeek fallback cloud |
| Chunking | Fixed vs Hybrid | Implementar hybrid para Sprint 3 |

---

*Revisión realizada: 2026-01-30*
*Próxima revisión: Post-MVP*
