/**
 * Quality Scorer para validación E2E
 * 
 * Evalúa la calidad de respuestas basado en:
 * - Conexión de conceptos
 * - Completitud
 * - Coherencia
 * - Relevancia
 */

import type { TestQuery } from "./test-queries";

export interface QualityScore {
	score: number; // 1-5
	confidence: number; // 0-1
	breakdown: {
		conceptConnection: number; // 0-5
		completeness: number; // 0-5
		coherence: number; // 0-5
		relevance: number; // 0-5
	};
	feedback: string;
	matchedConcepts: string[];
	missingConcepts: string[];
}

export interface BenchmarkResult {
	queryId: string;
	query: string;
	config: string;
	response: string;
	score: QualityScore;
	latencyMs: number;
	costEstimate: number;
	timestamp: Date;
}

/**
 * Scorer simple basado en heurísticas
 * En producción esto podría usar LLM para evaluar
 */
export class QualityScorer {
	/**
	 * Evalúa una respuesta contra una query de test
	 */
	scoreResponse(query: TestQuery, response: string): QualityScore {
		const normalizedResponse = response.toLowerCase();
		
		// 1. Verificar conceptos mencionados
		const matchedConcepts: string[] = [];
		const missingConcepts: string[] = [];
		
		for (const concept of query.concepts) {
			const conceptVariants = this.generateVariants(concept);
			const isMatched = conceptVariants.some(v => normalizedResponse.includes(v.toLowerCase()));
			
			if (isMatched) {
				matchedConcepts.push(concept);
			} else {
				missingConcepts.push(concept);
			}
		}
		
		// 2. Calcular métricas
		const conceptConnection = this.scoreConceptConnection(query, matchedConcepts, response);
		const completeness = this.scoreCompleteness(query, matchedConcepts);
		const coherence = this.scoreCoherence(response);
		const relevance = this.scoreRelevance(query, response);
		
		// 3. Calcular score final (promedio ponderado)
		const breakdown = {
			conceptConnection,
			completeness,
			coherence,
			relevance
		};
		
		const rawScore = (conceptConnection * 0.35 + completeness * 0.25 + coherence * 0.20 + relevance * 0.20);
		const score = Math.round(rawScore);
		
		// 4. Generar feedback
		const feedback = this.generateFeedback(query, breakdown, matchedConcepts, missingConcepts);
		
		return {
			score,
			confidence: this.calculateConfidence(breakdown),
			breakdown,
			feedback,
			matchedConcepts,
			missingConcepts
		};
	}
	
	/**
	 * Genera variantes de un concepto para búsqueda flexible
	 */
	private generateVariants(concept: string): string[] {
		const variants = [concept];
		
		// Singular/plural simple
		if (concept.endsWith("s")) {
			variants.push(concept.slice(0, -1));
		} else {
			variants.push(concept + "s");
		}
		
		// Sin acentos
		variants.push(
			concept
				.normalize("NFD")
				.replace(/[\u0300-\u036f]/g, "")
		);
		
		return [...new Set(variants)];
	}
	
	/**
	 * Score de conexión de conceptos (0-5)
	 * Evalúa si los conceptos están conectados, no solo listados
	 */
	private scoreConceptConnection(query: TestQuery, matchedConcepts: string[], response: string): number {
		if (matchedConcepts.length === 0) return 1;
		if (matchedConcepts.length === 1) return 2;
		
		// Verificar si hay palabras de conexión (relación causal, etc.)
		const connectionWords = [
			"relaciona", "conecta", "lleva a", "resulta", "por lo tanto",
			"porque", "debido a", "causa", "efecto", "consecuencia",
			"implica", "significa", "por tanto", "así", "entonces"
		];
		
		const hasConnections = connectionWords.some(w => 
			response.toLowerCase().includes(w)
		);
		
		const coverageRatio = matchedConcepts.length / query.concepts.length;
		
		if (coverageRatio >= 0.8 && hasConnections) return 5;
		if (coverageRatio >= 0.6 && hasConnections) return 4;
		if (coverageRatio >= 0.5) return 3;
		if (coverageRatio >= 0.3) return 2;
		return 1;
	}
	
	/**
	 * Score de completitud (0-5)
	 * Qué tan completos son los conceptos mencionados
	 */
	private scoreCompleteness(query: TestQuery, matchedConcepts: string[]): number {
		const ratio = matchedConcepts.length / query.concepts.length;
		
		if (ratio >= 0.9) return 5;
		if (ratio >= 0.7) return 4;
		if (ratio >= 0.5) return 3;
		if (ratio >= 0.3) return 2;
		return 1;
	}
	
	/**
	 * Score de coherencia (0-5)
	 * Basado en estructura y longitud razonable
	 */
	private scoreCoherence(response: string): number {
		const wordCount = response.split(/\s+/).length;
		
		// Respuesta muy corta o muy larga penaliza
		if (wordCount < 20) return 2;
		if (wordCount > 500) return 3;
		if (wordCount < 50) return 3;
		
		// Verificar estructura (párrafos, etc.)
		const hasStructure = response.includes("\n") || response.includes(".");
		
		if (wordCount >= 100 && wordCount <= 300 && hasStructure) return 5;
		if (wordCount >= 50 && hasStructure) return 4;
		return 3;
	}
	
	/**
	 * Score de relevancia (0-5)
	 * Qué tan relevante es la respuesta a la query
	 */
	private scoreRelevance(query: TestQuery, response: string): number {
		const normalizedQuery = query.query.toLowerCase();
		const normalizedResponse = response.toLowerCase();
		
		// Keywords de la query
		const keywords = normalizedQuery
			.split(/\s+/)
			.filter(w => w.length > 3)
			.filter(w => !["cómo", "qué", "para", "desde", "hasta", "este", "esta"].includes(w));
		
		const matchedKeywords = keywords.filter(k => 
			normalizedResponse.includes(k)
		);
		
		const ratio = matchedKeywords.length / Math.max(keywords.length, 1);
		
		if (ratio >= 0.8) return 5;
		if (ratio >= 0.6) return 4;
		if (ratio >= 0.4) return 3;
		if (ratio >= 0.2) return 2;
		return 1;
	}
	
	/**
	 * Calcula confianza del scoring
	 */
	private calculateConfidence(breakdown: QualityScore["breakdown"]): number {
		const values = Object.values(breakdown);
		const avg = values.reduce((a, b) => a + b, 0) / values.length;
		const variance = values.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / values.length;
		
		// Menor varianza = mayor confianza
		const confidence = Math.max(0, Math.min(1, 1 - (variance / 10)));
		return Math.round(confidence * 100) / 100;
	}
	
	/**
	 * Genera feedback constructivo
	 */
	private generateFeedback(
		query: TestQuery,
		breakdown: QualityScore["breakdown"],
		matched: string[],
		missing: string[]
	): string {
		const parts: string[] = [];
		
		if (breakdown.conceptConnection >= 4) {
			parts.push("✓ Excelente conexión de conceptos");
		} else if (breakdown.conceptConnection >= 3) {
			parts.push("~ Buena conexión, pero podría profundizar más");
		} else {
			parts.push("✗ Falta conectar mejor los conceptos");
		}
		
		if (missing.length > 0) {
			parts.push(`Conceptos no mencionados: ${missing.join(", ")}`);
		}
		
		if (breakdown.coherence >= 4) {
			parts.push("✓ Respuesta bien estructurada");
		}
		
		return parts.join(" | ");
	}
	
	/**
	 * Genera reporte de benchmark
	 */
	generateReport(results: BenchmarkResult[]): string {
		const byConfig = this.groupByConfig(results);
		
		let report = "# Benchmark Results\n\n";
		
		for (const [config, configResults] of Object.entries(byConfig)) {
			const avgScore = configResults.reduce((s, r) => s + r.score.score, 0) / configResults.length;
			const avgLatency = configResults.reduce((s, r) => s + r.latencyMs, 0) / configResults.length;
			const totalCost = configResults.reduce((s, r) => s + r.costEstimate, 0);
			
			report += `## ${config}\n`;
			report += `- Average Score: ${avgScore.toFixed(2)}/5\n`;
			report += `- Average Latency: ${avgLatency.toFixed(0)}ms\n`;
			report += `- Total Cost: $${totalCost.toFixed(4)}\n\n`;
			
			report += "### Detailed Results\n";
			for (const r of configResults) {
				report += `- ${r.queryId}: ${r.score.score}/5 (${r.latencyMs}ms)\n`;
			}
			report += "\n";
		}
		
		return report;
	}
	
	private groupByConfig(results: BenchmarkResult[]): Record<string, BenchmarkResult[]> {
		return results.reduce((acc, r) => {
			acc[r.config] = acc[r.config] || [];
			acc[r.config].push(r);
			return acc;
		}, {} as Record<string, BenchmarkResult[]>);
	}
}
