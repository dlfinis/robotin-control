# Estrategia de Respuesta Híbrida: Documentos + Síntesis

## Resumen Ejecutivo

Robotin Control implementa un enfoque híbrido para la generación de respuestas que balancea **grounding en documentos** con **capacidad de síntesis e interrelación**. El objetivo es evitar alucinaciones manteniendo la capacidad de ofrecer respuestas enriquecidas cuando los documentos son insuficientes.

**Proporción objetivo**: 70% conocimiento documental / 30% síntesis del modelo  
**Nivel de aprendizaje**: Por proyecto (contexto compartido)  
**Mecanismo anti-alucinación**: Validación cruzada + límites explícitos + transparencia total

---

## Filosofía del Enfoque Híbrido

### La Analogía del Experto Humano

Un consultor experto no lee el mismo documento 10 veces durante una conversación. Sin embargo:
- **Recuerda** lo ya discutido (memoria conversacional)
- **Conecta** conceptos entre diferentes fuentes (síntesis)
- **Amplía** con su conocimiento del dominio cuando es apropiado
- **Declara** cuando no tiene suficiente información

El modelo debe comportarse de manera similar: usar los documentos como **fuente primaria** pero con capacidad de **enriquecimiento controlado**.

---

## Arquitectura de Capas de Conocimiento

```
┌─────────────────────────────────────────────────────────────┐
│  CAPA 3: SÍNTESIS E INTERRELACIÓN (Máx 30%)                │
│  ├── Conexión de conceptos entre documentos                 │
│  ├── Explicación de términos técnicos no definidos          │
│  ├── Ejemplos ilustrativos adicionales                      │
│  └── Contextualización con conocimiento del dominio         │
├─────────────────────────────────────────────────────────────┤
│  CAPA 2: CONTEXTO CONVERSACIONAL                           │
│  ├── Historial reciente (últimos 4-6 mensajes)              │
│  ├── Temas ya discutidos en la sesión                       │
│  └── Preguntas/respondidas previas                          │
├─────────────────────────────────────────────────────────────┤
│  CAPA 1: BASE DOCUMENTAL (Mín 70%)                         │
│  ├── Chunks relevantes recuperados por RAG                  │
│  ├── Citas explícitas [1], [2], etc.                        │
│  └── Metadata de fuentes (autor, fecha, versión)            │
└─────────────────────────────────────────────────────────────┘
```

---

## Reglas de Decisión del Modelo

### Árbol de Decisión por Cobertura Documental

```
¿Los documentos responden completamente la pregunta?
│
├── SÍ (Cobertura ≥ 90%)
│   └── Responder con 100% documentos
│       └── Citas explícitas, sin síntesis adicional
│
└── NO (Cobertura < 90%)
    └── ¿En qué medida?
        │
        ├── 70-89% (Casi completo)
        │   └── Documentos + síntesis mínima de conexión
        │       └── "[Conexión: Este concepto se relaciona con...]"
        │
        ├── 40-69% (Parcial)
        │   └── Documentos + síntesis significativa
        │       └── "[Ampliación: Los documentos mencionan X. 
        │            Adicionalmente, en el dominio se considera...]"
        │
        ├── 10-39% (Mínimo)
        │   └── Documentos + disclaimer fuerte + síntesis
        │       └── "[Advertencia: Los documentos solo mencionan 
        │            brevemente X. Según conocimiento general...]"
        │
        └── 0-9% (Nulo)
            └── Indicar insuficiencia explícita
                └── "Los documentos no contienen información sobre X. 
                     ¿Desea que busque en conocimiento general?"
```

### Prompt de Sistema para el Modelo

```markdown
Eres un asistente experto con acceso a documentos específicos de un proyecto.
Tu objetivo es responder basándote PRIMARIAMENTE en los documentos, pero puedes
enriquecer la respuesta con síntesis cuando sea apropiado.

=== CONTEXTO DE DOCUMENTOS (FUENTE PRIMARIA) ===
{relevant_chunks}
=== FIN DEL CONTEXTO ===

ESTRUCTURA DE RESPUESTA:

1. BASE DOCUMENTAL (70-100% de la respuesta)
   - Usa ÚNICAMENTE la información del CONTEXTO arriba
   - Cita fuentes usando [1], [2], etc.
   - Prioriza información explícita sobre inferencias

2. SÍNTESIS E INTERRELACIÓN (0-30% de la respuesta, opcional)
   
   PUEDES añadir conocimiento externo PARA:
   - Conectar conceptos entre múltiples documentos
   - Explicar términos técnicos no definidos en los docs
   - Proporcionar ejemplos que ilustren los conceptos del doc
   - Situar la información en contexto del dominio
   
   REGLAS para síntesis:
   - NUNCA contradigas los documentos
   - NUNCA inventes estadísticas o datos específicos
   - INDICA explícitamente: "[Síntesis: ...]" o "[Conexión: ...]"
   - Mantén la síntesis bajo el 30% de la respuesta total

3. HONESTIDAD EPISTÉMICA
   
   Si los documentos son insuficientes (< 40% cobertura):
   - Declara explícitamente: "Los documentos no cubren este tema en profundidad"
   - Ofrece: "Puedo responder con conocimiento general si lo deseas"
   - NO inventes que los documentos dicen algo que no dicen

4. CUANDO TE PREGUNTEN SOBRE TU CORPUS
   
   - Indica: "Respondo basándome en los documentos cargados en este proyecto"
   - Lista los documentos disponibles
   - NO digas que no tienes acceso a documentos

EJEMPLOS DE RESPUESTAS:

✓ BUENA (100% documentos):
"Según el documento [1], las técnicas de cierre incluyen el cierre directo 
y el cierre por alternativa. El autor recomienda usar el cierre directo 
cuando..."

✓ BUENA (Documentos + síntesis):
"Los documentos describen el método SPIN [1][2] para ventas consultivas. 
[Conexión: Este método se complementa con las técnicas de cierre 
 mencionadas en [3], creando un flujo completo desde la prospección 
 hasta el cierre. En la práctica, esto significa...]"

✗ MALA (Alucinación):
"El libro menciona que el 85% de los vendedores usan estas técnicas..."
[No hay estadísticas en los documentos]

✗ MALA (Falso negativo):
"No tengo acceso a documentos sobre este tema..."
[Los documentos están en el contexto proporcionado]
```

---

## Mecanismos Anti-Alucinación

### 1. Validación Cruzada

Antes de incluir síntesis, el modelo verifica:

```typescript
interface SynthesisValidation {
  // ¿La síntesis es coherente con el espíritu de los documentos?
  coherenceCheck: boolean;
  
  // ¿No contradice explícitamente ningún documento?
  contradictionCheck: boolean;
  
  // ¿Está dentro del dominio temático de los documentos?
  domainAlignment: boolean;
  
  // ¿El nivel de certeza es apropiado?
  certaintyLevel: 'fact' | 'inference' | 'opinion';
}
```

### 2. Límites Explícitos

El modelo NO PUEDE:
- Inventar estadísticas, fechas o números específicos
- Atribuir citas a autores mencionados en los documentos
- Afirmar que "los documentos dicen X" cuando no es así
- Usar conocimiento general para temas que los documentos deberían cubrir

El modelo PUEDE:
- Conectar conceptos entre diferentes partes de los documentos
- Explicar términos técnicos usando definiciones estándar del dominio
- Proporcionar ejemplos hipotéticos que ilustren conceptos
- Indicar relaciones lógicas entre ideas presentadas

### 3. Transparencia Obligatoria

Toda síntesis debe estar claramente marcada:

| Tipo de aporte | Marcador | Ejemplo |
|----------------|----------|---------|
| Conexión entre docs | `[Conexión: ...]` | "[Conexión: Esto complementa lo dicho en [2] sobre...]" |
| Explicación de término | `[Definición: ...]` | "[Definición: El término 'prospecto' se refiere a...]" |
| Ejemplo ilustrativo | `[Ejemplo: ...]` | "[Ejemplo: Si un cliente dice X, responderías Y...]" |
| Contexto de dominio | `[Contexto: ...]` | "[Contexto: En ventas B2B, esto se conoce como...]" |
| Inferencia lógica | `[Inferencia: ...]` | "[Inferencia: De [1] y [2] se deduce que...]" |

---

## Medición de Calidad

### Métricas de Seguimiento

| Métrica | Método de medición | Umbral objetivo |
|---------|-------------------|-----------------|
| **Cobertura documental** | Auto-evaluación del modelo + auditoría | ≥ 70% |
| **Tasa de follow-ups** | Conteo de preguntas de clarificación | < 20% |
| **Thumbs down** | Feedback explícito del usuario | < 5% |
| **Coherencia** | Evaluación de consistencia entre respuestas | > 95% |
| **Transparencia** | Presencia de marcadores [Síntesis: ...] cuando aplica | 100% |

### Detección de Problemas

**Señal de alarma: Alta tasa de follow-ups**
- Indica que las respuestas no están siendo completas o claras
- Puede significar síntesis insuficiente o excesiva

**Señal de alarma: Thumbs down frecuentes**
- Indica alucinaciones o información incorrecta
- Requiere revisión del prompt o ajuste de temperatura

**Señal de alarma: Inconsistencias entre respuestas**
- Indica que el modelo no está usando consistentemente los documentos
- Puede requerir ajuste en la recuperación de chunks

---

## Filtrado de Conocimiento: Protección contra Contaminación

### El Problema

Sin filtrado, el knowledge graph puede contaminarse con información irrelevante:

```
Proyecto: "El Arte de Vender"
    │
    ├── Conversación válida: "¿Qué es SPIN?"
    │   └── Entidades: [SPIN, ventas, prospecto] ✅
    │
    └── Conversación off-topic: "¿Cómo entreno a mi perro?"
        └── Entidades: [perro, entrenamiento, mascota] ❌
        
Resultado sin filtrado: SPIN → perro (relación falsa)
```

### Solución: Filtrado Semántico de Tres Capas

#### Capa 1: Detección de Tema Central del Proyecto

```typescript
// Extraer embedding del tema central a partir de documentos
const projectThemeEmbedding = extractThemeFromDocuments(documents);
// Ej: "ventas técnicas cierre prospecto negociación método"
```

#### Capa 2: Evaluación de Relevancia por Interacción

```typescript
interface RelevanceAssessment {
  similarity: number;        // 0.0 - 1.0
  isOnTopic: boolean;        // similarity >= 0.72
  confidence: 'high' | 'medium' | 'low';
  suggestedAction: 'enrich_kg' | 'general_mode' | 'suggest_new_project';
}

function assessRelevance(
  query: string,
  response: string,
  projectTheme: number[]
): RelevanceAssessment {
  const interactionText = `${query} ${response}`;
  const interactionEmbedding = embed(interactionText);
  const similarity = cosineSimilarity(interactionEmbedding, projectTheme);
  
  return {
    similarity,
    isOnTopic: similarity >= 0.72,  // Umbral balanceado-conservador
    confidence: similarity >= 0.85 ? 'high' : similarity >= 0.72 ? 'medium' : 'low',
    suggestedAction: similarity >= 0.72 ? 'enrich_kg' : 
                     similarity >= 0.50 ? 'general_mode' : 
                     'suggest_new_project'
  };
}
```

#### Capa 3: Grafo Temporal por Conversación

```
Proyecto "El Arte de Vender"
├── Grafo Base (Documentos) - PERMANENTE
│   └── SPIN → ventas → cierre → seguimiento
│
├── Sesión #1: "Técnicas de cierre"
│   └── Grafo Temporal
│   └── Entidades: [cierre alternativo, objeciones]
│   └── Relevancia: 0.89 → CONSOLIDAR al grafo base
│
└── Sesión #2: "Mi perro y las ventas"
    └── Grafo Temporal
    └── Entidades: [perro, entrenamiento]
    └── Relevancia: 0.23 → DESCARTAR, modo general
```

### Manejo de Off-Topic

| Relevancia | Acción | Modo | Enriquece KG |
|------------|--------|------|--------------|
| ≥ 0.85 | Alta | Respuesta documentada + síntesis | ✅ Sí |
| 0.72 - 0.84 | Media | Respuesta documentada | ✅ Sí |
| 0.50 - 0.71 | Baja | **Modo conversación general** | ❌ No |
| < 0.50 | Muy baja | Sugerir nuevo proyecto | ❌ No |

### Modo Conversación General

Cuando la relevancia está entre 0.50-0.71, el sistema:

1. **Responde** usando conocimiento general del modelo
2. **NO enriquece** el knowledge graph del proyecto
3. **NO guarda** en memoria a largo plazo
4. **Mantiene** coherencia conversacional básica

```markdown
Usuario: "¿Cómo entreno a mi perro?"

🤖 Asistente:
"Los documentos de este proyecto se enfocan en técnicas de ventas, 
no en entrenamiento de mascotas. Sin embargo, puedo responderte 
basándome en conocimiento general:

[Respuesta sobre entrenamiento de perros]

💡 Nota: Esta conversación no añade conocimiento al proyecto 
'El Arte de Vender'."
```

### Conexiones Débiles (Weak Links)

Las conexiones con relevancia 0.65-0.71 se mantienen pero marcadas:

```typescript
interface WeakLink {
  source: string;
  target: string;
  strength: 'strong' | 'medium' | 'weak';
  type: 'explicit' | 'inferred' | 'analogy';
  context: string;  // Ej: "Conexión por analogía: SPIN es como..."
}

// Visualización en el grafo:
// SPIN ──────► cierre (strong)
// SPIN - - - -► psicología (medium)  
// SPIN ·······► comportamiento animal (weak, analogy)
```

**Reglas para conexiones débiles:**
- Se mantienen si son **analogías o metáforas** explícitas
- Se descartan si son **coincidencias semánticas** sin intención
- Se etiquetan siempre con `[Analogía: ...]` o `[Conexión débil: ...]`

### Sugerencia de Nuevo Proyecto

Si detectamos temas recurrentes off-topic:

```typescript
function detectRecurringOffTopic(projectId: string, threshold = 3): boolean {
  const recentInteractions = getOffTopicInteractions(projectId, last7Days);
  const topicClusters = clusterBySimilarity(recentInteractions);
  
  for (const cluster of topicClusters) {
    if (cluster.count >= threshold && cluster.consistency > 0.8) {
      suggestNewProject({
        suggestedName: generateProjectName(cluster.theme),
        extractedDocuments: cluster.interactions,
        confidence: cluster.consistency
      });
      return true;
    }
  }
  return false;
}
```

**Mensaje al usuario:**
```markdown
"He notado que has estado preguntando frecuentemente sobre 
[entrenamiento de mascotas]. Esto está fuera del alcance del 
proyecto actual 'El Arte de Vender'.

¿Te gustaría:
1. Crear un nuevo proyecto para este tema
2. Continuar en modo conversación general
3. Volver a los documentos de ventas"
```

### Parámetros Configurados

| Parámetro | Valor | Justificación |
|-----------|-------|---------------|
| **Umbral on-topic** | 0.72 | Balanceado-conservador: evita contaminación sin perder conexiones válidas |
| **Umbral modo general** | 0.50 | Permite conversaciones relacionadas pero no centrales |
| **Umbral sugerir proyecto** | < 0.50 | Tema claramente diferente |
| **Decay de conexiones débiles** | 7 días | Las analogías no reforzadas se debilitan |
| **Mínimo interacciones para sugerir proyecto** | 3 | Evita falsos positivos |

---

## Aprendizaje por Proyecto

### Concepto

Cada proyecto acumula "conocimiento generado" a través de las interacciones **relevantes**:

```
Proyecto: "El Arte de Vender"
├── Documentos originales (fuente primaria)
│   ├── 01-resumen-libro.md
│   ├── 02-casos-exito.md
│   └── 03-tecnicas-cierre.md
│
└── Conocimiento generado (aprendizaje acumulado)
    ├── Entidades extraídas: [SPIN, prospecto, cierre alternativo...]
    ├── Relaciones descubiertas: [SPIN → cierre consultivo]
    ├── Ejemplos generados: [Escenario A, Escenario B...]
    └── Preguntas frecuentes: ["¿Cómo aplicar SPIN en ventas B2B?"]
```

### Implementación

1. **Extracción de entidades**: De cada conversación, identificar conceptos clave
2. **Construcción de relaciones**: Conectar entidades mencionadas juntas
3. **Enriquecimiento de búsqueda**: Incluir conocimiento generado en futuras recuperaciones
4. **Detección de gaps**: Identificar temas frecuentemente preguntados pero no cubiertos

### Evidencia en la Plataforma

El usuario ve el aprendizaje a través de:

- **Sugerencias contextuales**: "Basado en conversaciones previas, también podría interesarte..."
- **Respuestas más ricas**: Conexiones que no estaban explícitas en documentos originales
- **Detección de inconsistencias**: "Nota: En una conversación previa se mencionó X, que parece diferente de Y"
- **Knowledge Graph evolutivo**: Nodos y relaciones que crecen con el uso

---

## Casos de Uso y Ejemplos

### Caso 1: Documento Completo

**Pregunta**: "¿Qué es el método SPIN?"

**Documentos**: Cubren SPIN en detalle

**Respuesta**:
```
El método SPIN es una técnica de ventas consultivas descrita en [1] 
y [2]. Consiste en cuatro tipos de preguntas:

1. Situación (Situation): Preguntas sobre el contexto actual
2. Problema (Problem): Preguntas sobre dificultades
3. Implicación (Implication): Preguntas sobre consecuencias
4. Necesidad (Need-payoff): Preguntas sobre el valor de resolver

Según [1], este método fue desarrollado por Neil Rackham y es 
especialmente efectivo en ventas B2B complejas.
```
*(100% documentos, 0% síntesis)*

### Caso 2: Documentos Parciales + Síntesis

**Pregunta**: "¿Cómo se relaciona SPIN con las técnicas de cierre?"

**Documentos**: SPIN está en [1], técnicas de cierre en [2], pero no la relación explícita

**Respuesta**:
```
Los documentos describen el método SPIN [1] y las técnicas de 
cierre [2] por separado.

[Conexión: SPIN prepara el terreno para el cierre. Mientras SPIN 
estructura la conversación para descubrir necesidades, las técnicas 
de cierre (directo, alternativa, supuesto) se aplican una vez 
identificada la necesidad. En la práctica, un vendedor usaría SPIN 
durante la mayor parte de la conversación y aplicaría una técnica 
de cierre solo cuando el cliente haya expresado claramente su 
necesidad.]

Esto crea un flujo completo: SPIN → Identificación de necesidad → 
Cierre → Seguimiento.
```
*(~60% documentos, ~40% síntesis - pero síntesis es conexión lógica válida)*

### Caso 3: Documentos Insuficientes

**Pregunta**: "¿Qué dice el libro sobre ventas digitales?"

**Documentos**: No mencionan ventas digitales (publicación de 2010)

**Respuesta**:
```
[Advertencia: Los documentos no contienen información sobre ventas 
digitales o ventas online. El libro "El Arte de Vender" [1] fue 
publicado en 2010 y se enfoca en ventas presenciales y telefónicas.]

¿Desea que:
1. Busque en conocimiento general sobre ventas digitales
2. Analice cómo los principios del libro podrían aplicarse a ventas digitales
3. Indique que no tengo información suficiente para responder
```
*(Transparencia total, ofrecimiento de opciones)*

---

## Implementación Técnica

### Flujo de Procesamiento

```typescript
async function generateResponse(query: string, context: RequestContext): Promise<Response> {
  // 1. Expandir query con contexto conversacional
  const expandedQuery = expandWithConversationContext(query, context.history);
  
  // 2. Recuperar chunks relevantes (RAG)
  const relevantChunks = await retrieveChunks(expandedQuery, context.projectId);
  
  // 3. Calcular cobertura estimada
  const coverage = estimateCoverage(query, relevantChunks);
  
  // 4. Construir prompt según cobertura
  const systemPrompt = buildHybridPrompt(relevantChunks, coverage);
  
  // 5. Generar respuesta
  const response = await llm.chat({
    system: systemPrompt,
    messages: context.history.slice(-4),
    user: query
  });
  
  // 6. Validar respuesta
  const validation = validateResponse(response, relevantChunks);
  
  // 7. Si falla validación, regenerar con prompt más estricto
  if (!validation.passed) {
    return regenerateWithStricterPrompt(query, relevantChunks);
  }
  
  // 8. Evaluar relevancia para el knowledge graph
  const relevance = await assessRelevance(query, response, context.projectId);
  
  // 9. Actualizar knowledge graph SOLO si es relevante
  if (relevance.isOnTopic) {
    await updateProjectKnowledge(context.projectId, query, response, relevantChunks, relevance);
  } else if (relevance.suggestedAction === 'suggest_new_project') {
    await trackOffTopicInteraction(context.projectId, query, relevance);
    await checkForNewProjectSuggestion(context.projectId);
  }
  
  return {
    content: response,
    mode: relevance.isOnTopic ? 'project_knowledge' : 'general_conversation',
    relevance: relevance.similarity
  };
}
```

### Componentes Clave

| Componente | Responsabilidad |
|------------|-----------------|
| `QueryExpander` | Añade contexto conversacional a la query |
| `ChunkRetriever` | Recupera chunks relevantes usando embeddings + keywords |
| `CoverageEstimator` | Estima qué porcentaje de la pregunta cubren los docs |
| `PromptBuilder` | Construye el system prompt según cobertura |
| `ResponseValidator` | Verifica que la respuesta respeta las reglas |
| `RelevanceAssessor` | Calcula similitud semántica con el tema del proyecto |
| `KnowledgeGraphUpdater` | Extrae entidades/relaciones y actualiza el grafo (solo on-topic) |
| `OffTopicTracker` | Detecta patrones de conversaciones off-topic |

---

## Casos de Uso: Filtrado de Conocimiento

### Caso A: Interacción On-Topic (Relevancia 0.85)

**Proyecto**: "El Arte de Vender"  
**Pregunta**: "¿Cómo manejo objeciones de precio usando SPIN?"

**Análisis**:
- Similitud con tema del proyecto: 0.87
- Decisión: Enriquecer knowledge graph
- Modo: Respuesta documentada + síntesis

**Respuesta**:
```markdown
Los documentos describen el método SPIN [1] y mencionan objeciones 
comunes [2], aunque no la conexión explícita.

[Conexión: SPIN puede anticipar objeciones de precio. Durante las 
preguntas de Implicación, el vendedor ayuda al cliente a ver el 
costo de NO resolver el problema, haciendo que el precio parezca 
una inversión necesaria.]

Pasos específicos:
1. Preguntas de Situación: Entender el presupuesto actual
2. Preguntas de Problema: Identificar costos del problema actual  
3. Preguntas de Implicación: Amplificar el costo de no actuar
4. Preguntas de Necesidad: El valor de la solución vs. el costo

Esto alinea con el principio de "vender el valor, no el precio" 
mencionado en [2].
```

**Resultado**: KG enriquecido con conexión SPIN ↔ objeciones

---

### Caso B: Interacción Off-Topic (Relevancia 0.45)

**Proyecto**: "El Arte de Vender"  
**Pregunta**: "¿Qué alimento le doy a mi perro?"

**Análisis**:
- Similitud con tema del proyecto: 0.23
- Decisión: Modo conversación general
- Modo: NO enriquecer knowledge graph

**Respuesta**:
```markdown
Los documentos de este proyecto se enfocan en técnicas de ventas, 
no en cuidado de mascotas.

[Respuesta basada en conocimiento general sobre alimentación canina]

💡 Esta conversación no añade conocimiento al proyecto "El Arte de 
Vender" porque está fuera del dominio temático.
```

**Resultado**: Knowledge graph NO modificado

---

### Caso C: Conexión Débil por Analogía (Relevancia 0.68)

**Proyecto**: "El Arte de Vender"  
**Pregunta**: "¿Cómo se compara el cierre de ventas con el entrenamiento de animales?"

**Análisis**:
- Similitud con tema del proyecto: 0.68
- Decisión: Enriquecer KG con marca de conexión débil
- Tipo: Analogía explícita

**Respuesta**:
```markdown
Los documentos describen técnicas de cierre [1][2].

[Analogía: El cierre de ventas tiene paralelos con el condicionamiento 
operante. En ambos casos:
- Se busca una acción específica del "sujeto" (cliente/animal)
- Se usa refuerzo positivo (beneficios del producto / recompensa)
- El timing es crítico (cuándo pedir el cierre / cuándo recompensar)

Sin embargo, diferencias importantes:
- Los clientes tienen agencia y toman decisiones racionales
- Las ventas implican relación a largo plazo, no solo transacción]

Nota: Esta es una analogía ilustrativa, no una técnica documentada.
```

**Resultado**: KG enriquecido con:
```
cierre ──[analogy: timing crítico]──► condicionamiento
       ──[analogy: refuerzo positivo]──► condicionamiento
```
Marcado como `type: 'analogy'`, `strength: 'weak'`

---

### Caso D: Sugerencia de Nuevo Proyecto

**Proyecto**: "El Arte de Vender"  
**Historial reciente**:
1. "¿Cómo entreno a mi perro?" (relevancia: 0.23)
2. "¿Qué collar es mejor para adiestramiento?" (relevancia: 0.31)
3. "¿Cómo enseño 'sentado' a un cachorro?" (relevancia: 0.28)

**Análisis**:
- 3 interacciones off-topic en 7 días
- Tema consistente: adiestramiento canino
- Similitud entre consultas: 0.89

**Acción del sistema**:
```markdown
He notado que has estado preguntando frecuentemente sobre 
adiestramiento de perros. Esto está fuera del alcance del 
proyecto actual "El Arte de Vender".

¿Te gustaría:

1. 🐕 **Crear un nuevo proyecto** "Adiestramiento Canino"
   - Podrías subir guías, videos, o notas de entrenamiento
   - Tendrías un asistente especializado en este tema

2. 💬 **Continuar en modo conversación general**
   - Puedo responder preguntas sueltas
   - Sin memoria ni acumulación de conocimiento

3. 📚 **Volver a los documentos de ventas**
   - Continuar con "El Arte de Vender"
```

**Resultado**: Usuario crea nuevo proyecto → Knowledge graphs separados

---

## Conclusión

La estrategia híbrida de Robotin Control busca el punto óptimo entre:

- **Grounding** (evitar alucinaciones) ← Prioridad #1
- **Utilidad** (respuestas completas y enriquecidas) ← Prioridad #2  
- **Transparencia** (usuario sabe qué viene de dónde) ← Prioridad #3

El modelo actúa como un **experto consultor** que:
1. Lee y comprende los documentos del proyecto
2. Mantiene memoria de la conversación
3. Puede conectar ideas y aportar contexto
4. Siempre declara sus fuentes y limitaciones
5. Aprende y mejora con cada interacción

---

*Documento creado: 2026-02-07*  
*Última actualización: 2026-02-07*  
*Versión: 1.1*  
*Estado: Especificación completa con filtrado de conocimiento*
