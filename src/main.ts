#!/usr/bin/env bun
/**
 * RoboRAG - Enhanced with Real Content Processing, Chat Memory & Hybrid Response Strategy
 *
 * Estrategia: 70% Documentos / 30% Síntesis con filtrado de relevancia (umbral 0.72)
 */

import { join } from "node:path";
import { getConfig } from "@/config";
import {
	addChunkEmbedding,
	clearProjectEmbeddings,
	embedProjectChunks,
	getProjectEmbeddingStats,
	getProjectEmbeddings,
	hasProjectEmbeddings,
	hybridChunkSearch,
	searchSimilarChunks,
} from "@/core/embeddings/chunk-embedder";
import { getEmbeddingConfig } from "@/core/embeddings/embedding-service";
import { DeepSeekProvider } from "@/core/llm/providers/deepseek.provider";
import {
	type CreateMessageInput,
	type CreateSessionInput,
	getSessionRepository,
} from "@/core/repositories/session-repository";
import { initializeFeatureFlags, logFeatureConfiguration } from "@/core/settings/feature-flags";
import {
	type InferenceLevel,
	getGlobalInferenceLevel,
	getInferenceSettings,
	setGlobalInferenceLevel,
	setSessionInferenceLevel,
} from "@/core/settings/inference-settings";
import {
	PERSONALITY_PRESETS,
	type PersonalityType,
	buildPersonalityPrompt,
	getGlobalPersonality,
	getPersonalityConfig,
	getPersonalityInfo,
	getSessionPersonality,
	setGlobalPersonality,
	setSessionPersonality,
} from "@/core/settings/personality-settings";
import {
	getAllSettings,
	getApiKey,
	getPreferences,
	initializeSettingsFromEnv,
	updateApiKeys,
	updatePreferences,
} from "@/core/settings/settings-store";
import { getMetadataStore } from "@/core/storage/metadata.store";
import { DEFAULT_PROJECT_CONFIG, DocumentStatus, DocumentType } from "@/models/types";
import { file, serve } from "bun";

// Initialize runtime settings from environment
initializeSettingsFromEnv();

// Initialize feature flags (modular architecture)
// Use FEATURE_PRESET env var: 'minimal', 'balanced' (default), 'fullInference', 'experimental'
initializeFeatureFlags((process.env.FEATURE_PRESET as any) || "balanced");
logFeatureConfiguration();

const config = getConfig();
const sessionRepo = getSessionRepository();
const PORT = process.env.PORT || 3456;
const DEBUG = true;

// CONFIGURACIÓN DE ESTRATEGIA HÍBRIDA
const HYBRID_CONFIG = {
	ratio: { documents: 0.7, synthesis: 0.3 },
	relevanceThresholds: {
		onTopic: 0.72, // Umbral balanceado-conservador
		generalMode: 0.5, // Mínimo para modo conversación
		suggestProject: 0.5, // Máximo antes de sugerir nuevo proyecto
	},
	weakLinks: {
		decayDays: 7,
		minSimilarity: 0.65,
	},
	newProjectSuggestion: {
		minInteractions: 3,
		timeWindowDays: 7,
		minConsistency: 0.8,
	},
};

// Storage
const projects = new Map();
const documents = new Map();
const chunks = new Map();
const logs: any[] = [];
const logClients = new Set<ReadableStreamDefaultController>();

// In-memory cache for active sessions (messages loaded on demand)
const activeSessions = new Map<string, any>();

/**
 * Delete a session from SQLite
 */
async function deleteSession(sessionId: string): Promise<boolean> {
	activeSessions.delete(sessionId);
	return sessionRepo.deleteSession(sessionId);
}

// Knowledge Graph por proyecto (con metadata de relevancia)
const projectKnowledgeGraphs = new Map<
	string,
	{
		entities: Map<
			string,
			{
				id: string;
				name: string;
				type: "document" | "extracted" | "inferred";
				relevance: number;
				createdAt: Date;
				lastAccessed: Date;
			}
		>;
		relations: Map<
			string,
			{
				source: string;
				target: string;
				type: "contains" | "relates" | "analogy" | "weak";
				strength: number;
				createdAt: Date;
				lastReinforced: Date;
			}
		>;
		offTopicInteractions: Array<{
			query: string;
			timestamp: Date;
			similarity: number;
		}>;
	}
>();

// DeepSeek
let deepseek: DeepSeekProvider | null = null;
if (config.deepseekApiKey) {
	deepseek = new DeepSeekProvider(config.deepseekApiKey);
	log("INFO", "DeepSeek initialized", { model: "deepseek-chat" });
}

function log(level: string, message: string, meta?: any) {
	const entry = {
		timestamp: new Date().toISOString(),
		level,
		module: "App",
		message,
		...meta,
	};
	logs.push(entry);

	const metaStr = meta ? JSON.stringify(meta, null, 2) : "";
	console.log(`[${entry.timestamp}] [${level}] ${message} ${metaStr}`);

	const encoder = new TextEncoder();
	const data = `data: ${JSON.stringify(entry)}\n\n`;
	logClients.forEach((client) => {
		try {
			client.enqueue(encoder.encode(data));
		} catch {
			logClients.delete(client);
		}
	});
}

// CORS
const corsHeaders = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
	"Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function json(data: any, status = 200) {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "Content-Type": "application/json", ...corsHeaders },
	});
}

// Load example project "El Arte de Vender"
async function loadExampleProject(): Promise<{
	project: any;
	documents: any[];
}> {
	const projectId = crypto.randomUUID();
	const project = {
		id: projectId,
		name: "El Arte de Vender",
		description: "Libro de Carlos Méndez sobre técnicas de venta - Proyecto de ejemplo",
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
		isExample: true,
	};

	projects.set(projectId, project);

	// Also save to SQLite for session foreign key constraint
	const metadataStore = getMetadataStore();
	metadataStore.createProject({
		id: projectId,
		name: project.name,
		description: project.description,
		config: DEFAULT_PROJECT_CONFIG,
		createdAt: new Date(),
		updatedAt: new Date(),
	});

	// Initialize knowledge graph
	projectKnowledgeGraphs.set(projectId, {
		entities: new Map(),
		relations: new Map(),
		offTopicInteractions: [],
	});

	const exampleFiles = [
		{ name: "01-resumen-libro.md", title: "Resumen del Libro" },
		{ name: "02-casos-exito.md", title: "Casos de Éxito" },
		{ name: "03-tecnicas-cierre.md", title: "Técnicas de Cierre" },
	];

	const createdDocs = [];

	for (const fileInfo of exampleFiles) {
		try {
			const filePath = join(import.meta.dir, "../examples/el-arte-de-vender", fileInfo.name);
			const content = await Bun.file(filePath).text();

			const doc = {
				id: crypto.randomUUID(),
				projectId: projectId,
				name: fileInfo.name,
				fileName: fileInfo.name,
				title: fileInfo.title,
				type: "md",
				size: content.length,
				fileSize: content.length,
				contentPreview: `${content.substring(0, 200)}...`,
				status: DocumentStatus.INDEXED,
				chunkCount: 0,
				tokenCount: Math.ceil(content.length / 4),
				createdAt: new Date().toISOString(),
				updatedAt: new Date().toISOString(),
			};

			// Create chunks
			const docChunks = chunkContent(content, doc.id, doc.name);
			doc.chunkCount = docChunks.length;

			// Store chunks in memory
			for (const chunk of docChunks) {
				chunks.set(chunk.id, chunk);
			}

			documents.set(doc.id, doc);
			createdDocs.push(doc);

			// Also save to SQLite
			metadataStore.createDocument({
				id: doc.id,
				projectId: doc.projectId,
				hash: crypto.randomUUID(), // Generate a unique hash for the example doc
				type: DocumentType.TXT, // Markdown is treated as TXT
				fileName: doc.fileName,
				filePath: filePath,
				fileSize: doc.fileSize,
				metadata: {
					encoding: "utf-8",
					lineCount: content.split("\n").length,
					hasFrontmatter: content.startsWith("---"),
				},
				status: DocumentStatus.INDEXED,
				chunkCount: doc.chunkCount,
				tokenCount: doc.tokenCount,
				createdAt: new Date(doc.createdAt),
				updatedAt: new Date(doc.updatedAt),
			});

			// Save chunks to SQLite
			for (const chunk of docChunks) {
				metadataStore.createChunk({
					id: chunk.id,
					documentId: chunk.docId,
					projectId: projectId,
					content: chunk.content,
					positionStart: 0,
					positionEnd: chunk.content.length,
					metadata: {
						type: "paragraph",
						weight: 1.0,
					},
					createdAt: new Date(),
				});
			}

			// Add to knowledge graph
			const kg = getProjectKG(projectId);
			kg.entities.set(doc.name, {
				id: doc.name,
				name: doc.name,
				type: "document",
				relevance: 1.0,
				createdAt: new Date(),
				lastAccessed: new Date(),
			});

			log("INFO", "Example document loaded", {
				name: fileInfo.name,
				chunks: docChunks.length,
			});
		} catch (err) {
			log("ERROR", "Failed to load example document", {
				file: fileInfo.name,
				error: err,
			});
		}
	}

	// Generate embeddings for all chunks
	try {
		const projectChunks = Array.from(chunks.values()).filter((c: any) => {
			const doc = documents.get(c.docId);
			return doc && (doc as any).projectId === projectId;
		}) as Array<{
			id: string;
			content: string;
			docId: string;
			docName: string;
		}>;

		await embedProjectChunks(projectId, projectChunks);
		const stats = getProjectEmbeddingStats(projectId);
		log("INFO", "Embeddings generated", stats);
	} catch (err) {
		log("ERROR", "Failed to generate embeddings", { error: err });
	}

	log("INFO", "Example project loaded", {
		projectId,
		name: project.name,
		documents: createdDocs.length,
	});

	return { project, documents: createdDocs };
}

// Reload projects, documents and chunks from SQLite on startup
async function reloadProjectsFromSQLite(): Promise<void> {
	log("INFO", "Reloading projects from SQLite...");

	try {
		const metadataStore = getMetadataStore();

		// Load all projects
		const allProjects = metadataStore.listProjects();
		log("INFO", `Found ${allProjects.length} projects in SQLite`);

		for (const project of allProjects) {
			// Add to memory
			projects.set(project.id, {
				id: project.id,
				name: project.name,
				description: project.description,
				createdAt: project.createdAt.toISOString(),
				updatedAt: project.updatedAt.toISOString(),
			});

			// Load documents for this project
			const projectDocs = metadataStore.listDocumentsByProject(project.id);
			log("INFO", `Project ${project.name}: ${projectDocs.length} documents`);

			for (const doc of projectDocs) {
				documents.set(doc.id, {
					id: doc.id,
					projectId: doc.projectId,
					name: doc.fileName,
					type: doc.type,
					size: doc.fileSize || 0,
					createdAt: doc.createdAt.toISOString(),
				});

				// Load chunks for this document
				const docChunks = metadataStore.getChunksByDocument(doc.id);
				for (const chunk of docChunks) {
					chunks.set(chunk.id, {
						id: chunk.id,
						content: chunk.content,
						docId: chunk.documentId,
						docName: doc.fileName,
					});
				}
				log("DEBUG", `Document ${doc.fileName}: ${docChunks.length} chunks loaded`);
			}

			// Regenerate embeddings for this project
			const projectChunks = Array.from(chunks.values()).filter((c: any) => {
				const doc = documents.get(c.docId);
				return doc && (doc as any).projectId === project.id;
			}) as Array<{
				id: string;
				content: string;
				docId: string;
				docName: string;
			}>;

			if (projectChunks.length > 0) {
				try {
					await embedProjectChunks(project.id, projectChunks);
					const stats = getProjectEmbeddingStats(project.id);
					log("INFO", `Embeddings regenerated for ${project.name}`, stats);
				} catch (err) {
					log("ERROR", `Failed to regenerate embeddings for ${project.name}`, { error: err });
				}
			}
		}

		log("INFO", "Projects reload completed", {
			projects: projects.size,
			documents: documents.size,
			chunks: chunks.size,
		});
	} catch (error) {
		log("ERROR", "Failed to reload projects from SQLite", { error });
	}
}

// Extract content from file based on type
async function extractContent(file: File): Promise<string> {
	const text = await file.text();
	const type = file.name.split(".").pop()?.toLowerCase();

	log("DEBUG", "Extracting content", {
		file: file.name,
		type,
		size: text.length,
	});

	switch (type) {
		case "md":
		case "txt":
			return text;
		case "json":
			try {
				const obj = JSON.parse(text);
				return JSON.stringify(obj, null, 2);
			} catch {
				return text;
			}
		default:
			return text.substring(0, 50000);
	}
}

// Chunk content intelligently
function chunkContent(
	content: string,
	docId: string,
	docName: string,
): Array<{ id: string; content: string; docId: string; docName: string }> {
	const chunks: Array<{
		id: string;
		content: string;
		docId: string;
		docName: string;
	}> = [];
	const paragraphs = content.split(/\n\s*\n/);

	let chunkId = 0;
	let currentChunk = "";

	for (const para of paragraphs) {
		const trimmed = para.trim();
		if (!trimmed) continue;

		if (trimmed.length > 500) {
			if (currentChunk) {
				chunks.push({
					id: `${docId}-chunk-${chunkId++}`,
					content: currentChunk.trim(),
					docId,
					docName,
				});
				currentChunk = "";
			}

			const sentences = trimmed.match(/[^.!?]+[.!?]+/g) || [trimmed];
			let sentenceChunk = "";

			for (const sentence of sentences) {
				if ((sentenceChunk + sentence).length > 800) {
					if (sentenceChunk) {
						chunks.push({
							id: `${docId}-chunk-${chunkId++}`,
							content: sentenceChunk.trim(),
							docId,
							docName,
						});
					}
					sentenceChunk = sentence;
				} else {
					sentenceChunk += ` ${sentence}`;
				}
			}

			if (sentenceChunk.trim()) {
				chunks.push({
					id: `${docId}-chunk-${chunkId++}`,
					content: sentenceChunk.trim(),
					docId,
					docName,
				});
			}
		} else {
			if (`${currentChunk}\n\n${trimmed}`.length > 1000) {
				chunks.push({
					id: `${docId}-chunk-${chunkId++}`,
					content: currentChunk.trim(),
					docId,
					docName,
				});
				currentChunk = trimmed;
			} else {
				currentChunk += (currentChunk ? "\n\n" : "") + trimmed;
			}
		}
	}

	if (currentChunk.trim()) {
		chunks.push({
			id: `${docId}-chunk-${chunkId++}`,
			content: currentChunk.trim(),
			docId,
			docName,
		});
	}

	return chunks;
}

// Find relevant chunks based on query
async function findRelevantChunks(
	query: string,
	projectId: string,
	limit = 5,
): Promise<
	Array<{
		id: string;
		content: string;
		docId: string;
		docName: string;
		relevance: number;
	}>
> {
	log("DEBUG", "Finding relevant chunks", { query: query.substring(0, 50), projectId, limit });

	// Check if we have embeddings in memory
	const hasEmbeddings = hasProjectEmbeddings(projectId);
	const chunksInMemory = Array.from(chunks.values()).filter((c: any) => {
		const doc = documents.get(c.docId);
		return doc && (doc as any).projectId === projectId;
	}).length;

	log("DEBUG", "Search state", {
		hasEmbeddings,
		chunksInMemory,
		totalDocuments: documents.size,
		totalChunks: chunks.size,
	});

	// Try embedding-based search first
	if (hasEmbeddings) {
		try {
			const embeddingResults = await hybridChunkSearch(query, projectId, {
				topK: limit,
				minEmbeddingSimilarity: 0.25,
				keywordWeight: 0.2,
				embeddingWeight: 0.8,
			});

			if (embeddingResults.length > 0) {
				log("INFO", "Using embedding search results", {
					chunks: embeddingResults.length,
					topRelevance: embeddingResults[0]?.relevance,
				});
				return embeddingResults;
			}
			log("WARN", "Embedding search returned no results, trying keyword fallback");
		} catch (error) {
			log("WARN", "Embedding search failed, falling back to keyword search", {
				error: error instanceof Error ? error.message : error,
			});
		}
	} else {
		log("WARN", "No embeddings found for project, using keyword search", { projectId });
	}

	// Fallback: keyword-based search
	return findRelevantChunksKeyword(query, projectId, limit);
}

function findRelevantChunksKeyword(
	query: string,
	projectId: string,
	limit = 5,
): Array<{
	id: string;
	content: string;
	docId: string;
	docName: string;
	relevance: number;
}> {
	log("DEBUG", "Keyword search started", { query: query.substring(0, 50), projectId });

	const queryLower = query.toLowerCase();
	const queryWords = queryLower.split(/\s+/).filter((w) => w.length > 2);
	const keyConcepts = queryLower.split(/\s+/).filter((w) => w.length > 4);

	const projectChunks = Array.from(chunks.values()).filter((c: any) => {
		const doc = documents.get(c.docId);
		return doc && (doc as any).projectId === projectId;
	}) as Array<{ id: string; content: string; docId: string; docName: string }>;

	log("DEBUG", "Keyword search found chunks", {
		projectChunks: projectChunks.length,
		totalChunks: chunks.size,
		documents: documents.size,
		queryWords: queryWords.length,
		keyConcepts: keyConcepts,
	});

	const scored = projectChunks.map((chunk) => {
		const contentLower = chunk.content.toLowerCase();
		let score = 0;

		if (contentLower.includes(queryLower)) {
			score += 20;
		}

		for (const concept of keyConcepts) {
			if (contentLower.includes(concept)) {
				score += 3;
				if (chunk.content.startsWith("#") && chunk.content.toLowerCase().includes(concept)) {
					score += 5;
				}
				if (contentLower.substring(0, 100).includes(concept)) {
					score += 2;
				}
			}
		}

		for (const word of queryWords) {
			if (contentLower.includes(word)) {
				score += 1;
			}
		}

		const normalizedScore = score / (1 + chunk.content.length / 300);

		return {
			...chunk,
			relevance: Math.min(normalizedScore / 5, 1),
		};
	});

	const results = scored
		.filter((c) => c.relevance > 0.05)
		.sort((a, b) => b.relevance - a.relevance)
		.slice(0, limit);

	log("INFO", "Keyword search completed", {
		results: results.length,
		topRelevance: results[0]?.relevance || 0,
	});

	return results;
}

// Simple embedding using keyword extraction (placeholder for real embeddings)
function extractKeywords(text: string): Set<string> {
	const stopWords = new Set([
		"este",
		"esta",
		"esto",
		"para",
		"porque",
		"como",
		"cuando",
		"donde",
		"sobre",
		"entre",
		"desde",
		"hasta",
		"tambien",
		"entonces",
		"the",
		"and",
		"for",
		"are",
		"but",
		"not",
		"you",
		"all",
		"can",
		"had",
		"her",
		"was",
		"one",
		"our",
		"out",
		"day",
		"get",
		"has",
		"him",
		"his",
		"how",
		"its",
		"may",
		"new",
		"now",
		"old",
		"see",
		"two",
		"who",
		"boy",
		"did",
		"she",
		"use",
		"her",
		"way",
		"many",
		"oil",
		"sit",
		"set",
		"run",
		"eat",
		"far",
		"sea",
		"eye",
		"ago",
		"off",
		"too",
		"any",
		"say",
		"man",
		"try",
		"ask",
		"end",
		"why",
		"let",
		"put",
		"say",
		"she",
		"try",
		"way",
		"own",
		"say",
		"too",
		"old",
		"tell",
		"very",
		"when",
		"come",
		"could",
		"would",
		"there",
		"their",
		"what",
		"said",
		"each",
		"which",
		"will",
		"about",
		"if",
		"than",
		"them",
	]);

	return new Set(
		text
			.toLowerCase()
			.replace(/[^\wáéíóúñü]/g, " ")
			.split(/\s+/)
			.filter((w) => w.length > 4 && !stopWords.has(w) && !/^\d+$/.test(w)),
	);
}

// Calculate similarity between two texts (Jaccard similarity on keywords)
function calculateSimilarity(text1: string, text2: string): number {
	const keywords1 = extractKeywords(text1);
	const keywords2 = extractKeywords(text2);

	const intersection = new Set([...keywords1].filter((x) => keywords2.has(x)));
	const union = new Set([...keywords1, ...keywords2]);

	return union.size === 0 ? 0 : intersection.size / union.size;
}

// Get or create project knowledge graph
function getProjectKG(projectId: string) {
	if (!projectKnowledgeGraphs.has(projectId)) {
		projectKnowledgeGraphs.set(projectId, {
			entities: new Map(),
			relations: new Map(),
			offTopicInteractions: [],
		});
	}
	return projectKnowledgeGraphs.get(projectId)!;
}

// Extract project theme from documents
function extractProjectTheme(projectId: string): string {
	const projectDocs = Array.from(documents.values()).filter((d: any) => d.projectId === projectId);
	const allContent = projectDocs.map((d: any) => `${d.name} ${d.contentPreview || ""}`).join(" ");
	return allContent;
}

// Assess relevance of interaction to project theme
function assessRelevance(
	query: string,
	response: string,
	projectId: string,
	relevantChunks: Array<{ relevance: number }>,
	sessionId?: string,
): {
	similarity: number;
	isOnTopic: boolean;
	confidence: "high" | "medium" | "low";
	suggestedAction: "enrich_kg" | "general_mode" | "suggest_new_project";
} {
	// Get inference settings for this session
	const settings = getInferenceSettings(sessionId);

	const projectTheme = extractProjectTheme(projectId);
	const interactionText = `${query} ${response}`;

	// Calculate semantic similarity
	const semanticSimilarity = calculateSimilarity(interactionText, projectTheme);

	// Calculate chunk-based relevance (if we found relevant chunks, it's likely on-topic)
	const maxChunkRelevance =
		relevantChunks.length > 0 ? Math.max(...relevantChunks.map((c) => c.relevance)) : 0;

	// Combined score: weight chunk relevance based on settings
	let similarity: number;
	const chunkWeight = settings.embeddingWeight;
	if (maxChunkRelevance > settings.minChunkRelevance) {
		// If we found relevant chunks, boost the score using settings weight
		similarity = Math.max(semanticSimilarity, maxChunkRelevance * chunkWeight);
	} else {
		similarity = semanticSimilarity;
	}

	let confidence: "high" | "medium" | "low";
	let suggestedAction: "enrich_kg" | "general_mode" | "suggest_new_project";

	const onTopicThreshold = settings.minSimilarityThreshold;

	if (similarity >= 0.85 || maxChunkRelevance > 0.6) {
		confidence = "high";
		suggestedAction = "enrich_kg";
	} else if (similarity >= onTopicThreshold || maxChunkRelevance > settings.minChunkRelevance) {
		confidence = "medium";
		suggestedAction = "enrich_kg";
	} else if (similarity >= HYBRID_CONFIG.relevanceThresholds.generalMode) {
		confidence = "low";
		suggestedAction = "general_mode";
	} else {
		confidence = "low";
		suggestedAction = "suggest_new_project";
	}

	// Determine if on-topic: either by combined similarity OR by chunk relevance threshold from settings
	const isOnTopic =
		similarity >= onTopicThreshold || maxChunkRelevance >= settings.minChunkRelevance;

	return {
		similarity,
		isOnTopic,
		confidence,
		suggestedAction,
	};
}

// Track off-topic interaction
function trackOffTopicInteraction(
	projectId: string,
	query: string,
	relevance: { similarity: number },
) {
	const kg = getProjectKG(projectId);
	kg.offTopicInteractions.push({
		query,
		timestamp: new Date(),
		similarity: relevance.similarity,
	});

	// Clean old interactions (older than 7 days)
	const cutoff = new Date(
		Date.now() - HYBRID_CONFIG.newProjectSuggestion.timeWindowDays * 24 * 60 * 60 * 1000,
	);
	kg.offTopicInteractions = kg.offTopicInteractions.filter((i) => i.timestamp > cutoff);
}

// Check if should suggest new project
function checkForNewProjectSuggestion(projectId: string): {
	suggest: boolean;
	theme?: string;
	count: number;
} {
	const kg = getProjectKG(projectId);

	if (kg.offTopicInteractions.length < HYBRID_CONFIG.newProjectSuggestion.minInteractions) {
		return { suggest: false, count: kg.offTopicInteractions.length };
	}

	// Check consistency of off-topic theme
	const queries = kg.offTopicInteractions.map((i) => i.query);
	let consistentQueries = 0;

	for (let i = 0; i < queries.length; i++) {
		let consistent = 0;
		for (let j = 0; j < queries.length; j++) {
			if (i !== j && calculateSimilarity(queries[i], queries[j]) > 0.5) {
				consistent++;
			}
		}
		if (consistent >= 2) consistentQueries++;
	}

	const consistency = consistentQueries / queries.length;

	if (consistency >= HYBRID_CONFIG.newProjectSuggestion.minConsistency) {
		// Extract common theme from off-topic queries
		const commonWords = extractKeywords(queries.join(" "));
		const theme = Array.from(commonWords).slice(0, 5).join(" ");

		return { suggest: true, theme, count: queries.length };
	}

	return { suggest: false, count: queries.length };
}

// Update knowledge graph with new information
function updateProjectKnowledge(
	projectId: string,
	query: string,
	response: string,
	chunks: Array<{ docName: string; content: string }>,
	relevance: { similarity: number; confidence: string },
) {
	const kg = getProjectKG(projectId);

	// Extract entities from query and response
	const queryKeywords = extractKeywords(query);
	const responseKeywords = extractKeywords(response);

	// Add document entities
	const docNames = new Set(chunks.map((c) => c.docName));
	docNames.forEach((docName) => {
		if (!kg.entities.has(docName)) {
			kg.entities.set(docName, {
				id: docName,
				name: docName,
				type: "document",
				relevance: 1.0,
				createdAt: new Date(),
				lastAccessed: new Date(),
			});
		} else {
			const entity = kg.entities.get(docName)!;
			entity.lastAccessed = new Date();
		}
	});

	// Add extracted entities (keywords with high relevance)
	const allKeywords = new Set([...queryKeywords, ...responseKeywords]);
	allKeywords.forEach((keyword) => {
		if (keyword.length > 5 && !kg.entities.has(keyword)) {
			kg.entities.set(keyword, {
				id: keyword,
				name: keyword,
				type: "extracted",
				relevance: relevance.similarity,
				createdAt: new Date(),
				lastAccessed: new Date(),
			});
		}
	});

	// Create relations between entities mentioned together
	const entityList = Array.from(allKeywords).filter((k) => kg.entities.has(k));
	for (let i = 0; i < entityList.length; i++) {
		for (let j = i + 1; j < entityList.length; j++) {
			const relationId = `${entityList[i]}->${entityList[j]}`;
			if (!kg.relations.has(relationId)) {
				kg.relations.set(relationId, {
					source: entityList[i],
					target: entityList[j],
					type: relevance.similarity >= 0.85 ? "relates" : "weak",
					strength: relevance.similarity,
					createdAt: new Date(),
					lastReinforced: new Date(),
				});
			} else {
				const relation = kg.relations.get(relationId)!;
				relation.lastReinforced = new Date();
				relation.strength = Math.min(relation.strength + 0.1, 1.0);
			}
		}
	}

	log("DEBUG", "Knowledge graph updated", {
		projectId,
		entities: kg.entities.size,
		relations: kg.relations.size,
		relevance: relevance.similarity,
	});
}

// Expand query with conversation context
function expandQueryWithContext(
	query: string,
	history: Array<{ role: string; content: string }>,
): string {
	if (history.length < 2) return query;

	const queryLower = query.toLowerCase();

	const followUpIndicators = [
		"y ",
		"pero ",
		"entonces ",
		"además ",
		"también ",
		"como ",
		"por qué ",
		"porque ",
		"and ",
		"but ",
		"so ",
		"then ",
		"also ",
		"how ",
		"why ",
		"what about ",
		"tell me more",
		"puedes explicar",
		"puedes aclarar",
		"puedes dar",
		"can you explain",
		"can you clarify",
		"elabora",
		"expande",
		"más detalles",
		"more details",
		"ejemplo",
		"example",
		"otro",
		"another",
		"siguiente",
		"next",
		"anterior",
		"previous",
		"it",
		"that",
		"this",
	];

	const isFollowUp =
		followUpIndicators.some(
			(ind) => queryLower.startsWith(ind) || queryLower.includes(` ${ind}`),
		) || query.length < 50;

	if (!isFollowUp) return query;

	const recentMessages = history.slice(-4);
	const keyTerms = new Set<string>();

	for (const msg of recentMessages) {
		const words = msg.content
			.toLowerCase()
			.replace(/[^\wáéíóúñü]/g, " ")
			.split(/\s+/)
			.filter(
				(w) =>
					w.length > 5 &&
					!["sobre", "cuando", "donde", "porque", "entonces", "tambien", "después"].includes(w),
			);

		words.forEach((w) => keyTerms.add(w));
	}

	const contextTerms = Array.from(keyTerms).slice(0, 8).join(" ");
	const expandedQuery = contextTerms ? `${query} ${contextTerms}` : query;

	log("DEBUG", "Expanded follow-up query", {
		original: query,
		expanded: expandedQuery,
	});

	return expandedQuery;
}

// Build system prompt based on coverage and mode
function buildHybridSystemPrompt(
	context: string,
	docNames: string[],
	coverage: "full" | "high" | "medium" | "low" | "minimal",
	sessionId?: string,
): string {
	const docList = docNames.map((name, i) => `[${i + 1}] ${name}`).join("\n");

	// Get settings for this session
	const inferenceSettings = getInferenceSettings(sessionId);
	const personalityConfig = getPersonalityConfig(sessionId);

	// Build personality injection
	const personalityPrompt = buildPersonalityPrompt(sessionId);

	const basePrompt = `Eres ${personalityConfig.name}, un asistente experto. Responde basándote en el contexto proporcionado.

${personalityPrompt}

=== CONTEXTO DE DOCUMENTOS ===
${context}
=== FIN DEL CONTEXTO ===

DOCUMENTOS REFERENCIADOS:
${docList}

NIVEL DE INFERENCIA: ${inferenceSettings.level.toUpperCase()}
`;

	// Adjust rules based on inference level
	const inferenceRule = inferenceSettings.allowInference
		? '2. Si el contexto no define explícitamente el concepto pero describe elementos relacionados, INFIERE una respuesta basada en esos elementos\n3. Cita fuentes usando [1], [2], etc.\n4. Si haces inferencias, indícalo con: "[Inferencia: ...]"\n5. Sé conciso y preciso'
		: "2. Usa ÚNICAMENTE información explícita en los documentos\n3. NO infieras ni asumas información no presente\n4. Cita fuentes usando [1], [2], etc.\n5. Sé conciso y preciso";

	const highInferenceRule = inferenceSettings.allowInference
		? '2. CONSTRUYE respuestas conectando conceptos relacionados del contexto\n3. Puedes INFERIR definiciones a partir de descripciones de elementos relacionados\n4. Cita fuentes usando [1], [2], etc.\n5. Marca inferencias como: "[Inferencia: ...]"'
		: "2. Usa ÚNICAMENTE información explícita en los documentos\n3. NO infieras ni sintetices información no presente\n4. Cita fuentes usando [1], [2], etc.";

	switch (coverage) {
		case "full":
			return `${basePrompt}REGLAS:
1. Responde usando la información del CONTEXTO arriba
${inferenceRule}`;

		case "high":
			return `${basePrompt}REGLAS:
1. Usa PRIMARIAMENTE la información del CONTEXTO (≥ 70% de la respuesta)
${highInferenceRule}`;

		case "medium":
			return `${basePrompt}REGLAS:
1. Usa la información del CONTEXTO como base (≥ 60%)
2. EXPLICA conceptos usando la información disponible como punto de partida
3. CONECTA ideas relacionadas para formar respuestas coherentes
4. Cita fuentes usando [1], [2], etc.
5. Marca síntesis como: "[Síntesis: ...]"`;

		case "low":
			return `${basePrompt}REGLAS:
1. Usa la información del CONTEXTO que tengas disponible
2. INDICA explícitamente: "Los documentos mencionan brevemente que..."
3. Puedes completar con conocimiento general del dominio
4. Marca claramente: "[Ampliación: ...]" cuando añadas información
5. NUNCA contradigas los documentos`;

		case "minimal":
			return `${basePrompt}REGLAS:
1. INDICA: "Los documentos no contienen información sobre este tema"
2. Ofrece responder con conocimiento general si el usuario lo desea
3. NO inventes que los documentos dicen algo que no dicen`;
	}
}

// Estimate coverage of query by chunks
function estimateCoverage(
	query: string,
	chunks: Array<{ relevance: number; content: string }>,
	sessionId?: string,
): "full" | "high" | "medium" | "low" | "minimal" {
	if (chunks.length === 0) return "minimal";

	// Get inference settings for this session
	const settings = getInferenceSettings(sessionId);

	const totalRelevance = chunks.reduce((sum, c) => sum + c.relevance, 0);
	const avgRelevance = totalRelevance / chunks.length;
	const maxRelevance = Math.max(...chunks.map((c) => c.relevance));

	// Check if query keywords are well covered (keyword-based)
	const queryKeywords = extractKeywords(query);
	let coveredKeywords = 0;

	for (const keyword of queryKeywords) {
		for (const chunk of chunks) {
			if (chunk.content.toLowerCase().includes(keyword)) {
				coveredKeywords++;
				break;
			}
		}
	}

	const coverageRatio = queryKeywords.size > 0 ? coveredKeywords / queryKeywords.size : 0;

	// EMBEDDING-FIRST: Prioritize semantic relevance based on settings
	// Adjust thresholds based on inference level
	const embeddingThreshold =
		settings.level === "strict" ? 0.85 : settings.level === "creative" ? 0.6 : 0.75;
	const highThreshold =
		settings.level === "strict" ? 0.7 : settings.level === "creative" ? 0.4 : 0.55;

	if (maxRelevance > embeddingThreshold || (avgRelevance > 0.6 && coverageRatio > 0.3))
		return "full";
	if (maxRelevance > highThreshold || (avgRelevance > 0.4 && coverageRatio > 0.2)) return "high";
	if (avgRelevance > 0.25 || coverageRatio > 0.3) return "medium";
	if (avgRelevance > 0.15 || coverageRatio > 0.15) return "low";
	return "minimal";
}

// Query DeepSeek with hybrid strategy
async function queryWithDeepSeek(
	query: string,
	context: string,
	history: Array<{ role: string; content: string }>,
	docNames: string[],
	mode: "project_knowledge" | "general_conversation",
	coverage: "full" | "high" | "medium" | "low" | "minimal",
	sessionId?: string,
): Promise<{ content: string; mode: string; coverage: string }> {
	if (!deepseek) {
		return {
			content: `Respuesta simulada:\n\nBasado en:\n${docNames.join(", ")}\n\nPregunta: ${query}`,
			mode: "simulated",
			coverage: coverage,
		};
	}

	let systemPrompt: string;

	if (mode === "general_conversation") {
		systemPrompt = `Eres un asistente experto. Los documentos del proyecto no cubren este tema específico.

REGLAS:
1. Responde con tu conocimiento general
2. INDICA claramente: "Este tema está fuera del alcance de los documentos del proyecto"
3. Sé útil pero no inventes información específica
4. Si el usuario quiere información basada en documentos, indica que no hay documentos relevantes cargados`;
	} else {
		systemPrompt = buildHybridSystemPrompt(context, docNames, coverage, sessionId);
	}

	const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
		{ role: "system", content: systemPrompt },
		...history
			.slice(-4)
			.map((m) => ({ role: m.role as "user" | "assistant" | "system", content: m.content })),
		{ role: "user", content: query },
	];

	try {
		const response = await deepseek.chat(messages, {
			temperature: 0.3,
			maxTokens: 1500,
		});

		log("INFO", "DeepSeek response", {
			tokens: response.tokensUsed,
			mode,
			coverage,
		});

		return {
			content: response.content,
			mode,
			coverage,
		};
	} catch (error) {
		log("ERROR", "DeepSeek failed", {
			error: error instanceof Error ? error.message : "Unknown",
		});
		throw error;
	}
}

// API Router
async function handleApi(req: Request): Promise<Response | null> {
	const url = new URL(req.url);
	const pathname = url.pathname;
	const method = req.method;

	if (method === "OPTIONS") {
		return new Response(null, { headers: corsHeaders });
	}

	// Health check endpoint (no /api prefix)
	if (pathname === "/health" && method === "GET") {
		return json({
			status: "ok",
			timestamp: new Date().toISOString(),
			version: "0.1.0",
		});
	}

	try {
		// GET /api/projects
		if (pathname === "/api/projects" && method === "GET") {
			// Get projects from memory Map
			const memoryProjects = Array.from(projects.values());

			// Also get projects from SQLite
			const metadataStore = getMetadataStore();
			const dbProjects = metadataStore.listProjects();

			// Merge, avoiding duplicates (memory takes precedence)
			const projectMap = new Map();
			for (const p of dbProjects) {
				projectMap.set(p.id, {
					id: p.id,
					name: p.name,
					description: p.description,
					createdAt: p.createdAt.toISOString(),
					updatedAt: p.updatedAt.toISOString(),
				});
			}
			for (const p of memoryProjects) {
				projectMap.set(p.id, p);
			}

			// Add document count for each project
			const result = Array.from(projectMap.values()).map((p: any) => {
				const docCount = Array.from(documents.values()).filter(
					(d: any) => d.projectId === p.id,
				).length;
				return {
					...p,
					documentCount: docCount,
				};
			});

			return json(result);
		}

		// POST /api/projects
		if (pathname === "/api/projects" && method === "POST") {
			const body = (await req.json()) as { name: string; description?: string };
			const project = {
				id: crypto.randomUUID(),
				name: body.name,
				description: body.description || "",
				createdAt: new Date().toISOString(),
				updatedAt: new Date().toISOString(),
			};
			projects.set(project.id, project);

			// Also save to SQLite
			const metadataStore = getMetadataStore();
			metadataStore.createProject({
				id: project.id,
				name: project.name,
				description: project.description,
				config: DEFAULT_PROJECT_CONFIG,
				createdAt: new Date(project.createdAt),
				updatedAt: new Date(project.updatedAt),
			});

			// Initialize knowledge graph for project
			projectKnowledgeGraphs.set(project.id, {
				entities: new Map(),
				relations: new Map(),
				offTopicInteractions: [],
			});

			log("INFO", "Project created", { id: project.id, name: project.name });
			return json(project, 201);
		}

		// POST /api/projects/load-example
		if (pathname === "/api/projects/load-example" && method === "POST") {
			try {
				// Check if example project already exists
				const existingExample = Array.from(projects.values()).find((p: any) => p.isExample);
				if (existingExample) {
					return json({
						message: "Example project already exists",
						project: existingExample,
					});
				}

				const { project, documents: exampleDocs } = await loadExampleProject();

				return json(
					{
						message: "Example project loaded successfully",
						project,
						documents: exampleDocs,
					},
					201,
				);
			} catch (error) {
				log("ERROR", "Failed to load example project", {
					error: error instanceof Error ? error.message : "Unknown",
				});
				return json({ error: "Failed to load example project" }, 500);
			}
		}

		// GET /api/projects/:id
		const projectGetMatch = pathname.match(/^\/api\/projects\/([^\/]+)$/);
		if (projectGetMatch && method === "GET") {
			const projectId = projectGetMatch[1];
			// First check in-memory Map
			let project = projects.get(projectId);

			// If not found, check SQLite
			if (!project) {
				const metadataStore = getMetadataStore();
				const dbProject = metadataStore.getProjectById(projectId);
				if (dbProject) {
					project = {
						id: dbProject.id,
						name: dbProject.name,
						description: dbProject.description,
						createdAt: dbProject.createdAt.toISOString(),
						updatedAt: dbProject.updatedAt.toISOString(),
					};
					// Cache in memory for future requests
					projects.set(projectId, project);
				}
			}

			if (!project) return json({ error: "Not found" }, 404);
			return json(project);
		}

		// DELETE /api/projects/:id
		if (projectGetMatch && method === "DELETE") {
			const projectId = projectGetMatch[1];
			const metadataStore = getMetadataStore();

			// Check if project exists
			const project = projects.get(projectId) || metadataStore.getProjectById(projectId);
			if (!project) {
				return json({ error: "Project not found" }, 404);
			}

			try {
				// Delete from SQLite (cascades to documents, chunks, sessions)
				metadataStore.deleteProject(projectId);

				// Delete from memory
				projects.delete(projectId);

				// Delete associated documents from memory
				const docsToDelete = Array.from(documents.values()).filter(
					(d: any) => d.projectId === projectId,
				);
				for (const doc of docsToDelete) {
					documents.delete(doc.id);
					// Delete associated chunks
					const chunksToDelete = Array.from(chunks.values()).filter((c: any) => c.docId === doc.id);
					for (const chunk of chunksToDelete) {
						chunks.delete(chunk.id);
					}
				}

				// Clear embeddings
				clearProjectEmbeddings(projectId);

				// Delete knowledge graph
				projectKnowledgeGraphs.delete(projectId);

				log("INFO", "Project deleted", { projectId });
				return json({ message: "Project deleted successfully" });
			} catch (error) {
				log("ERROR", "Failed to delete project", { projectId, error });
				return json({ error: "Failed to delete project" }, 500);
			}
		}

		// GET /api/projects/:id/documents
		const projectDocsMatch = pathname.match(/^\/api\/projects\/([^\/]+)\/documents$/);
		if (projectDocsMatch && method === "GET") {
			const projectId = projectDocsMatch[1];

			// Get documents from memory Map
			const memoryDocs = Array.from(documents.values()).filter(
				(d: any) => d.projectId === projectId,
			);

			// Also get documents from SQLite
			const metadataStore = getMetadataStore();
			const dbDocs = metadataStore.listDocumentsByProject(projectId);

			// Merge, avoiding duplicates (memory takes precedence)
			const docMap = new Map();
			for (const d of dbDocs) {
				docMap.set(d.id, {
					id: d.id,
					projectId: d.projectId,
					name: d.fileName,
					fileName: d.fileName,
					type: d.type,
					size: d.fileSize,
					fileSize: d.fileSize,
					status: d.status,
					chunkCount: d.chunkCount,
					tokenCount: d.tokenCount,
					createdAt: d.createdAt.toISOString(),
					updatedAt: d.updatedAt.toISOString(),
				});
			}
			for (const d of memoryDocs) {
				docMap.set(d.id, d);
			}

			return json(Array.from(docMap.values()));
		}

		// POST /api/projects/:id/documents
		if (projectDocsMatch && method === "POST") {
			const formData = await req.formData();
			const file = formData.get("file") as File;
			if (!file) return json({ error: "No file provided" }, 400);

			log("INFO", "Uploading document", { name: file.name, size: file.size });

			const content = await extractContent(file);
			const projectId = projectDocsMatch[1];

			// Ensure project exists in metadata store
			const metadataStore = getMetadataStore();
			let dbProject = metadataStore.getProjectById(projectId);
			if (!dbProject) {
				const memProject = projects.get(projectId);
				if (memProject) {
					metadataStore.createProject({
						id: memProject.id,
						name: memProject.name,
						description: memProject.description,
						config: DEFAULT_PROJECT_CONFIG,
						createdAt: new Date(memProject.createdAt),
						updatedAt: new Date(memProject.updatedAt),
					});
					dbProject = metadataStore.getProjectById(projectId);
				}
			}

			if (!dbProject) {
				return json({ error: "Project not found" }, 404);
			}

			const doc = {
				id: crypto.randomUUID(),
				projectId: projectId,
				name: file.name,
				fileName: file.name,
				type: file.name.split(".").pop() || "unknown",
				size: file.size,
				fileSize: file.size,
				contentPreview: `${content.substring(0, 200)}...`,
				status: DocumentStatus.INDEXED,
				chunkCount: 0,
				tokenCount: Math.ceil(content.length / 4),
				createdAt: new Date().toISOString(),
				updatedAt: new Date().toISOString(),
			};

			const docChunks = chunkContent(content, doc.id, doc.name);
			doc.chunkCount = docChunks.length;

			// Store chunks in memory
			for (const chunk of docChunks) {
				chunks.set(chunk.id, chunk);
			}

			documents.set(doc.id, doc);

			// Save document to SQLite
			const fileExt = file.name.split(".").pop()?.toLowerCase() || "txt";
			const docType =
				fileExt === "md" || fileExt === "txt"
					? DocumentType.TXT
					: fileExt === "json"
						? DocumentType.JSON
						: fileExt === "yaml" || fileExt === "yml"
							? DocumentType.YAML
							: fileExt === "csv"
								? DocumentType.CSV
								: fileExt === "pdf"
									? DocumentType.PDF
									: fileExt === "docx"
										? DocumentType.DOCX
										: DocumentType.TXT;

			metadataStore.createDocument({
				id: doc.id,
				projectId: doc.projectId,
				hash: crypto.randomUUID(), // Generate a hash for the file
				type: docType,
				fileName: doc.fileName,
				filePath: undefined,
				fileSize: doc.fileSize,
				metadata: {
					encoding: "utf-8",
					lineCount: content.split("\n").length,
					hasFrontmatter: content.startsWith("---"),
				},
				status: DocumentStatus.INDEXED,
				chunkCount: doc.chunkCount,
				tokenCount: doc.tokenCount,
				createdAt: new Date(doc.createdAt),
				updatedAt: new Date(doc.updatedAt),
			});

			// Save chunks to SQLite
			for (const chunk of docChunks) {
				metadataStore.createChunk({
					id: chunk.id,
					documentId: chunk.docId,
					projectId: projectId,
					content: chunk.content,
					positionStart: 0,
					positionEnd: chunk.content.length,
					metadata: {
						type: "paragraph",
						weight: 1.0,
					},
					createdAt: new Date(),
				});
			}

			// Update knowledge graph with document entity
			const kg = getProjectKG(projectId);
			kg.entities.set(doc.name, {
				id: doc.name,
				name: doc.name,
				type: "document",
				relevance: 1.0,
				createdAt: new Date(),
				lastAccessed: new Date(),
			});

			// Generate embeddings for new chunks
			try {
				const projectChunks = Array.from(chunks.values()).filter((c: any) => {
					const d = documents.get(c.docId);
					return d && (d as any).projectId === projectId;
				}) as Array<{
					id: string;
					content: string;
					docId: string;
					docName: string;
				}>;

				await embedProjectChunks(projectId, projectChunks);
			} catch (err) {
				log("ERROR", "Failed to generate embeddings for new document", {
					error: err,
				});
			}

			log("INFO", "Document indexed and saved to SQLite", { id: doc.id, chunks: docChunks.length });

			return json(doc, 201);
		}

		// GET /api/projects/:id/sessions - Get all sessions for a project
		const projectSessionsMatch = pathname.match(/^\/api\/projects\/([^\/]+)\/sessions$/);
		if (projectSessionsMatch && method === "GET") {
			const projectId = projectSessionsMatch[1];
			const projectSessions = sessionRepo.getSessionsByProject(projectId);
			return json({
				projectId,
				sessions: projectSessions,
			});
		}

		// POST /api/projects/:id/sessions - Create a new session for a project
		if (projectSessionsMatch && method === "POST") {
			const projectId = projectSessionsMatch[1];
			const body = (await req.json()) as {
				name?: string;
				personality?: string;
				inferenceLevel?: string;
			};
			const { name, personality, inferenceLevel } = body;

			// Ensure project exists in metadata store for FK constraint
			const metadataStore = getMetadataStore();
			let project = metadataStore.getProjectById(projectId);
			if (!project) {
				// Get project from memory map
				const memProject = projects.get(projectId);
				if (memProject) {
					// Save to metadata store
					metadataStore.createProject({
						id: memProject.id,
						name: memProject.name,
						description: memProject.description,
						config: DEFAULT_PROJECT_CONFIG,
						createdAt: new Date(memProject.createdAt),
						updatedAt: new Date(memProject.updatedAt),
					});
					project = metadataStore.getProjectById(projectId);
				}
			}

			if (!project) {
				return json({ error: "Project not found" }, 404);
			}

			const session = await sessionRepo.createSession({
				projectId,
				name,
				personality,
				inferenceLevel,
			});

			return json(
				{
					id: session.id,
					projectId,
					name: session.name,
					messageCount: 0,
					createdAt: session.createdAt,
					updatedAt: session.updatedAt,
					personality: session.personality,
					inferenceLevel: session.inferenceLevel,
				},
				201,
			);
		}

		// GET /api/projects/:id/stats
		const projectStatsMatch = pathname.match(/^\/api\/projects\/([^\/]+)\/stats$/);
		if (projectStatsMatch && method === "GET") {
			const docs = Array.from(documents.values()).filter(
				(d: any) => d.projectId === projectStatsMatch[1],
			);
			const docChunks = Array.from(chunks.values()).filter((c: any) => {
				const doc = documents.get(c.docId);
				return doc && (doc as any).projectId === projectStatsMatch[1];
			});

			const kg = getProjectKG(projectStatsMatch[1]);

			return json({
				documentCount: docs.length,
				chunkCount: docChunks.length,
				queryCount: logs.filter((l) => l.message === "Query processed").length,
				storageSize: docs.reduce((sum: number, d: any) => sum + (d.fileSize || 0), 0),
				knowledgeGraph: {
					entities: kg.entities.size,
					relations: kg.relations.size,
				},
			});
		}

		// GET /api/projects/:id/knowledge-graph
		const projectKGMatch = pathname.match(/^\/api\/projects\/([^\/]+)\/knowledge-graph$/);
		if (projectKGMatch && method === "GET") {
			const kg = getProjectKG(projectKGMatch[1]);
			return json({
				entities: Array.from(kg.entities.values()),
				relations: Array.from(kg.relations.values()),
			});
		}

		// GET /api/sessions/:id/messages - Get messages for a session
		const sessionMessagesMatch = pathname.match(/^\/api\/sessions\/([^\/]+)\/messages$/);
		if (sessionMessagesMatch && method === "GET") {
			const sessionId = sessionMessagesMatch[1];
			const messages = sessionRepo.getMessagesBySession(sessionId, 100);
			return json({
				sessionId,
				messages: messages.map((m) => ({
					id: m.id,
					role: m.role,
					content: m.content,
					sources: m.sources,
					confidence: m.confidence,
					thinking: m.thinking,
					mode: m.mode,
					coverage: m.coverage,
					relevance: m.relevance,
					createdAt: m.createdAt,
				})),
			});
		}

		// DELETE /api/sessions/:id - Delete a session
		const sessionDeleteMatch = pathname.match(/^\/api\/sessions\/([^\/]+)$/);
		if (sessionDeleteMatch && method === "DELETE") {
			const sessionId = sessionDeleteMatch[1];

			// Check if session exists
			const session = sessionRepo.getSessionById(sessionId);
			if (!session) {
				return json({ error: "Session not found" }, 404);
			}

			try {
				// Delete from SQLite (cascades to messages)
				sessionRepo.deleteSession(sessionId);

				log("INFO", "Session deleted", { sessionId });
				return json({ message: "Session deleted successfully" });
			} catch (error) {
				log("ERROR", "Failed to delete session", { sessionId, error });
				return json({ error: "Failed to delete session" }, 500);
			}
		}

		// POST /api/query
		if (pathname === "/api/query" && method === "POST") {
			const body = (await req.json()) as any;
			const { projectId, query, sessionId, useThinking } = body;

			log("INFO", "Query received", {
				projectId,
				query: query?.substring(0, 50),
				sessionId,
			});

			// Get or create session from SQLite
			let session = sessionRepo.getSessionById(sessionId);
			if (!session) {
				session = await sessionRepo.createSession({
					projectId,
					name: `Chat ${new Date().toLocaleDateString()}`,
				});
				log("DEBUG", "New session created", {
					sessionId: session.id,
					projectId,
				});
			}

			// Load messages from SQLite
			const sessionMessages = sessionRepo.getMessagesBySession(session.id, 10);
			const messagesForContext = sessionMessages.map((m) => ({
				role: m.role,
				content: m.content,
			}));

			// Expand query with context for better retrieval
			const expandedQuery = expandQueryWithContext(query, messagesForContext);

			// Find relevant chunks
			const relevantChunks = await findRelevantChunks(expandedQuery, projectId, 5);
			const context = relevantChunks
				.map((c) => `[Documento: ${c.docName}]\n${c.content}`)
				.join("\n\n---\n\n");
			const docNames = [...new Set(relevantChunks.map((c) => c.docName))];

			// Estimate coverage with session settings
			const coverage = estimateCoverage(query, relevantChunks, session.id);

			// Assess relevance to project theme with session settings
			const relevance = assessRelevance(query, "", projectId, relevantChunks, session.id);

			// Determine mode based on relevance
			const mode: "project_knowledge" | "general_conversation" = relevance.isOnTopic
				? "project_knowledge"
				: "general_conversation";

			log("DEBUG", "Query analysis", {
				chunks: relevantChunks.length,
				coverage,
				relevance: relevance.similarity,
				isOnTopic: relevance.isOnTopic,
				maxChunkRelevance:
					relevantChunks.length > 0 ? Math.max(...relevantChunks.map((c) => c.relevance)) : 0,
				inferenceLevel: getInferenceSettings(session.id).level,
				mode,
			});

			// Query with hybrid strategy (pass sessionId for inference settings)
			const result = await queryWithDeepSeek(
				query,
				context,
				messagesForContext,
				docNames,
				mode,
				coverage,
				session.id,
			);

			// Save messages to SQLite
			await sessionRepo.addMessage({
				sessionId: session.id,
				role: "user",
				content: query,
			});
			await sessionRepo.addMessage({
				sessionId: session.id,
				role: "assistant",
				content: result.content,
				mode: result.mode,
				coverage: result.coverage,
			});

			// Handle knowledge graph and off-topic tracking
			let newProjectSuggestion = null;

			if (relevance.isOnTopic) {
				// Enrich knowledge graph
				updateProjectKnowledge(projectId, query, result.content, relevantChunks, relevance);
			} else {
				// Track off-topic interaction
				trackOffTopicInteraction(projectId, query, relevance);

				// Check if should suggest new project
				const suggestion = checkForNewProjectSuggestion(projectId);
				if (suggestion.suggest) {
					newProjectSuggestion = {
						message: `He notado que has estado preguntando frecuentemente sobre "${suggestion.theme}". ¿Te gustaría crear un nuevo proyecto para este tema?`,
						suggestedTheme: suggestion.theme,
						interactionCount: suggestion.count,
					};
				}
			}

			// Get updated message count
			const updatedMessages = sessionRepo.getMessagesBySession(session.id, 100);

			log("INFO", "Query processed", {
				sessionId: session.id,
				historyLength: updatedMessages.length,
				mode,
				relevance: relevance.similarity,
			});

			return json({
				content: result.content,
				sources: relevantChunks.map((c) => ({
					chunkId: c.id,
					documentId: c.docId,
					documentName: c.docName,
					content: `${c.content.substring(0, 100)}...`,
					relevance: c.relevance,
				})),
				confidence: relevantChunks.length > 0 ? "high" : "low",
				sessionId: session.id,
				mode: result.mode,
				coverage: result.coverage,
				relevance: relevance.similarity,
				newProjectSuggestion,
				thinking: useThinking
					? `Chunks: ${relevantChunks.length}, Relevancia: ${Math.round(relevance.similarity * 100)}%`
					: undefined,
			});
		}

		// POST /api/query/stream
		if (pathname === "/api/query/stream" && method === "POST") {
			const body = (await req.json()) as any;
			const { projectId, query, sessionId } = body;

			log("INFO", "Streaming query", {
				projectId,
				query: query?.substring(0, 50),
			});

			const stream = new ReadableStream({
				async start(controller) {
					const encoder = new TextEncoder();
					let isClosed = false;

					const safeEnqueue = (data: string) => {
						if (!isClosed) {
							try {
								controller.enqueue(encoder.encode(data));
							} catch (e) {
								isClosed = true;
							}
						}
					};

					const safeClose = () => {
						if (!isClosed) {
							try {
								isClosed = true;
								controller.close();
							} catch (e) {
								/* already closed */
							}
						}
					};

					try {
						// Get or create session with projectId
						// Get or create session from SQLite
						let session = sessionRepo.getSessionById(sessionId);
						if (!session) {
							session = await sessionRepo.createSession({
								projectId,
								name: `Chat ${new Date().toLocaleDateString()}`,
							});
						}

						// Load messages from SQLite
						const sessionMessages = sessionRepo.getMessagesBySession(session.id, 10);
						const messagesForContext = sessionMessages.map((m) => ({
							role: m.role,
							content: m.content,
						}));

						const expandedQuery = expandQueryWithContext(query, messagesForContext);

						const relevantChunks = await findRelevantChunks(expandedQuery, projectId, 5);
						const context = relevantChunks.map((c) => `[${c.docName}]\n${c.content}`).join("\n\n");
						const docNames = [...new Set(relevantChunks.map((c) => c.docName))];

						const coverage = estimateCoverage(query, relevantChunks, session.id);
						const relevance = assessRelevance(query, "", projectId, relevantChunks, session.id);
						const mode = relevance.isOnTopic ? "project_knowledge" : "general_conversation";
						const inferenceSettings = getInferenceSettings(session.id);

						safeEnqueue(
							`data: ${JSON.stringify({ type: "thinking", content: `Analizando... ${relevantChunks.length} chunks encontrados. Relevancia: ${Math.round(relevance.similarity * 100)}% | Inferencia: ${inferenceSettings.level}` })}\n\n`,
						);

						const result = await queryWithDeepSeek(
							query,
							context,
							messagesForContext,
							docNames,
							mode,
							coverage,
							session.id,
						);

						// Stream response word by word
						const words = result.content.split(" ");
						let currentContent = "";

						for (let i = 0; i < words.length; i++) {
							currentContent += (i > 0 ? " " : "") + words[i];
							if ((i + 1) % 3 === 0 || i === words.length - 1) {
								safeEnqueue(
									`data: ${JSON.stringify({ type: "content", content: currentContent })}\n\n`,
								);
								await new Promise((r) => setTimeout(r, 30));
							}
						}

						// Save messages to SQLite
						await sessionRepo.addMessage({
							sessionId: session.id,
							role: "user",
							content: query,
						});
						await sessionRepo.addMessage({
							sessionId: session.id,
							role: "assistant",
							content: result.content,
							mode,
							coverage,
						});

						// Handle KG updates
						if (relevance.isOnTopic) {
							updateProjectKnowledge(projectId, query, result.content, relevantChunks, relevance);
						} else {
							trackOffTopicInteraction(projectId, query, relevance);
						}

						const suggestion = checkForNewProjectSuggestion(projectId);

						safeEnqueue(
							`data: ${JSON.stringify({
								type: "sources",
								sources: relevantChunks.map((c) => ({
									documentName: c.docName,
									relevance: c.relevance,
									content: c.content.substring(0, 200) + (c.content.length > 200 ? "..." : ""),
								})),
								mode,
								coverage,
								relevance: relevance.similarity,
								newProjectSuggestion: suggestion.suggest ? suggestion.theme : null,
							})}\n\n`,
						);

						safeEnqueue(
							`data: ${JSON.stringify({ type: "complete", confidence: "high", sessionId: session.id })}\n\n`,
						);
						safeClose();
					} catch (error) {
						log("ERROR", "Stream error", {
							error: error instanceof Error ? error.message : "Unknown",
						});
						safeEnqueue(
							`data: ${JSON.stringify({ type: "error", message: "Error en streaming" })}\n\n`,
						);
						safeClose();
					}
				},
			});

			return new Response(stream, {
				headers: {
					"Content-Type": "text/event-stream",
					"Cache-Control": "no-cache",
					...corsHeaders,
				},
			});
		}

		// GET /api/stats
		if (pathname === "/api/stats" && method === "GET") {
			const sessionCount = sessionRepo.getRecentSessions(1000).length;
			return json({
				projects: projects.size,
				documents: documents.size,
				chunks: chunks.size,
				sessions: sessionCount,
			});
		}

		// GET /api/logs
		if (pathname === "/api/logs" && method === "GET") {
			const url = new URL(req.url);
			const limit = Number.parseInt(url.searchParams.get("limit") || "100");
			return json(logs.slice(-limit));
		}

		// GET /api/logs/stream
		if (pathname === "/api/logs/stream" && method === "GET") {
			const stream = new ReadableStream({
				start(controller) {
					logClients.add(controller);
					const encoder = new TextEncoder();
					controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "connected" })}\n\n`));
				},
				cancel(controller) {
					logClients.delete(controller);
				},
			});

			return new Response(stream, {
				headers: {
					"Content-Type": "text/event-stream",
					"Cache-Control": "no-cache",
					...corsHeaders,
				},
			});
		}

		// GET /api/documents/:id/chunks
		const docChunksMatch = pathname.match(/^\/api\/documents\/([^\/]+)\/chunks$/);
		if (docChunksMatch && method === "GET") {
			const docId = docChunksMatch[1];
			const doc = documents.get(docId);
			if (!doc) return json({ error: "Document not found" }, 404);

			const docChunks = Array.from(chunks.values())
				.filter((c: any) => c.docId === docId)
				.map((c: any) => ({
					id: c.id,
					content: c.content.substring(0, 200) + (c.content.length > 200 ? "..." : ""),
					docId: c.docId,
					docName: c.docName,
				}));

			return json(docChunks);
		}

		// GET /api/debug/embeddings/:projectId - Debug endpoint to see all embeddings
		const debugEmbeddingsMatch = pathname.match(/^\/api\/debug\/embeddings\/([^\/]+)$/);
		if (debugEmbeddingsMatch && method === "GET") {
			const projectId = debugEmbeddingsMatch[1];
			const embeddings = getProjectEmbeddings(projectId);

			return json({
				projectId,
				totalChunks: embeddings.length,
				chunks: embeddings.map((e) => ({
					id: e.id,
					docId: e.docId,
					docName: e.docName,
					content: e.content.substring(0, 300) + (e.content.length > 300 ? "..." : ""),
					contentLength: e.content.length,
					embeddingDimensions: e.embedding.length,
					metadata: e.metadata,
				})),
			});
		}

		// POST /api/debug/search - Test embedding search with details
		if (pathname === "/api/debug/search" && method === "POST") {
			const body = (await req.json()) as { query: string; projectId: string; topK?: number };
			const { query, projectId, topK = 5 } = body;

			if (!query || !projectId) {
				return json({ error: "query and projectId required" }, 400);
			}

			const startTime = Date.now();
			const results = await hybridChunkSearch(query, projectId, { topK });
			const duration = Date.now() - startTime;

			// Also get raw embedding similarity without hybrid weighting
			const rawEmbeddingResults = await searchSimilarChunks(query, projectId, topK, 0.25);

			return json({
				query,
				projectId,
				duration,
				hybridResults: results.map((r) => ({
					id: r.id,
					docName: r.docName,
					relevance: r.relevance,
					content: r.content.substring(0, 300) + (r.content.length > 300 ? "..." : ""),
				})),
				rawEmbeddingResults: rawEmbeddingResults.map((r) => ({
					id: r.id,
					docName: r.docName,
					similarity: r.relevance,
					content: r.content.substring(0, 300) + (r.content.length > 300 ? "..." : ""),
				})),
			});
		}

		// GET /api/settings/inference - Get current global inference settings
		if (pathname === "/api/settings/inference" && method === "GET") {
			const settings = getInferenceSettings();
			return json({
				global: getGlobalInferenceLevel(),
				settings: settings,
			});
		}

		// POST /api/settings/inference - Set global inference level
		if (pathname === "/api/settings/inference" && method === "POST") {
			const body = (await req.json()) as { level: string };
			const { level } = body;

			if (!level || !["strict", "balanced", "creative"].includes(level)) {
				return json({ error: "Invalid level. Use: strict, balanced, or creative" }, 400);
			}

			setGlobalInferenceLevel(level as InferenceLevel);
			log("INFO", "Global inference level updated", { level });

			return json({
				message: "Global inference level updated",
				level,
				settings: getInferenceSettings(),
			});
		}

		// POST /api/sessions/:sessionId/inference - Set inference level for a session
		const sessionInferenceMatch = pathname.match(/^\/api\/sessions\/([^\/]+)\/inference$/);
		if (sessionInferenceMatch && method === "POST") {
			let sessionId = sessionInferenceMatch[1];
			const body = (await req.json()) as { level: string };
			const { level } = body;

			if (!level || !["strict", "balanced", "creative"].includes(level)) {
				return json({ error: "Invalid level. Use: strict, balanced, or creative" }, 400);
			}

			// Verify session exists in SQLite or create temporary session
			let session = sessionRepo.getSessionById(sessionId);
			if (!session) {
				// Create a temporary session for settings
				session = await sessionRepo.createSession({
					projectId: "temp", // Will be updated on first query
					name: "Temporary Session",
				});
				// Use the new session ID
				sessionId = session.id;
			}

			setSessionInferenceLevel(sessionId, level as InferenceLevel);
			log("INFO", "Session inference level updated", { sessionId, level });

			return json({
				message: "Session inference level updated",
				sessionId,
				level,
				settings: getInferenceSettings(sessionId),
			});
		}

		// GET /api/sessions/:sessionId/inference - Get inference settings for a session
		if (sessionInferenceMatch && method === "GET") {
			const sessionId = sessionInferenceMatch[1];
			const settings = getInferenceSettings(sessionId);
			return json({
				sessionId,
				level: settings.level,
				settings: settings,
			});
		}

		// GET /api/settings/personality - Get available personalities
		if (pathname === "/api/settings/personality" && method === "GET") {
			const querySessionId = url.searchParams.get("sessionId") || undefined;
			const currentConfig = getPersonalityConfig(querySessionId);

			// Return available presets and current config
			const presets = Object.entries(PERSONALITY_PRESETS).map(([key, config]) => ({
				type: key,
				...getPersonalityInfo(key as PersonalityType),
				traits: {
					formality: config.formality,
					humor: config.humor,
					enthusiasm: config.enthusiasm,
					creativity: config.creativity,
					directness: config.directness,
				},
			}));

			return json({
				global: getGlobalPersonality(),
				current: {
					type: currentConfig.type,
					...getPersonalityInfo(currentConfig.type),
				},
				presets,
			});
		}

		// POST /api/settings/personality - Set global personality
		if (pathname === "/api/settings/personality" && method === "POST") {
			const body = (await req.json()) as { type: string; customConfig?: any };
			const { type, customConfig } = body;

			if (!type || !["alfred", "tars", "guide", "jarvis", "kitt", "custom"].includes(type)) {
				return json({ error: "Invalid personality type" }, 400);
			}

			setGlobalPersonality(type as PersonalityType, customConfig);
			log("INFO", "Global personality updated", { type });

			return json({
				message: "Global personality updated",
				type,
				personality: getPersonalityInfo(type as PersonalityType),
			});
		}

		// POST /api/sessions/:sessionId/personality - Set personality for a session
		const sessionPersonalityMatch = pathname.match(/^\/api\/sessions\/([^\/]+)\/personality$/);
		if (sessionPersonalityMatch && method === "POST") {
			let sessionId = sessionPersonalityMatch[1];
			const body = (await req.json()) as { type: string; customConfig?: any };
			const { type, customConfig } = body;

			if (!type || !["alfred", "tars", "guide", "jarvis", "kitt", "custom"].includes(type)) {
				return json({ error: "Invalid personality type" }, 400);
			}

			// Verify session exists in SQLite or create it
			let session = sessionRepo.getSessionById(sessionId);
			if (!session) {
				session = await sessionRepo.createSession({
					projectId: "temp",
					name: "Temporary Session",
					personality: type,
				});
				sessionId = session.id;
			}

			setSessionPersonality(sessionId, type as PersonalityType, customConfig);
			log("INFO", "Session personality updated", { sessionId, type });

			return json({
				message: "Session personality updated",
				sessionId,
				type,
				personality: getPersonalityInfo(type as PersonalityType),
			});
		}

		// GET /api/sessions/:sessionId/personality - Get personality for a session
		if (sessionPersonalityMatch && method === "GET") {
			const sessionId = sessionPersonalityMatch[1];
			const config = getPersonalityConfig(sessionId);
			const sessionType = getSessionPersonality(sessionId);

			return json({
				sessionId,
				type: config.type,
				...getPersonalityInfo(config.type),
				traits: {
					formality: config.formality,
					humor: config.humor,
					enthusiasm: config.enthusiasm,
					creativity: config.creativity,
					directness: config.directness,
				},
				isSessionOverride: sessionType !== null,
			});
		}

		// GET /api/settings - Get all runtime settings (API keys masked)
		if (pathname === "/api/settings" && method === "GET") {
			return json(getAllSettings());
		}

		// POST /api/settings/api-keys - Update API keys
		if (pathname === "/api/settings/api-keys" && method === "POST") {
			const body = (await req.json()) as {
				deepseekApiKey?: string;
				kimiApiKey?: string;
				mistralApiKey?: string;
				openaiApiKey?: string;
				embeddingApiKey?: string;
			};

			updateApiKeys(body);

			return json({
				message: "API keys updated",
				updatedAt: new Date().toISOString(),
			});
		}

		// POST /api/settings/preferences - Update model preferences
		if (pathname === "/api/settings/preferences" && method === "POST") {
			const body = (await req.json()) as {
				provider?: "deepseek" | "kimi" | "mistral" | "openai" | "lmstudio";
				model?: string;
				embeddingProvider?: "local" | "openai" | "mistral";
				embeddingModel?: string;
			};

			updatePreferences(body);

			return json({
				message: "Preferences updated",
				preferences: getPreferences(),
			});
		}

		return null;
	} catch (error) {
		log("ERROR", "API Error", {
			error: error instanceof Error ? error.message : "Unknown",
			pathname,
			method,
		});
		return json(
			{
				error: "Internal Server Error",
				details: error instanceof Error ? error.message : "Unknown",
			},
			500,
		);
	}
}

// Static files - SPA support
async function serveStatic(pathname: string): Promise<Response> {
	if (pathname.includes("..")) return new Response("Forbidden", { status: 403 });

	// API routes should not be handled here
	if (pathname.startsWith("/api/")) {
		return new Response("API route not found", { status: 404 });
	}

	// For SPA routes (non-file paths), serve index.html
	// Check if pathname looks like a file (has extension)
	const hasExtension = /\.[^/]+$/.test(pathname);

	if (!hasExtension || pathname === "/") {
		// This is a route, not a file - serve index.html for SPA
		try {
			const indexPath = join(import.meta.dir, "../web/dist/index.html");
			const indexFile = file(indexPath);
			return new Response(indexFile, {
				headers: { "Content-Type": "text/html" },
			});
		} catch {
			return new Response("index.html not found", { status: 404 });
		}
	}

	// This is a file request - try to serve it
	const fullPath = join(import.meta.dir, "../web/dist", pathname);

	try {
		// Check if file exists first
		const f = file(fullPath);
		// Try to read a small portion to verify file exists
		const exists = await f.exists();
		if (!exists) {
			throw new Error("File not found");
		}

		const ext = pathname.split(".").pop() || "";
		const contentType =
			{
				html: "text/html",
				js: "application/javascript",
				css: "text/css",
				json: "application/json",
				png: "image/png",
				jpg: "image/jpeg",
				svg: "image/svg+xml",
				ico: "image/x-icon",
			}[ext] || "application/octet-stream";

		return new Response(f, { headers: { "Content-Type": contentType } });
	} catch {
		// File not found - serve index.html for SPA fallback
		try {
			const indexPath = join(import.meta.dir, "../web/dist/index.html");
			const indexFile = file(indexPath);
			return new Response(indexFile, {
				headers: { "Content-Type": "text/html" },
			});
		} catch {
			return new Response("Not Found", { status: 404 });
		}
	}
}

// Start server
// Load persisted data on startup, then start server
(async () => {
	// Reload projects from SQLite
	await reloadProjectsFromSQLite();

	serve({
		port: PORT,
		idleTimeout: 120,
		async fetch(req) {
			const url = new URL(req.url);

			const apiResponse = await handleApi(req);
			if (apiResponse) return apiResponse;

			return serveStatic(url.pathname);
		},
	});

	log("INFO", `RoboRAG server running on port ${PORT}`);
	log("INFO", "Hybrid strategy active", {
		ratio: HYBRID_CONFIG.ratio,
		relevanceThreshold: HYBRID_CONFIG.relevanceThresholds.onTopic,
	});
})();
