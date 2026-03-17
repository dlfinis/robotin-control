#!/usr/bin/env bun
/**
 * Ejemplo de uso de LangGraph.js Integration
 * 
 * Demuestra cómo usar el nuevo sistema basado en LangGraph
 * comparado con el sistema legacy.
 */

import { 
  executeQuery, 
  executeWorkflow,
  createLangGraphAdapter,
  compareEngines 
} from "@/core/langgraph";

async function main() {
  console.log("🚀 LangGraph.js Integration Demo\n");
  
  const query = "What is the main topic of this project?";
  const projectId = "demo-project";
  
  // Ejemplo 1: Usar LangGraph directamente
  console.log("1️⃣  Usando LangGraph.js:");
  console.log("   Query:", query);
  
  try {
    const langgraphResult = await executeQuery(query, projectId, {
      enableVerification: true,
    });
    
    console.log("   ✓ Respuesta recibida");
    console.log("   Confidence:", (langgraphResult.confidence * 100).toFixed(1) + "%");
    console.log("   Sources:", langgraphResult.sources.length);
    console.log("   Steps:", langgraphResult.reasoningSteps.length);
    console.log("   Time:", langgraphResult.executionTime + "ms");
  } catch (error) {
    console.error("   ✗ Error:", error);
  }
  
  console.log("\n" + "─".repeat(60) + "\n");
  
  // Ejemplo 2: Usar LlamaIndex Workflows
  console.log("2️⃣  Usando LlamaIndex Workflows:");
  console.log("   Query:", query);
  
  try {
    const workflowResult = await executeWorkflow(query, projectId);
    
    console.log("   ✓ Respuesta recibida");
    console.log("   Confidence:", (workflowResult.confidence * 100).toFixed(1) + "%");
    console.log("   Sources:", workflowResult.sources.length);
  } catch (error) {
    console.error("   ✗ Error:", error);
  }
  
  console.log("\n" + "─".repeat(60) + "\n");
  
  // Ejemplo 3: Usar el Adaptador (compatible con API existente)
  console.log("3️⃣  Usando Adapter (compatible con API existente):");
  
  const adapter = createLangGraphAdapter({
    engine: "langgraph",
    enableVerification: true,
  });
  
  try {
    const adaptedResult = await adapter.query(query, {
      projectId,
      reasoningVisibility: "visible",
    });
    
    console.log("   ✓ Respuesta recibida");
    console.log("   Success:", adaptedResult.success);
    console.log("   Confidence:", adaptedResult.confidence);
    console.log("   Answer preview:", adaptedResult.answer.substring(0, 100) + "...");
    
    if (adaptedResult.metadata.reasoningSteps) {
      console.log("   Reasoning steps:", adaptedResult.metadata.reasoningSteps.length);
    }
  } catch (error) {
    console.error("   ✗ Error:", error);
  }
  
  console.log("\n" + "─".repeat(60) + "\n");
  
  // Ejemplo 4: Comparar ambos engines
  console.log("4️⃣  Comparando ambos engines:");
  console.log("   Query:", query);
  console.log("   Comparando...");
  
  try {
    const comparison = await compareEngines(query, projectId);
    
    console.log("\n   LangGraph.js:");
    console.log("     - Confidence:", (comparison.langgraph.confidence * 100).toFixed(1) + "%");
    console.log("     - Sources:", comparison.langgraph.sources.length);
    console.log("     - Time:", comparison.langgraph.executionTime + "ms");
    
    console.log("\n   LlamaIndex Workflows:");
    console.log("     - Confidence:", (comparison.llamaindex.confidence * 100).toFixed(1) + "%");
    console.log("     - Sources:", comparison.llamaindex.sources.length);
    
    // Calcular similitud de respuestas (simplificado)
    const lgFirstWord = comparison.langgraph.answer.split(" ")[0];
    const liFirstWord = comparison.llamaindex.answer.split(" ")[0];
    console.log("\n   Similitud:", lgFirstWord === liFirstWord ? "Alta (misma intención)" : "Diferente");
  } catch (error) {
    console.error("   ✗ Error:", error);
  }
  
  console.log("\n" + "=".repeat(60));
  console.log("✅ Demo completado");
  console.log("=".repeat(60) + "\n");
  
  console.log("💡 Próximos pasos:");
  console.log("   1. Integrar con API routes existentes");
  console.log("   2. Configurar llama-deploy para producción");
  console.log("   3. Agregar LangSmith para observabilidad");
  console.log("   4. Implementar human-in-the-loop\n");
}

// Ejecutar si se llama directamente
if (import.meta.main) {
  main().catch(console.error);
}
