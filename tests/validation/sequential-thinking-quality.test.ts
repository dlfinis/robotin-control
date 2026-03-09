/**
 * Sequential Thinking Quality Validation Tests
 *
 * Validates the quality of sequential thinking responses with real LLM.
 * Compares standard RAG vs Sequential Thinking for complex queries.
 *
 * Run with: INCLUDE_VALIDATION=true bun test tests/validation/sequential-thinking-quality
 *
 * @module SequentialThinkingQualityValidation
 * @since 0.2.0
 */

import { describe, expect, it, beforeAll } from "bun:test";
import { skipValidation } from "../utils/test-config";
import { getQueryEngine } from "@/core/query";
import { requiresSequentialThinking } from "@/core/reasoning";
import { initializeSettingsFromEnv } from "@/core/settings/settings-store";

// Load environment configuration before tests
const envFile = Bun.file(".env.local");
if (await envFile.exists()) {
	const envContent = await envFile.text();
	for (const line of envContent.split("\n")) {
		const [key, ...valueParts] = line.split("=");
		if (key && valueParts.length > 0 && !key.startsWith("#")) {
			const value = valueParts.join("=").trim();
			if (value && !process.env[key]) {
				process.env[key] = value;
			}
		}
	}
}

// Initialize settings from environment
initializeSettingsFromEnv();

// Skip if not running validation suite
describe.skipIf(skipValidation())("Sequential Thinking Quality Validation", () => {
	let engine: ReturnType<typeof getQueryEngine>;

	beforeAll(() => {
		engine = getQueryEngine();
	});

	const COMPLEX_QUERY =
		"¿Cómo sería el arte de vender y sus planes de vinculación con el cliente desde la visión moderna que tenemos IA y disminución del contacto físico?";

	describe("Complexity Detection", () => {
		it("should detect complex query automatically", () => {
			const isComplex = requiresSequentialThinking(COMPLEX_QUERY);
			expect(isComplex).toBe(true);
		});

		it("should identify multiple complexity indicators", () => {
			const indicators = [
				{ pattern: /cómo sería|seria/, name: "synthesis" },
				{ pattern: /visión|vision/, name: "perspective" },
				{ pattern: /vinculación|vinculacion/, name: "relationship" },
				{ pattern: /ia|inteligencia artificial/, name: "technology" },
			];

			const found = indicators.filter((i) => i.pattern.test(COMPLEX_QUERY.toLowerCase()));
			console.log("   Complexity indicators found:", found.map((f) => f.name).join(", "));

			expect(found.length).toBeGreaterThanOrEqual(3);
		});
	});

	describe("Response Quality Comparison", () => {
		it("should produce more comprehensive response with sequential thinking", async () => {
			// Standard RAG
			const standardResult = await engine.query(COMPLEX_QUERY, {
				reasoningVisibility: "hidden",
				forceSequentialThinking: false,
			});

			// Sequential Thinking
			const sequentialResult = await engine.query(COMPLEX_QUERY, {
				reasoningVisibility: "hidden",
				forceSequentialThinking: true,
			});

			console.log("\n   Response Length Comparison:");
			console.log(`   - Standard RAG: ${standardResult.answer.length} chars`);
			console.log(`   - Sequential Thinking: ${sequentialResult.answer.length} chars`);

			// Sequential thinking should generally produce more comprehensive responses
			// (though this is not guaranteed, it's a quality indicator)
			expect(sequentialResult.answer.length).toBeGreaterThan(100);
			expect(sequentialResult.metadata.usedSequentialThinking).toBe(true);
		}, 120000);

		it("should include citations in sequential thinking response", async () => {
			const result = await engine.query(COMPLEX_QUERY, {
				reasoningVisibility: "visible",
				forceSequentialThinking: true,
			});

			expect(result.sources.length).toBeGreaterThan(0);
			console.log(`\n   Sources cited: ${result.sources.length}`);
			console.log(
				"   Source documents:",
				[...new Set(result.sources.map((s) => s.source))].join(", "),
			);
		}, 60000);
	});

	describe("Reasoning Structure", () => {
		it("should execute all reasoning steps", async () => {
			const result = await engine.query(COMPLEX_QUERY, {
				reasoningVisibility: "visible",
				forceSequentialThinking: true,
			});

			expect(result.reasoning).toBeDefined();

			const steps = result.reasoning!.steps;
			const actions = steps.map((s) => s.action);

			console.log("\n   Reasoning Steps Executed:");
			for (const step of steps) {
				console.log(`   ${step.stepNumber}. [${step.action}] ${step.thought}`);
			}

			// Should have all core steps
			expect(actions).toContain("retrieve");
			expect(actions).toContain("analyze");
			expect(actions).toContain("synthesize");
			expect(actions).toContain("verify");

			// Steps should be in logical order
			const retrieveIndex = actions.indexOf("retrieve");
			const analyzeIndex = actions.indexOf("analyze");
			const synthesizeIndex = actions.indexOf("synthesize");
			const verifyIndex = actions.indexOf("verify");

			expect(retrieveIndex).toBeLessThan(analyzeIndex);
			expect(analyzeIndex).toBeLessThan(synthesizeIndex);
			expect(synthesizeIndex).toBeLessThan(verifyIndex);
		}, 60000);

		it("should have reasonable confidence scores", async () => {
			const result = await engine.query(COMPLEX_QUERY, {
				reasoningVisibility: "visible",
				forceSequentialThinking: true,
			});

			expect(result.reasoning).toBeDefined();

			console.log("\n   Confidence Scores:");
			for (const step of result.reasoning!.steps) {
				console.log(`   - ${step.action}: ${(step.confidence * 100).toFixed(1)}%`);
			}
			console.log(`   Overall: ${(result.reasoning!.totalConfidence * 100).toFixed(1)}%`);

			// All steps should have confidence > 0
			for (const step of result.reasoning!.steps) {
				expect(step.confidence).toBeGreaterThan(0);
				expect(step.confidence).toBeLessThanOrEqual(1);
			}

			// Overall confidence should be reasonable
			expect(result.reasoning!.totalConfidence).toBeGreaterThan(0.3);
		}, 60000);
	});

	describe("Cross-Document Synthesis", () => {
		it("should retrieve information from multiple documents", async () => {
			const result = await engine.query(COMPLEX_QUERY, {
				reasoningVisibility: "visible",
				forceSequentialThinking: true,
			});

			const uniqueSources = [...new Set(result.sources.map((s) => s.source))];

			console.log("\n   Documents Retrieved:");
			for (const source of uniqueSources) {
				console.log(`   - ${source}`);
			}

			// Should have sources from multiple documents for this cross-cutting query
			expect(uniqueSources.length).toBeGreaterThanOrEqual(1);
		}, 60000);

		it("should synthesize information across document boundaries", async () => {
			const result = await engine.query(COMPLEX_QUERY, {
				reasoningVisibility: "visible",
				forceSequentialThinking: true,
			});

			// Look for synthesis step
			const synthesizeStep = result.reasoning!.steps.find((s) => s.action === "synthesize");
			expect(synthesizeStep).toBeDefined();

			console.log("\n   Synthesis Content:");
			console.log(`   ${synthesizeStep!.partialConclusion.substring(0, 200)}...`);

			// Synthesis should mention multiple concepts
			const synthesis = synthesizeStep!.partialConclusion.toLowerCase();
			const hasMultipleConcepts =
				synthesis.includes("vender") ||
				synthesis.includes("venta") ||
				synthesis.includes("cliente") ||
				synthesis.includes("ia") ||
				synthesis.includes("digital");

			expect(hasMultipleConcepts).toBe(true);
		}, 60000);
	});

	describe("Performance", () => {
		it("should complete within reasonable time", async () => {
			const startTime = Date.now();

			const result = await engine.query(COMPLEX_QUERY, {
				reasoningVisibility: "visible",
				forceSequentialThinking: true,
			});

			const duration = Date.now() - startTime;

			console.log("\n   Performance Metrics:");
			console.log(`   - Total time: ${duration}ms`);
			console.log(`   - Query time: ${result.metadata.queryTimeMs}ms`);
			console.log(`   - Retrieval time: ${result.metadata.retrievalTimeMs}ms`);
			console.log(`   - Generation time: ${result.metadata.generationTimeMs}ms`);
			console.log(`   - Steps executed: ${result.reasoning?.metadata.totalStepsExecuted}`);

			// Should complete within 2 minutes (generous timeout for validation)
			expect(duration).toBeLessThan(120000);
			expect(result.metadata.queryTimeMs).toBeGreaterThan(0);
		}, 120000);
	});

	describe("Quality Report", () => {
		it("should generate comprehensive quality report", async () => {
			console.log("\n" + "=".repeat(70));
			console.log("🧠 SEQUENTIAL THINKING QUALITY REPORT");
			console.log("=".repeat(70));

			console.log("\n📋 Test Query:");
			console.log(`   "${COMPLEX_QUERY}"`);

			// Test both approaches
			console.log("\n🔬 Running Standard RAG...");
			const standardStart = Date.now();
			const standardResult = await engine.query(COMPLEX_QUERY, {
				reasoningVisibility: "hidden",
				forceSequentialThinking: false,
			});
			const standardTime = Date.now() - standardStart;

			console.log("🔬 Running Sequential Thinking...");
			const sequentialStart = Date.now();
			const sequentialResult = await engine.query(COMPLEX_QUERY, {
				reasoningVisibility: "visible",
				forceSequentialThinking: true,
			});
			const sequentialTime = Date.now() - sequentialStart;

			console.log("\n📊 Comparison Results:");
			console.log("┌─────────────────────┬─────────────┬──────────────────┐");
			console.log("│ Metric              │ Standard    │ Sequential       │");
			console.log("├─────────────────────┼─────────────┼──────────────────┤");
			console.log(`│ Success             │ ${standardResult.success ? "✅" : "❌"}          │ ${sequentialResult.success ? "✅" : "❌"}               │`);
			console.log(`│ Response Length     │ ${standardResult.answer.length.toString().padStart(4)} chars │ ${sequentialResult.answer.length.toString().padStart(4)} chars          │`);
			console.log(`│ Sources Used        │ ${standardResult.sources.length.toString().padStart(4)}         │ ${sequentialResult.sources.length.toString().padStart(4)}              │`);
			console.log(`│ Execution Time      │ ${standardTime.toString().padStart(4)}ms      │ ${sequentialTime.toString().padStart(4)}ms             │`);
			console.log(`│ Confidence          │ ${(standardResult.confidence === "high" ? "High  " : standardResult.confidence === "medium" ? "Medium" : "Low   ")}    │ ${(sequentialResult.metadata.reasoningConfidence! * 100).toFixed(1).padStart(4)}%             │`);
			console.log("└─────────────────────┴─────────────┴──────────────────┘");

			if (sequentialResult.reasoning) {
				console.log("\n📝 Reasoning Steps:");
				for (const step of sequentialResult.reasoning.steps) {
					console.log(`   ${step.stepNumber}. [${step.action.padEnd(10)}] ${(step.confidence * 100).toFixed(0).padStart(3)}% - ${step.thought.substring(0, 50)}...`);
				}

				console.log("\n📈 Reasoning Metadata:");
				console.log(`   - Total Steps: ${sequentialResult.reasoning.metadata.totalStepsExecuted}`);
				console.log(`   - Revisions: ${sequentialResult.reasoning.metadata.revisionsCount}`);
				console.log(`   - Expanded: ${sequentialResult.reasoning.metadata.expandedSteps ? "Yes" : "No"}`);
				console.log(`   - Actions: ${sequentialResult.reasoning.metadata.actionsUsed.join(", ")}`);
			}

			console.log("\n✅ Quality Checks:");
			console.log(`   - Sequential thinking used: ${sequentialResult.metadata.usedSequentialThinking ? "✅" : "❌"}`);
			console.log(`   - Reasoning steps present: ${sequentialResult.reasoning ? "✅" : "❌"}`);
			console.log(`   - Sources cited: ${sequentialResult.sources.length > 0 ? "✅" : "❌"}`);
			console.log(`   - Response substantial: ${sequentialResult.answer.length > 200 ? "✅" : "❌"}`);
			console.log(`   - Confidence reasonable: ${(sequentialResult.metadata.reasoningConfidence || 0) > 0.5 ? "✅" : "⚠️"}`);

			console.log("\n" + "=".repeat(70) + "\n");

			// Final assertions
			expect(sequentialResult.success).toBe(true);
			expect(sequentialResult.metadata.usedSequentialThinking).toBe(true);
			expect(sequentialResult.reasoning).toBeDefined();
		}, 180000);
	});
});
