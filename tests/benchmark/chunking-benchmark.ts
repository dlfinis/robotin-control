/**
 * Chunking Benchmark Suite
 *
 * Compares retrieval performance with and without:
 * - Late Chunking
 * - Context Window
 *
 * Metrics:
 * - NDCG@5 (Normalized Discounted Cumulative Gain)
 * - Precision@5
 * - Recall@10
 * - MRR (Mean Reciprocal Rank)
 * - Latency
 */

import { LateChunker } from "../../src/core/chunking/late-chunker";
import { ContextWindowRetrieval } from "../../src/core/retrieval/context-window";
import type { Chunk } from "../../src/core/chunking/llamaindex-chunker";

interface BenchmarkQuery {
	query: string;
	relevantChunkIds: string[];
}

interface BenchmarkResult {
	config: string;
	ndcg5: number;
	precision5: number;
	recall10: number;
	mrr: number;
	avgLatencyMs: number;
}

// Mock test data
const MOCK_DOCUMENTS: Chunk[] = [
	// Document about Berlin
	{
		id: "berlin-0",
		content: "Berlin is the capital and largest city of Germany, both by area and by population.",
		metadata: { docId: "doc-berlin", docName: "berlin.txt", index: 0, type: "text" },
	},
	{
		id: "berlin-1",
		content: "Its more than 3.85 million inhabitants make it the European Union's most populous city.",
		metadata: { docId: "doc-berlin", docName: "berlin.txt", index: 1, type: "text" },
	},
	{
		id: "berlin-2",
		content: "The city is also one of the states of Germany, and is the third smallest state.",
		metadata: { docId: "doc-berlin", docName: "berlin.txt", index: 2, type: "text" },
	},
	{
		id: "berlin-3",
		content: "Berlin has a rich history dating back to the 13th century.",
		metadata: { docId: "doc-berlin", docName: "berlin.txt", index: 3, type: "text" },
	},
	// Document about Paris
	{
		id: "paris-0",
		content: "Paris is the capital and most populous city of France.",
		metadata: { docId: "doc-paris", docName: "paris.txt", index: 0, type: "text" },
	},
	{
		id: "paris-1",
		content: "With an official estimated population of over 2 million residents, Paris is the fourth-most populated city in the EU.",
		metadata: { docId: "doc-paris", docName: "paris.txt", index: 1, type: "text" },
	},
	{
		id: "paris-2",
		content: "The City of Paris is the centre and seat of government of the region Île-de-France.",
		metadata: { docId: "doc-paris", docName: "paris.txt", index: 2, type: "text" },
	},
	// Document about Tokyo
	{
		id: "tokyo-0",
		content: "Tokyo is the capital and most populous prefecture of Japan.",
		metadata: { docId: "doc-tokyo", docName: "tokyo.txt", index: 0, type: "text" },
	},
	{
		id: "tokyo-1",
		content: "The Tokyo metropolitan area is the most populous in the world, with over 37 million residents.",
		metadata: { docId: "doc-tokyo", docName: "tokyo.txt", index: 1, type: "text" },
	},
	{
		id: "tokyo-2",
		content: "Tokyo was formerly named Edo when Shōgun Tokugawa Ieyasu made the city his headquarters in 1603.",
		metadata: { docId: "doc-tokyo", docName: "tokyo.txt", index: 2, type: "text" },
	},
];

const BENCHMARK_QUERIES: BenchmarkQuery[] = [
	{
		query: "population of Berlin",
		relevantChunkIds: ["berlin-0", "berlin-1"],
	},
	{
		query: "capital of France",
		relevantChunkIds: ["paris-0"],
	},
	{
		query: "Tokyo metropolitan area residents",
		relevantChunkIds: ["tokyo-1"],
	},
	{
		query: "history of German capital",
		relevantChunkIds: ["berlin-0", "berlin-3"],
	},
];

/**
 * Simple mock embedding function for benchmarking
 */
async function mockEmbed(text: string): Promise<number[]> {
	// Create deterministic embedding based on text content
	const dim = 384;
	const embedding = new Array(dim).fill(0);
	
	// Simple hash-based embedding
	for (let i = 0; i < text.length; i++) {
		const char = text.charCodeAt(i);
		embedding[i % dim] += char / 255;
	}
	
	// Normalize
	const magnitude = Math.sqrt(embedding.reduce((sum, v) => sum + v * v, 0));
	return embedding.map((v) => v / (magnitude || 1));
}

/**
 * Calculate cosine similarity
 */
function cosineSimilarity(a: number[], b: number[]): number {
	let dot = 0;
	let magA = 0;
	let magB = 0;
	
	for (let i = 0; i < a.length; i++) {
		dot += a[i] * b[i];
		magA += a[i] * a[i];
		magB += b[i] * b[i];
	}
	
	return dot / (Math.sqrt(magA) * Math.sqrt(magB) || 1);
}

/**
 * Calculate NDCG@k
 */
function calculateNDCG(results: string[], relevant: string[], k = 5): number {
	const topK = results.slice(0, k);
	let dcg = 0;
	let idcg = 0;
	
	// DCG
	for (let i = 0; i < topK.length; i++) {
		const rel = relevant.includes(topK[i]) ? 1 : 0;
		dcg += rel / Math.log2(i + 2); // +2 because log2(1) = 0
	}
	
	// IDCG (ideal)
	const idealRel = Math.min(relevant.length, k);
	for (let i = 0; i < idealRel; i++) {
		idcg += 1 / Math.log2(i + 2);
	}
	
	return idcg > 0 ? dcg / idcg : 0;
}

/**
 * Calculate Precision@k
 */
function calculatePrecision(results: string[], relevant: string[], k = 5): number {
	const topK = results.slice(0, k);
	const relevantFound = topK.filter((r) => relevant.includes(r)).length;
	return relevantFound / k;
}

/**
 * Calculate Recall@k
 */
function calculateRecall(results: string[], relevant: string[], k = 10): number {
	const topK = results.slice(0, k);
	const relevantFound = topK.filter((r) => relevant.includes(r)).length;
	return relevant.length > 0 ? relevantFound / relevant.length : 0;
}

/**
 * Calculate MRR
 */
function calculateMRR(results: string[], relevant: string[]): number {
	for (let i = 0; i < results.length; i++) {
		if (relevant.includes(results[i])) {
			return 1 / (i + 1);
		}
	}
	return 0;
}

/**
 * Baseline retrieval without enhancements
 */
async function baselineRetrieval(
	query: string,
	documents: Chunk[],
): Promise<string[]> {
	const queryEmbedding = await mockEmbed(query);
	
	const scores = await Promise.all(
		documents.map(async (doc) => {
			const docEmbedding = await mockEmbed(doc.content);
			return {
				id: doc.id,
				score: cosineSimilarity(queryEmbedding, docEmbedding),
			};
		}),
	);
	
	return scores
		.sort((a, b) => b.score - a.score)
		.map((s) => s.id);
}

/**
 * Retrieval with context window
 */
async function contextWindowRetrieval(
	query: string,
	documents: Chunk[],
): Promise<string[]> {
	const baselineResults = await baselineRetrieval(query, documents);
	
	// Get top 3 as primary matches
	const primaryMatches = baselineResults.slice(0, 3).map((id) => {
		const doc = documents.find((d) => d.id === id)!;
		return { ...doc, relevance: 1.0 };
	});
	
	const contextWindow = new ContextWindowRetrieval({
		enabled: true,
		windowSize: 1,
		contextWeight: 0.7,
	});
	
	const contextualResults = contextWindow.applyContextWindow(
		primaryMatches,
		documents,
	);
	
	return contextualResults.map((r) => r.id);
}

/**
 * Run benchmark
 */
async function runBenchmark(): Promise<{
	baseline: BenchmarkResult;
	withContextWindow: BenchmarkResult;
}> {
	console.log("🚀 Starting Chunking Benchmark\n");
	console.log("=" .repeat(60));
	
	const baselineMetrics = {
		ndcg5: 0,
		precision5: 0,
		recall10: 0,
		mrr: 0,
		latencies: [] as number[],
	};
	
	const contextWindowMetrics = {
		ndcg5: 0,
		precision5: 0,
		recall10: 0,
		mrr: 0,
		latencies: [] as number[],
	};
	
	for (const { query, relevantChunkIds } of BENCHMARK_QUERIES) {
		console.log(`\n📊 Query: "${query}"`);
		console.log(`   Relevant: [${relevantChunkIds.join(", ")}]`);
		
		// Baseline
		const baselineStart = performance.now();
		const baselineResults = await baselineRetrieval(query, MOCK_DOCUMENTS);
		const baselineLatency = performance.now() - baselineStart;
		baselineMetrics.latencies.push(baselineLatency);
		
		baselineMetrics.ndcg5 += calculateNDCG(baselineResults, relevantChunkIds, 5);
		baselineMetrics.precision5 += calculatePrecision(baselineResults, relevantChunkIds, 5);
		baselineMetrics.recall10 += calculateRecall(baselineResults, relevantChunkIds, 10);
		baselineMetrics.mrr += calculateMRR(baselineResults, relevantChunkIds);
		
		console.log(`   Baseline: [${baselineResults.slice(0, 5).join(", ")}]`);
		
		// With Context Window
		const cwStart = performance.now();
		const cwResults = await contextWindowRetrieval(query, MOCK_DOCUMENTS);
		const cwLatency = performance.now() - cwStart;
		contextWindowMetrics.latencies.push(cwLatency);
		
		contextWindowMetrics.ndcg5 += calculateNDCG(cwResults, relevantChunkIds, 5);
		contextWindowMetrics.precision5 += calculatePrecision(cwResults, relevantChunkIds, 5);
		contextWindowMetrics.recall10 += calculateRecall(cwResults, relevantChunkIds, 10);
		contextWindowMetrics.mrr += calculateMRR(cwResults, relevantChunkIds);
		
		console.log(`   +Context: [${cwResults.slice(0, 5).join(", ")}]`);
	}
	
	const numQueries = BENCHMARK_QUERIES.length;
	
	const baseline: BenchmarkResult = {
		config: "Baseline",
		ndcg5: baselineMetrics.ndcg5 / numQueries,
		precision5: baselineMetrics.precision5 / numQueries,
		recall10: baselineMetrics.recall10 / numQueries,
		mrr: baselineMetrics.mrr / numQueries,
		avgLatencyMs: baselineMetrics.latencies.reduce((a, b) => a + b, 0) / numQueries,
	};
	
	const withContextWindow: BenchmarkResult = {
		config: "+Context Window",
		ndcg5: contextWindowMetrics.ndcg5 / numQueries,
		precision5: contextWindowMetrics.precision5 / numQueries,
		recall10: contextWindowMetrics.recall10 / numQueries,
		mrr: contextWindowMetrics.mrr / numQueries,
		avgLatencyMs: contextWindowMetrics.latencies.reduce((a, b) => a + b, 0) / numQueries,
	};
	
	return { baseline, withContextWindow };
}

/**
 * Print results
 */
function printResults(
	baseline: BenchmarkResult,
	withContextWindow: BenchmarkResult,
): void {
	console.log("\n" + "=".repeat(60));
	console.log("📈 BENCHMARK RESULTS\n");
	
	const metrics: (keyof Omit<BenchmarkResult, "config">)[] = [
		"ndcg5",
		"precision5",
		"recall10",
		"mrr",
		"avgLatencyMs",
	];
	
	console.log("Metric          | Baseline    | +Context    | Improvement");
	console.log("-".repeat(60));
	
	for (const metric of metrics) {
		const base = baseline[metric];
		const improved = withContextWindow[metric];
		const improvement = ((improved - base) / base) * 100;
		
		const metricName = metric.padEnd(15);
		const baseStr = base.toFixed(4).padEnd(11);
		const improvedStr = improved.toFixed(4).padEnd(11);
		const impStr = `${improvement >= 0 ? "+" : ""}${improvement.toFixed(1)}%`;
		
		console.log(`${metricName}| ${baseStr}| ${improvedStr}| ${impStr}`);
	}
	
	console.log("\n" + "=".repeat(60));
	console.log("✅ Benchmark completed!");
}

// Run if executed directly
if (import.meta.main) {
	runBenchmark()
		.then(({ baseline, withContextWindow }) => {
			printResults(baseline, withContextWindow);
		})
		.catch((error) => {
			console.error("❌ Benchmark failed:", error);
			process.exit(1);
		});
}

export { runBenchmark, printResults };
