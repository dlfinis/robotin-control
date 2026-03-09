/**
 * Tests de integración para Sequential Thinking
 *
 * Estos tests verifican el flujo completo con datos reales del proyecto
 * "el-arte-de-vender" y la query cruzada específica.
 *
 * Run with: INCLUDE_INTEGRATION=true bun test tests/integration/sequential-thinking
 *
 * @module SequentialThinkingIntegration
 * @since 0.2.0
 */

import { describe, expect, it } from "bun:test";
import { skipIntegration } from "../utils/test-config";
import { requiresSequentialThinking } from "@/core/reasoning";

/**
 * Query cruzada de ejemplo que requiere información de múltiples documentos:
 * - Arte de vender (técnicas de venta)
 * - Vinculación con cliente (relaciones)
 * - IA moderna (tecnología)
 * - Disminución contacto físico (cambios post-pandemia)
 */
const COMPLEX_CROSS_DOCUMENT_QUERY =
	"¿Cómo sería el arte de vender y sus planes de vinculación con el cliente desde la visión moderna que tenemos IA y disminución del contacto físico?";

// Tests que no requieren LLM (siempre ejecutan)
describe("Sequential Thinking - Detección de Complejidad", () => {
	it("debe detectar la query cruzada como compleja", () => {
		const isComplex = requiresSequentialThinking(COMPLEX_CROSS_DOCUMENT_QUERY);
		expect(isComplex).toBe(true);
	});

	it("debe identificar los indicadores específicos de la query", () => {
		const query = COMPLEX_CROSS_DOCUMENT_QUERY.toLowerCase();

		// Verificar que contiene indicadores de complejidad
		expect(query).toMatch(/cómo sería|seria/); // Análisis/síntesis
		expect(query).toMatch(/visión|vision/); // Perspectiva
		expect(query).toMatch(/vinculación|vinculacion/); // Relación
		expect(query.length).toBeGreaterThan(100); // Query larga
	});

	it("debe detectar queries causales", () => {
		expect(requiresSequentialThinking("¿Por qué usamos TypeScript?")).toBe(true);
		expect(requiresSequentialThinking("¿Por qué falló el sistema?")).toBe(true);
	});

	it("debe detectar queries de comparación", () => {
		expect(requiresSequentialThinking("Compara React y Vue")).toBe(true);
		expect(requiresSequentialThinking("A versus B")).toBe(true);
	});

	it("no debe detectar queries simples", () => {
		expect(requiresSequentialThinking("¿Qué es esto?")).toBe(false);
		expect(requiresSequentialThinking("Define API")).toBe(false);
		expect(requiresSequentialThinking("Lista componentes")).toBe(false);
	});
});

// Tests que requieren infraestructura completa (solo con INCLUDE_INTEGRATION=true)
describe.skipIf(skipIntegration())("Sequential Thinking - Ejecución Completa", () => {
	it("debe procesar query compleja con sequential thinking", async () => {
		const { getQueryEngine } = await import("@/core/query");
		const engine = getQueryEngine();

		const result = await engine.query(COMPLEX_CROSS_DOCUMENT_QUERY, {
			reasoningVisibility: "visible",
			forceSequentialThinking: true,
		});

		expect(result.success).toBe(true);
		expect(result.answer).toBeTruthy();
		expect(result.metadata.usedSequentialThinking).toBe(true);
	}, 60000);

	it("debe incluir reasoning cuando visibility='visible'", async () => {
		const { getQueryEngine } = await import("@/core/query");
		const engine = getQueryEngine();

		const result = await engine.query(COMPLEX_CROSS_DOCUMENT_QUERY, {
			reasoningVisibility: "visible",
			forceSequentialThinking: true,
		});

		expect(result.reasoning).toBeDefined();
		expect(result.reasoning!.steps.length).toBeGreaterThanOrEqual(4);
		expect(result.metadata.reasoningConfidence).toBeGreaterThan(0);
	}, 60000);

	it("debe ocultar reasoning cuando visibility='hidden'", async () => {
		const { getQueryEngine } = await import("@/core/query");
		const engine = getQueryEngine();

		const result = await engine.query(COMPLEX_CROSS_DOCUMENT_QUERY, {
			reasoningVisibility: "hidden",
			forceSequentialThinking: true,
		});

		expect(result.reasoning).toBeUndefined();
		expect(result.metadata.usedSequentialThinking).toBe(true);
	}, 60000);

	it("debe incluir pasos de razonamiento en orden correcto", async () => {
		const { getQueryEngine } = await import("@/core/query");
		const engine = getQueryEngine();

		const result = await engine.query(COMPLEX_CROSS_DOCUMENT_QUERY, {
			reasoningVisibility: "visible",
			forceSequentialThinking: true,
		});

		if (!result.reasoning) {
			throw new Error("Reasoning should be defined");
		}

		const steps = result.reasoning.steps;

		// Primer paso debe ser retrieve
		expect(steps[0].action).toBe("retrieve");

		// Debe haber un paso de analyze
		const analyzeStep = steps.find((s) => s.action === "analyze");
		expect(analyzeStep).toBeDefined();

		// Debe haber un paso de synthesize
		const synthesizeStep = steps.find((s) => s.action === "synthesize");
		expect(synthesizeStep).toBeDefined();

		// Debe haber un paso de verify
		const verifyStep = steps.find((s) => s.action === "verify");
		expect(verifyStep).toBeDefined();
	}, 60000);

	it("debe reportar métricas correctas", async () => {
		const { getQueryEngine } = await import("@/core/query");
		const engine = getQueryEngine();

		const result = await engine.query(COMPLEX_CROSS_DOCUMENT_QUERY, {
			reasoningVisibility: "visible",
			forceSequentialThinking: true,
		});

		expect(result.metadata.queryTimeMs).toBeGreaterThan(0);
		expect(result.metadata.chunksRetrieved).toBeGreaterThanOrEqual(0);
		expect(result.metadata.reasoningConfidence).toBeGreaterThanOrEqual(0);
		expect(result.metadata.reasoningConfidence).toBeLessThanOrEqual(1);

		if (result.reasoning) {
			expect(result.reasoning.metadata.totalStepsExecuted).toBeGreaterThanOrEqual(4);
			expect(result.reasoning.metadata.actionsUsed.length).toBeGreaterThan(0);
		}
	}, 60000);
});

// Test específico de la query cruzada (solo con INCLUDE_INTEGRATION=true)
describe.skipIf(skipIntegration())("Query Cruzada: el-arte-de-vender", () => {
	it("documenta el razonamiento completo para la query cruzada", async () => {
		const { getQueryEngine } = await import("@/core/query");
		const engine = getQueryEngine();

		console.log("\n" + "=".repeat(70));
		console.log("🧠 SEQUENTIAL THINKING - QUERY CRUZADA TEST");
		console.log("=".repeat(70));
		console.log("\n📋 Query:");
		console.log(`   "${COMPLEX_CROSS_DOCUMENT_QUERY.substring(0, 80)}..."`);
		console.log("\n🔍 Complejidad detectada:", requiresSequentialThinking(COMPLEX_CROSS_DOCUMENT_QUERY));

		const result = await engine.query(COMPLEX_CROSS_DOCUMENT_QUERY, {
			reasoningVisibility: "visible",
		});

		console.log("\n📊 Resultado:");
		console.log(`   Éxito: ${result.success ? '✅' : '❌'}`);
		console.log(`   Usó Sequential Thinking: ${result.metadata.usedSequentialThinking ? '✅' : '❌'}`);
		console.log(`   Confianza: ${(result.metadata.reasoningConfidence || 0 * 100).toFixed(1)}%`);
		console.log(`   Chunks recuperados: ${result.metadata.chunksRetrieved}`);
		console.log(`   Tiempo total: ${result.metadata.queryTimeMs}ms`);

		if (result.reasoning) {
			console.log("\n📝 Pasos de Razonamiento:");
			for (const step of result.reasoning.steps) {
				console.log(`\n   Paso ${step.stepNumber}/${step.totalSteps} [${step.action.toUpperCase()}]`);
				console.log(`   💭 ${step.thought}`);
				console.log(`   🔍 Query: ${step.query.substring(0, 60)}${step.query.length > 60 ? '...' : ''}`);
				console.log(`   📊 Confianza: ${(step.confidence * 100).toFixed(0)}%`);
				console.log(`   📚 Fuentes: ${step.sources.length}`);
			}

			console.log("\n📈 Metadata del Razonamiento:");
			console.log(`   Total pasos ejecutados: ${result.reasoning.metadata.totalStepsExecuted}`);
			console.log(`   Revisiones: ${result.reasoning.metadata.revisionsCount}`);
			console.log(`   Expansión usada: ${result.reasoning.metadata.expandedSteps ? 'Sí' : 'No'}`);
			console.log(`   Acciones: ${result.reasoning.metadata.actionsUsed.join(', ')}`);
		}

		console.log("\n📄 Respuesta (primeros 200 chars):");
		console.log(`   "${result.answer.substring(0, 200)}..."`);
		console.log("\n" + "=".repeat(70) + "\n");

		// Verificaciones
		expect(result.success).toBe(true);
		expect(result.metadata.usedSequentialThinking).toBe(true);
		expect(result.reasoning).toBeDefined();
		expect(result.answer.length).toBeGreaterThan(100);
	}, 120000);
});
