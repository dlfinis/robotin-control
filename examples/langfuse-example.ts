#!/usr/bin/env bun
/**
 * Ejemplo de uso de Langfuse Observability
 * 
 * Demuestra cómo usar Langfuse para tracing y métricas de LLM
 */

import { 
  getLangfuse, 
  isLangfuseConfigured, 
  QueryTracer,
  createQueryTrace,
  createLLMGeneration,
  scoreResponse,
  shutdownLangfuse 
} from "@/core/observability";

async function main() {
  console.log("🔍 Langfuse Observability Demo\n");
  
  // Verificar configuración
  if (!isLangfuseConfigured()) {
    console.log("⚠️  Langfuse no configurado.");
    console.log("   Configura estas variables de entorno:");
    console.log("   - LANGFUSE_PUBLIC_KEY");
    console.log("   - LANGFUSE_SECRET_KEY");
    console.log("   - LANGFUSE_BASE_URL (opcional, default: cloud.langfuse.com)\n");
    console.log("   O ejecuta Langfuse localmente:");
    console.log("   docker compose up -f docker-compose.langfuse.yml\n");
    return;
  }
  
  console.log("✅ Langfuse configurado correctamente\n");
  
  // Ejemplo 1: Trace simple
  console.log("1️⃣  Creando trace simple...");
  const trace = createQueryTrace("What is RAG?", {
    userId: "user-123",
    projectId: "demo",
  });
  
  if (trace) {
    console.log(`   Trace ID: ${trace.id}`);
    
    // Simular una generación de LLM
    const generation = createLLMGeneration(trace.id, {
      name: "rag_response",
      model: "gpt-4",
      input: "What is RAG?",
      output: "RAG (Retrieval-Augmented Generation) is a technique...",
      usage: {
        inputTokens: 10,
        outputTokens: 50,
        totalTokens: 60,
      },
      metadata: {
        temperature: 0,
        maxTokens: 1024,
      },
    });
    
    if (generation) {
      console.log(`   Generation ID: ${generation.id}`);
    }
    
    // Agregar scores
    scoreResponse(trace.id, "relevance", 0.85, "Muy relevante");
    scoreResponse(trace.id, "hallucination", 0.1, "Sin alucinaciones detectadas");
    
    // Finalizar trace
    trace.update({
      output: "RAG (Retrieval-Augmented Generation) is a technique...",
      metadata: {
        durationMs: 1500,
        sourcesUsed: 3,
      },
    });
    
    console.log("   ✓ Trace completado\n");
  }
  
  // Ejemplo 2: Usar QueryTracer (más completo)
  console.log("2️⃣  Usando QueryTracer (multi-step)...");
  const tracer = new QueryTracer("Compare React vs Vue", {
    userId: "user-456",
    projectId: "demo",
    tags: ["comparison", "frontend"],
  });
  
  // Paso 1: Retrieval
  console.log("   - Paso 1: Retrieval");
  tracer.startStep("retrieval", { query: "Compare React vs Vue" });
  await new Promise(resolve => setTimeout(resolve, 100)); // Simular trabajo
  tracer.logRetrieval({
    query: "Compare React vs Vue",
    resultsCount: 5,
    sources: [
      { id: "doc-1", relevance: 0.92, documentName: "react-guide.md" },
      { id: "doc-2", relevance: 0.88, documentName: "vue-guide.md" },
    ],
    latencyMs: 150,
  });
  tracer.endStep("retrieval", { status: "success", sourcesFound: 5 });
  
  // Paso 2: Analysis
  console.log("   - Paso 2: Analysis");
  tracer.startStep("analysis", { intent: "comparison" });
  await new Promise(resolve => setTimeout(resolve, 50));
  tracer.endStep("analysis", { status: "success", needsMoreContext: false });
  
  // Paso 3: LLM Generation
  console.log("   - Paso 3: LLM Generation");
  tracer.startStep("generation");
  await new Promise(resolve => setTimeout(resolve, 800));
  tracer.logLLMGeneration({
    name: "comparison_response",
    model: "gpt-4",
    input: "Compare React vs Vue based on...",
    output: "React and Vue are both popular JavaScript frameworks...",
    usage: {
      inputTokens: 500,
      outputTokens: 300,
      totalTokens: 800,
    },
    metadata: {
      temperature: 0.2,
    },
  });
  tracer.endStep("generation", { status: "success" });
  
  // Scores finales
  tracer.addScore("confidence", 0.88);
  tracer.addScore("completeness", 0.92);
  tracer.addScore("user_satisfaction", 0.85);
  
  // Finalizar
  tracer.finish("React and Vue are both popular JavaScript frameworks...", {
    totalSources: 5,
    topRelevance: 0.92,
  });
  
  console.log(`   ✓ QueryTracer completado (Trace ID: ${tracer.getTraceId()})\n`);
  
  // Ejemplo 3: Integración con el adaptador observable
  console.log("3️⃣  Usando ObservableQueryAdapter...");
  const { createObservableAdapter } = await import("@/core/langgraph/adapter-observable");
  
  const adapter = createObservableAdapter({
    engine: "langgraph",
    enableTracing: true,
    tags: ["demo", "observability"],
  });
  
  try {
    const result = await adapter.query("What is TypeScript?", {
      projectId: "demo",
      reasoningVisibility: "visible",
    });
    
    console.log(`   ✓ Query ejecutada`);
    console.log(`   - Success: ${result.success}`);
    console.log(`   - Confidence: ${result.confidence}`);
    console.log(`   - Trace ID: ${result.metadata.traceId}`);
    console.log(`   - Sources: ${result.sources.length}`);
    if (result.answer) {
      console.log(`   - Answer preview: ${result.answer.substring(0, 100)}...`);
    }
  } catch (error) {
    console.error("   ✗ Error:", error);
  }
  
  // Flush y shutdown
  console.log("\n📝 Finalizando...");
  await shutdownLangfuse();
  
  console.log("\n" + "=".repeat(60));
  console.log("✅ Demo completado");
  console.log("=".repeat(60) + "\n");
  
  console.log("💡 Ver tus traces en:");
  console.log("   - Cloud: https://cloud.langfuse.com");
  console.log("   - Local: http://localhost:3000 (si ejecutaste docker-compose)\n");
  
  console.log("📊 Métricas disponibles:");
  console.log("   - Latencia por paso");
  console.log("   - Costos y tokens");
  console.log("   - Scores de calidad");
  console.log("   - Trazas completas\n");
}

// Ejecutar si se llama directamente
if (import.meta.main) {
  main().catch(console.error);
}
