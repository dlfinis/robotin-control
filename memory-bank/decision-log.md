# Registro de Decisiones del Proyecto

## 2026-02-07: Estrategia de Respuesta Híbrida y Filtrado de Conocimiento

### Contexto
Se requería definir cómo el asistente balancea información de documentos con capacidad de síntesis, evitando alucinaciones pero permitiendo respuestas enriquecidas.

### Decisiones Tomadas

#### 1. Proporción Híbrida: 70% Documentos / 30% Síntesis
- **Mínimo documental**: 70% de cada respuesta debe venir de documentos cargados
- **Máximo de síntesis**: 30% puede ser conexiones, explicaciones y contexto del modelo
- **Transparencia obligatoria**: Todo aporte del modelo debe marcarse con `[Síntesis: ...]`, `[Conexión: ...]`, etc.

#### 2. Umbral de Relevancia: 0.72 (Balanceado-Conservador)
| Rango | Acción | Modo |
|-------|--------|------|
| ≥ 0.85 | Alta relevancia | Respuesta documentada + síntesis |
| 0.72 - 0.84 | Media relevancia | Respuesta documentada |
| 0.50 - 0.71 | Baja relevancia | **Modo conversación general** |
| < 0.50 | Muy baja | Sugerir nuevo proyecto |

#### 3. Modo Conversación General
- Responde usando conocimiento del modelo
- **NO** enriquece el knowledge graph del proyecto
- **NO** guarda en memoria a largo plazo
- **Mantiene** coherencia conversacional básica
- Experiencia limpia sin ruido innecesario

#### 4. Conexiones Débiles
- Se mantienen si son **analogías o metáforas explícitas**
- Se etiquetan como `[Analogía: ...]` o `[Conexión débil: ...]`
- Decay de 7 días si no se reafirman
- Visualización diferenciada en el grafo (líneas punteadas)

#### 5. Sugerencia de Nuevo Proyecto
- Trigger: 3+ interacciones off-topic consistentes en 7 días
- Acción: Ofrecer crear proyecto separado
- Beneficio: Knowledge graphs aislados, sin contaminación

### Parámetros Configurados

```typescript
const CONFIG = {
  hybridRatio: {
    documents: 0.70,
    synthesis: 0.30
  },
  relevanceThresholds: {
    onTopic: 0.72,           // Umbral balanceado-conservador
    generalMode: 0.50,       // Mínimo para modo conversación
    suggestProject: 0.50     // Máximo antes de sugerir nuevo proyecto
  },
  weakLinks: {
    decayDays: 7,            // Tiempo de vida de conexiones débiles
    minSimilarity: 0.65      // Mínimo para mantener como débil
  },
  newProjectSuggestion: {
    minInteractions: 3,      // Interacciones antes de sugerir
    timeWindowDays: 7,       // Ventana de tiempo
    minConsistency: 0.80     // Similitud mínima entre temas off-topic
  }
};
```

### Justificación

**¿Por qué 0.72?**
- 0.90 sería demasiado estricto, perdiendo conexiones válidas por analogía
- 0.60 sería permisivo, riesgo de contaminación
- 0.72 es el punto donde se filtran "perros" (0.23) pero se mantienen analogías válidas (0.68-0.75)

**¿Por qué modo conversación general?**
- Permite preguntas tangenciales sin contaminar el grafo
- Usuario puede hacer consultas ocasionales fuera del tema
- Experiencia limpia: solo se notifica si es recurrente

**¿Por qué conexiones débiles?**
- Las analogías son útiles para aprendizaje ("SPIN es como condicionamiento operante")
- El conocimiento humano se construye por asociación
- Con transparencia y decay, el riesgo es mínimo

### Consecuencias

**Positivas:**
- Knowledge graph limpio y relevante
- Respuestas enriquecidas cuando aplica
- Flexibilidad para el usuario
- Transparencia total

**Negativas/Riesgos:**
- Complejidad adicional en implementación
- Requiere embeddings para evaluación de relevancia
- Posible pérdida de conexiones "borderline" válidas

### Alternativas Consideradas

1. **100% documentos siempre** → Rechazado: respuestas pobres, frustración del usuario
2. **Sin filtrado** → Rechazado: contaminación garantizada del grafo
3. **Umbral 0.90 (muy estricto)** → Rechazado: perdería analogías valiosas
4. **Umbral 0.60 (permisivo)** → Rechazado: riesgo alto de contaminación

### Implementación

Ver especificación completa: [`hybrid-response-strategy.md`](./technical-specs/hybrid-response-strategy.md)

Componentes a desarrollar:
- `RelevanceAssessor`: Evaluación semántica de interacciones
- `KnowledgeGraphUpdater`: Actualización condicional del grafo
- `OffTopicTracker`: Detección de patrones off-topic
- `ProjectSuggester`: Sugerencia de nuevos proyectos

---

*Decisión registrada: 2026-02-07*  
*Estado: Aprobada para implementación*
