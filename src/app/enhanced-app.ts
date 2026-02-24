#!/usr/bin/env bun
/**
 * RoboRAG - Enhanced with Real Content Processing, Chat Memory & Hybrid Response Strategy
 * 
 * Estrategia: 70% Documentos / 30% Síntesis con filtrado de relevancia (umbral 0.72)
 */

import { file, serve } from 'bun';
import { join } from 'path';
import { getConfig } from '@/config';
import { DeepSeekProvider } from '@/core/llm/providers/deepseek.provider';
import { 
  embedProjectChunks, 
  addChunkEmbedding, 
  searchSimilarChunks,
  hybridChunkSearch,
  hasProjectEmbeddings,
  getProjectEmbeddingStats,
  clearProjectEmbeddings,
  getProjectEmbeddings,
} from '@/core/embeddings/chunk-embedder';
import { getEmbeddingConfig } from '@/core/embeddings/embedding-service';
import { 
  getInferenceSettings, 
  setGlobalInferenceLevel, 
  setSessionInferenceLevel,
  getGlobalInferenceLevel,
  InferenceLevel,
} from '@/core/settings/inference-settings';
import {
  getPersonalityConfig,
  setGlobalPersonality,
  setSessionPersonality,
  getGlobalPersonality,
  getSessionPersonality,
  getPersonalityInfo,
  buildPersonalityPrompt,
  PersonalityType,
  PERSONALITY_PRESETS,
} from '@/core/settings/personality-settings';

const config = getConfig();
const PORT = process.env.PORT || 3456;
const DEBUG = true;

// CONFIGURACIÓN DE ESTRATEGIA HÍBRIDA
const HYBRID_CONFIG = {
  ratio: { documents: 0.70, synthesis: 0.30 },
  relevanceThresholds: {
    onTopic: 0.72,        // Umbral balanceado-conservador
    generalMode: 0.50,    // Mínimo para modo conversación
    suggestProject: 0.50  // Máximo antes de sugerir nuevo proyecto
  },
  weakLinks: {
    decayDays: 7,
    minSimilarity: 0.65
  },
  newProjectSuggestion: {
    minInteractions: 3,
    timeWindowDays: 7,
    minConsistency: 0.80
  }
};

// Storage
const projects = new Map();
const documents = new Map();
const chunks = new Map();
const sessions = new Map<string, {
  id: string;
  projectId: string;
  messages: Array<{role: string; content: string; timestamp?: Date}>;
  name?: string;
  createdAt: Date;
  updatedAt: Date;
  personality?: string;
  inferenceLevel?: string;
}>();
const logs: any[] = [];
const logClients = new Set<ReadableStreamDefaultController>();

// Session persistence
const SESSIONS_FILE = join(process.cwd(), 'data', 'sessions.json');

/**
 * Load sessions from disk
 */
async function loadSessions(): Promise<void> {
  try {
    const file = Bun.file(SESSIONS_FILE);
    if (await file.exists()) {
      const data = await file.json();
      for (const session of data.sessions || []) {
        sessions.set(session.id, {
          ...session,
          createdAt: new Date(session.createdAt),
          updatedAt: new Date(session.updatedAt),
          messages: session.messages.map((m: any) => ({
            ...m,
            timestamp: m.timestamp ? new Date(m.timestamp) : undefined,
          })),
        });
      }
      log('INFO', 'Sessions loaded', { count: sessions.size });
    }
  } catch (err) {
    log('WARN', 'Failed to load sessions', { error: err });
  }
}

/**
 * Save sessions to disk
 */
async function saveSessions(): Promise<void> {
  try {
    const data = {
      sessions: Array.from(sessions.values()).map(s => ({
        ...s,
        createdAt: s.createdAt.toISOString(),
        updatedAt: s.updatedAt.toISOString(),
        messages: s.messages.map(m => ({
          ...m,
          timestamp: m.timestamp?.toISOString(),
        })),
      })),
    };
    await Bun.write(SESSIONS_FILE, JSON.stringify(data, null, 2));
  } catch (err) {
    log('ERROR', 'Failed to save sessions', { error: err });
  }
}

/**
 * Get sessions for a project
 */
function getProjectSessions(projectId: string): Array<{
  id: string;
  projectId: string;
  name: string;
  messageCount: number;
  createdAt: Date;
  updatedAt: Date;
  personality?: string;
  inferenceLevel?: string;
}> {
  return Array.from(sessions.values())
    .filter(s => s.projectId === projectId)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .map(s => ({
      id: s.id,
      projectId: s.projectId,
      name: s.name || `Chat ${s.createdAt.toLocaleDateString()}`,
      messageCount: s.messages.length,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
      personality: s.personality,
      inferenceLevel: s.inferenceLevel,
    }));
}

/**
 * Create a new session for a project
 */
async function createSession(
  projectId: string,
  name?: string,
  personality?: string,
  inferenceLevel?: string
): Promise<string> {
  const id = crypto.randomUUID();
  const now = new Date();
  sessions.set(id, {
    id,
    projectId,
    messages: [],
    name: name || `Chat ${now.toLocaleDateString()}`,
    createdAt: now,
    updatedAt: now,
    personality,
    inferenceLevel,
  });
  await saveSessions();
  log('INFO', 'Session created', { id, projectId, name });
  return id;
}

/**
 * Delete a session
 */
async function deleteSession(sessionId: string): Promise<boolean> {
  if (sessions.has(sessionId)) {
    sessions.delete(sessionId);
    await saveSessions();
    log('INFO', 'Session deleted', { sessionId });
    return true;
  }
  return false;
}

/**
 * Update session messages
 */
async function updateSessionMessages(
  sessionId: string,
  messages: Array<{role: string; content: string; timestamp?: Date}>
): Promise<void> {
  const session = sessions.get(sessionId);
  if (session) {
    session.messages = messages;
    session.updatedAt = new Date();
    await saveSessions();
  }
}

// Knowledge Graph por proyecto (con metadata de relevancia)
const projectKnowledgeGraphs = new Map<string, {
  entities: Map<string, {
    id: string;
    name: string;
    type: 'document' | 'extracted' | 'inferred';
    relevance: number;
    createdAt: Date;
    lastAccessed: Date;
  }>;
  relations: Map<string, {
    source: string;
    target: string;
    type: 'contains' | 'relates' | 'analogy' | 'weak';
    strength: number;
    createdAt: Date;
    lastReinforced: Date;
  }>;
  offTopicInteractions: Array<{
    query: string;
    timestamp: Date;
    similarity: number;
  }>;
}>();

// DeepSeek
let deepseek: DeepSeekProvider | null = null;
if (config.deepseekApiKey) {
  deepseek = new DeepSeekProvider(config.deepseekApiKey);
  log('INFO', 'DeepSeek initialized', { model: 'deepseek-chat' });
}

function log(level: string, message: string, meta?: any) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    module: 'App',
    message,
    ...meta
  };
  logs.push(entry);
  
  const metaStr = meta ? JSON.stringify(meta, null, 2) : '';
  console.log(`[${entry.timestamp}] [${level}] ${message} ${metaStr}`);
  
  const encoder = new TextEncoder();
  const data = `data: ${JSON.stringify(entry)}\n\n`;
  logClients.forEach(client => {
    try { client.enqueue(encoder.encode(data)); } catch { logClients.delete(client); }
  });
}

// CORS
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function json(data: any, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders }
  });
}

// Load example project "El Arte de Vender"
async function loadExampleProject(): Promise<{project: any, documents: any[]}> {
  const projectId = crypto.randomUUID();
  const project = {
    id: projectId,
    name: 'El Arte de Vender',
    description: 'Libro de Carlos Méndez sobre técnicas de venta - Proyecto de ejemplo',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    isExample: true
  };
  
  projects.set(projectId, project);
  
  // Initialize knowledge graph
  projectKnowledgeGraphs.set(projectId, {
    entities: new Map(),
    relations: new Map(),
    offTopicInteractions: []
  });
  
  const exampleFiles = [
    { name: '01-resumen-libro.md', title: 'Resumen del Libro' },
    { name: '02-casos-exito.md', title: 'Casos de Éxito' },
    { name: '03-tecnicas-cierre.md', title: 'Técnicas de Cierre' }
  ];
  
  const createdDocs = [];
  
  for (const fileInfo of exampleFiles) {
    try {
      const filePath = join(import.meta.dir, '../../examples/el-arte-de-vender', fileInfo.name);
      const content = await Bun.file(filePath).text();
      
      const doc = {
        id: crypto.randomUUID(),
        projectId: projectId,
        name: fileInfo.name,
        fileName: fileInfo.name,
        title: fileInfo.title,
        type: 'md',
        size: content.length,
        fileSize: content.length,
        contentPreview: content.substring(0, 200) + '...',
        status: 'indexed',
        chunkCount: 0,
        tokenCount: Math.ceil(content.length / 4),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      
      // Create chunks
      const docChunks = chunkContent(content, doc.id, doc.name);
      doc.chunkCount = docChunks.length;
      
      // Store chunks
      for (const chunk of docChunks) {
        chunks.set(chunk.id, chunk);
      }
      
      documents.set(doc.id, doc);
      createdDocs.push(doc);
      
      // Add to knowledge graph
      const kg = getProjectKG(projectId);
      kg.entities.set(doc.name, {
        id: doc.name,
        name: doc.name,
        type: 'document',
        relevance: 1.0,
        createdAt: new Date(),
        lastAccessed: new Date()
      });
      
      log('INFO', 'Example document loaded', { name: fileInfo.name, chunks: docChunks.length });
    } catch (err) {
      log('ERROR', 'Failed to load example document', { file: fileInfo.name, error: err });
    }
  }
  
  // Generate embeddings for all chunks
  try {
    const projectChunks = Array.from(chunks.values()).filter((c: any) => {
      const doc = documents.get(c.docId);
      return doc && (doc as any).projectId === projectId;
    }) as Array<{id: string, content: string, docId: string, docName: string}>;
    
    await embedProjectChunks(projectId, projectChunks);
    const stats = getProjectEmbeddingStats(projectId);
    log('INFO', 'Embeddings generated', stats);
  } catch (err) {
    log('ERROR', 'Failed to generate embeddings', { error: err });
  }
  
  log('INFO', 'Example project loaded', { 
    projectId, 
    name: project.name, 
    documents: createdDocs.length 
  });
  
  return { project, documents: createdDocs };
}

// Extract content from file based on type
async function extractContent(file: File): Promise<string> {
  const text = await file.text();
  const type = file.name.split('.').pop()?.toLowerCase();
  
  log('DEBUG', 'Extracting content', { file: file.name, type, size: text.length });
  
  switch (type) {
    case 'md':
    case 'txt':
      return text;
    case 'json':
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
function chunkContent(content: string, docId: string, docName: string): Array<{id: string, content: string, docId: string, docName: string}> {
  const chunks: Array<{id: string, content: string, docId: string, docName: string}> = [];
  const paragraphs = content.split(/\n\s*\n/);
  
  let chunkId = 0;
  let currentChunk = '';
  
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    
    if (trimmed.length > 500) {
      if (currentChunk) {
        chunks.push({
          id: `${docId}-chunk-${chunkId++}`,
          content: currentChunk.trim(),
          docId,
          docName
        });
        currentChunk = '';
      }
      
      const sentences = trimmed.match(/[^.!?]+[.!?]+/g) || [trimmed];
      let sentenceChunk = '';
      
      for (const sentence of sentences) {
        if ((sentenceChunk + sentence).length > 800) {
          if (sentenceChunk) {
            chunks.push({
              id: `${docId}-chunk-${chunkId++}`,
              content: sentenceChunk.trim(),
              docId,
              docName
            });
          }
          sentenceChunk = sentence;
        } else {
          sentenceChunk += ' ' + sentence;
        }
      }
      
      if (sentenceChunk.trim()) {
        chunks.push({
          id: `${docId}-chunk-${chunkId++}`,
          content: sentenceChunk.trim(),
          docId,
          docName
        });
      }
    } else {
      if ((currentChunk + '\n\n' + trimmed).length > 1000) {
        chunks.push({
          id: `${docId}-chunk-${chunkId++}`,
          content: currentChunk.trim(),
          docId,
          docName
        });
        currentChunk = trimmed;
      } else {
        currentChunk += (currentChunk ? '\n\n' : '') + trimmed;
      }
    }
  }
  
  if (currentChunk.trim()) {
    chunks.push({
      id: `${docId}-chunk-${chunkId++}`,
      content: currentChunk.trim(),
      docId,
      docName
    });
  }
  
  return chunks;
}

// Find relevant chunks based on query
async function findRelevantChunks(
  query: string, 
  projectId: string, 
  limit = 5
): Promise<Array<{id: string, content: string, docId: string, docName: string, relevance: number}>> {
  
  // Try embedding-based search first
  if (hasProjectEmbeddings(projectId)) {
    try {
      const embeddingResults = await hybridChunkSearch(query, projectId, {
        topK: limit,
        minEmbeddingSimilarity: 0.25,
        keywordWeight: 0.2,
        embeddingWeight: 0.8,
      });
      
      if (embeddingResults.length > 0) {
        log('DEBUG', 'Using embedding search', { 
          chunks: embeddingResults.length,
          topRelevance: embeddingResults[0]?.relevance 
        });
        return embeddingResults;
      }
    } catch (error) {
      log('WARN', 'Embedding search failed, falling back to keyword search', { error });
    }
  }
  
  // Fallback: keyword-based search
  return findRelevantChunksKeyword(query, projectId, limit);
}

function findRelevantChunksKeyword(
  query: string, 
  projectId: string, 
  limit = 5
): Array<{id: string, content: string, docId: string, docName: string, relevance: number}> {
  const queryLower = query.toLowerCase();
  const queryWords = queryLower.split(/\s+/).filter(w => w.length > 2);
  const keyConcepts = queryLower.split(/\s+/).filter(w => w.length > 4);
  
  const projectChunks = Array.from(chunks.values()).filter((c: any) => {
    const doc = documents.get(c.docId);
    return doc && (doc as any).projectId === projectId;
  }) as Array<{id: string, content: string, docId: string, docName: string}>;
  
  const scored = projectChunks.map(chunk => {
    const contentLower = chunk.content.toLowerCase();
    let score = 0;
    
    if (contentLower.includes(queryLower)) {
      score += 20;
    }
    
    for (const concept of keyConcepts) {
      if (contentLower.includes(concept)) {
        score += 3;
        if (chunk.content.startsWith('#') && chunk.content.toLowerCase().includes(concept)) {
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
      relevance: Math.min(normalizedScore / 5, 1)
    };
  });
  
  return scored
    .filter(c => c.relevance > 0.05)
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, limit);
}

// Simple embedding using keyword extraction (placeholder for real embeddings)
function extractKeywords(text: string): Set<string> {
  const stopWords = new Set(['este', 'esta', 'esto', 'para', 'porque', 'como', 'cuando', 'donde', 'sobre', 'entre', 'desde', 'hasta', 'tambien', 'entonces', 'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her', 'was', 'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how', 'its', 'may', 'new', 'now', 'old', 'see', 'two', 'who', 'boy', 'did', 'she', 'use', 'her', 'way', 'many', 'oil', 'sit', 'set', 'run', 'eat', 'far', 'sea', 'eye', 'ago', 'off', 'too', 'any', 'say', 'man', 'try', 'ask', 'end', 'why', 'let', 'put', 'say', 'she', 'try', 'way', 'own', 'say', 'too', 'old', 'tell', 'very', 'when', 'come', 'could', 'would', 'there', 'their', 'what', 'said', 'each', 'which', 'will', 'about', 'if', 'than', 'them']);
  
  return new Set(
    text.toLowerCase()
      .replace(/[^\wáéíóúñü]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 4 && !stopWords.has(w) && !/^\d+$/.test(w))
  );
}

// Calculate similarity between two texts (Jaccard similarity on keywords)
function calculateSimilarity(text1: string, text2: string): number {
  const keywords1 = extractKeywords(text1);
  const keywords2 = extractKeywords(text2);
  
  const intersection = new Set([...keywords1].filter(x => keywords2.has(x)));
  const union = new Set([...keywords1, ...keywords2]);
  
  return union.size === 0 ? 0 : intersection.size / union.size;
}

// Get or create project knowledge graph
function getProjectKG(projectId: string) {
  if (!projectKnowledgeGraphs.has(projectId)) {
    projectKnowledgeGraphs.set(projectId, {
      entities: new Map(),
      relations: new Map(),
      offTopicInteractions: []
    });
  }
  return projectKnowledgeGraphs.get(projectId)!;
}

// Extract project theme from documents
function extractProjectTheme(projectId: string): string {
  const projectDocs = Array.from(documents.values()).filter((d: any) => d.projectId === projectId);
  const allContent = projectDocs.map((d: any) => `${d.name} ${d.contentPreview || ''}`).join(' ');
  return allContent;
}

// Assess relevance of interaction to project theme
function assessRelevance(
  query: string, 
  response: string, 
  projectId: string,
  relevantChunks: Array<{ relevance: number }>,
  sessionId?: string
): {
  similarity: number;
  isOnTopic: boolean;
  confidence: 'high' | 'medium' | 'low';
  suggestedAction: 'enrich_kg' | 'general_mode' | 'suggest_new_project';
} {
  // Get inference settings for this session
  const settings = getInferenceSettings(sessionId);
  
  const projectTheme = extractProjectTheme(projectId);
  const interactionText = `${query} ${response}`;
  
  // Calculate semantic similarity
  const semanticSimilarity = calculateSimilarity(interactionText, projectTheme);
  
  // Calculate chunk-based relevance (if we found relevant chunks, it's likely on-topic)
  const maxChunkRelevance = relevantChunks.length > 0 
    ? Math.max(...relevantChunks.map(c => c.relevance))
    : 0;
  
  // Combined score: weight chunk relevance based on settings
  let similarity: number;
  const chunkWeight = settings.embeddingWeight;
  if (maxChunkRelevance > settings.minChunkRelevance) {
    // If we found relevant chunks, boost the score using settings weight
    similarity = Math.max(semanticSimilarity, maxChunkRelevance * chunkWeight);
  } else {
    similarity = semanticSimilarity;
  }
  
  let confidence: 'high' | 'medium' | 'low';
  let suggestedAction: 'enrich_kg' | 'general_mode' | 'suggest_new_project';
  
  const onTopicThreshold = settings.minSimilarityThreshold;
  
  if (similarity >= 0.85 || maxChunkRelevance > 0.6) {
    confidence = 'high';
    suggestedAction = 'enrich_kg';
  } else if (similarity >= onTopicThreshold || maxChunkRelevance > settings.minChunkRelevance) {
    confidence = 'medium';
    suggestedAction = 'enrich_kg';
  } else if (similarity >= HYBRID_CONFIG.relevanceThresholds.generalMode) {
    confidence = 'low';
    suggestedAction = 'general_mode';
  } else {
    confidence = 'low';
    suggestedAction = 'suggest_new_project';
  }
  
  // Determine if on-topic: either by combined similarity OR by chunk relevance threshold from settings
  const isOnTopic = similarity >= onTopicThreshold || 
                    maxChunkRelevance >= settings.minChunkRelevance;
  
  return {
    similarity,
    isOnTopic,
    confidence,
    suggestedAction
  };
}

// Track off-topic interaction
function trackOffTopicInteraction(projectId: string, query: string, relevance: { similarity: number }) {
  const kg = getProjectKG(projectId);
  kg.offTopicInteractions.push({
    query,
    timestamp: new Date(),
    similarity: relevance.similarity
  });
  
  // Clean old interactions (older than 7 days)
  const cutoff = new Date(Date.now() - HYBRID_CONFIG.newProjectSuggestion.timeWindowDays * 24 * 60 * 60 * 1000);
  kg.offTopicInteractions = kg.offTopicInteractions.filter(i => i.timestamp > cutoff);
}

// Check if should suggest new project
function checkForNewProjectSuggestion(projectId: string): { suggest: boolean; theme?: string; count: number } {
  const kg = getProjectKG(projectId);
  
  if (kg.offTopicInteractions.length < HYBRID_CONFIG.newProjectSuggestion.minInteractions) {
    return { suggest: false, count: kg.offTopicInteractions.length };
  }
  
  // Check consistency of off-topic theme
  const queries = kg.offTopicInteractions.map(i => i.query);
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
    const commonWords = extractKeywords(queries.join(' '));
    const theme = Array.from(commonWords).slice(0, 5).join(' ');
    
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
  relevance: { similarity: number; confidence: string }
) {
  const kg = getProjectKG(projectId);
  
  // Extract entities from query and response
  const queryKeywords = extractKeywords(query);
  const responseKeywords = extractKeywords(response);
  
  // Add document entities
  const docNames = new Set(chunks.map(c => c.docName));
  docNames.forEach(docName => {
    if (!kg.entities.has(docName)) {
      kg.entities.set(docName, {
        id: docName,
        name: docName,
        type: 'document',
        relevance: 1.0,
        createdAt: new Date(),
        lastAccessed: new Date()
      });
    } else {
      const entity = kg.entities.get(docName)!;
      entity.lastAccessed = new Date();
    }
  });
  
  // Add extracted entities (keywords with high relevance)
  const allKeywords = new Set([...queryKeywords, ...responseKeywords]);
  allKeywords.forEach(keyword => {
    if (keyword.length > 5 && !kg.entities.has(keyword)) {
      kg.entities.set(keyword, {
        id: keyword,
        name: keyword,
        type: 'extracted',
        relevance: relevance.similarity,
        createdAt: new Date(),
        lastAccessed: new Date()
      });
    }
  });
  
  // Create relations between entities mentioned together
  const entityList = Array.from(allKeywords).filter(k => kg.entities.has(k));
  for (let i = 0; i < entityList.length; i++) {
    for (let j = i + 1; j < entityList.length; j++) {
      const relationId = `${entityList[i]}->${entityList[j]}`;
      if (!kg.relations.has(relationId)) {
        kg.relations.set(relationId, {
          source: entityList[i],
          target: entityList[j],
          type: relevance.similarity >= 0.85 ? 'relates' : 'weak',
          strength: relevance.similarity,
          createdAt: new Date(),
          lastReinforced: new Date()
        });
      } else {
        const relation = kg.relations.get(relationId)!;
        relation.lastReinforced = new Date();
        relation.strength = Math.min(relation.strength + 0.1, 1.0);
      }
    }
  }
  
  log('DEBUG', 'Knowledge graph updated', {
    projectId,
    entities: kg.entities.size,
    relations: kg.relations.size,
    relevance: relevance.similarity
  });
}

// Expand query with conversation context
function expandQueryWithContext(query: string, history: Array<{role: string, content: string}>): string {
  if (history.length < 2) return query;
  
  const queryLower = query.toLowerCase();
  
  const followUpIndicators = [
    'y ', 'pero ', 'entonces ', 'además ', 'también ', 'como ', 'por qué ', 'porque ',
    'and ', 'but ', 'so ', 'then ', 'also ', 'how ', 'why ', 'what about ', 'tell me more',
    'puedes explicar', 'puedes aclarar', 'puedes dar', 'can you explain', 'can you clarify',
    'elabora', 'expande', 'más detalles', 'more details', 'ejemplo', 'example',
    'otro', 'another', 'siguiente', 'next', 'anterior', 'previous', 'it', 'that', 'this'
  ];
  
  const isFollowUp = followUpIndicators.some(ind => 
    queryLower.startsWith(ind) || queryLower.includes(' ' + ind)
  ) || query.length < 50;
  
  if (!isFollowUp) return query;
  
  const recentMessages = history.slice(-4);
  const keyTerms = new Set<string>();
  
  for (const msg of recentMessages) {
    const words = msg.content.toLowerCase()
      .replace(/[^\wáéíóúñü]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 5 && !['sobre', 'cuando', 'donde', 'porque', 'entonces', 'tambien', 'después'].includes(w));
    
    words.forEach(w => keyTerms.add(w));
  }
  
  const contextTerms = Array.from(keyTerms).slice(0, 8).join(' ');
  const expandedQuery = contextTerms ? `${query} ${contextTerms}` : query;
  
  log('DEBUG', 'Expanded follow-up query', { original: query, expanded: expandedQuery });
  
  return expandedQuery;
}

// Build system prompt based on coverage and mode
function buildHybridSystemPrompt(
  context: string,
  docNames: string[],
  coverage: 'full' | 'high' | 'medium' | 'low' | 'minimal',
  sessionId?: string
): string {
  const docList = docNames.map((name, i) => `[${i + 1}] ${name}`).join('\n');
  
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
    : '2. Usa ÚNICAMENTE información explícita en los documentos\n3. NO infieras ni asumas información no presente\n4. Cita fuentes usando [1], [2], etc.\n5. Sé conciso y preciso';

  const highInferenceRule = inferenceSettings.allowInference
    ? '2. CONSTRUYE respuestas conectando conceptos relacionados del contexto\n3. Puedes INFERIR definiciones a partir de descripciones de elementos relacionados\n4. Cita fuentes usando [1], [2], etc.\n5. Marca inferencias como: "[Inferencia: ...]"'
    : '2. Usa ÚNICAMENTE información explícita en los documentos\n3. NO infieras ni sintetices información no presente\n4. Cita fuentes usando [1], [2], etc.';

  switch (coverage) {
    case 'full':
      return basePrompt + `REGLAS:
1. Responde usando la información del CONTEXTO arriba
${inferenceRule}`;

    case 'high':
      return basePrompt + `REGLAS:
1. Usa PRIMARIAMENTE la información del CONTEXTO (≥ 70% de la respuesta)
${highInferenceRule}`;

    case 'medium':
      return basePrompt + `REGLAS:
1. Usa la información del CONTEXTO como base (≥ 60%)
2. EXPLICA conceptos usando la información disponible como punto de partida
3. CONECTA ideas relacionadas para formar respuestas coherentes
4. Cita fuentes usando [1], [2], etc.
5. Marca síntesis como: "[Síntesis: ...]"`;

    case 'low':
      return basePrompt + `REGLAS:
1. Usa la información del CONTEXTO que tengas disponible
2. INDICA explícitamente: "Los documentos mencionan brevemente que..."
3. Puedes completar con conocimiento general del dominio
4. Marca claramente: "[Ampliación: ...]" cuando añadas información
5. NUNCA contradigas los documentos`;

    case 'minimal':
      return basePrompt + `REGLAS:
1. INDICA: "Los documentos no contienen información sobre este tema"
2. Ofrece responder con conocimiento general si el usuario lo desea
3. NO inventes que los documentos dicen algo que no dicen`;
  }
}

// Estimate coverage of query by chunks
function estimateCoverage(
  query: string, 
  chunks: Array<{ relevance: number; content: string }>,
  sessionId?: string
): 'full' | 'high' | 'medium' | 'low' | 'minimal' {
  if (chunks.length === 0) return 'minimal';
  
  // Get inference settings for this session
  const settings = getInferenceSettings(sessionId);
  
  const totalRelevance = chunks.reduce((sum, c) => sum + c.relevance, 0);
  const avgRelevance = totalRelevance / chunks.length;
  const maxRelevance = Math.max(...chunks.map(c => c.relevance));
  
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
  const embeddingThreshold = settings.level === 'strict' ? 0.85 : 
                             settings.level === 'creative' ? 0.60 : 0.75;
  const highThreshold = settings.level === 'strict' ? 0.70 : 
                        settings.level === 'creative' ? 0.40 : 0.55;
  
  if (maxRelevance > embeddingThreshold || (avgRelevance > 0.6 && coverageRatio > 0.3)) return 'full';
  if (maxRelevance > highThreshold || (avgRelevance > 0.4 && coverageRatio > 0.2)) return 'high';
  if (avgRelevance > 0.25 || coverageRatio > 0.3) return 'medium';
  if (avgRelevance > 0.15 || coverageRatio > 0.15) return 'low';
  return 'minimal';
}

// Query DeepSeek with hybrid strategy
async function queryWithDeepSeek(
  query: string, 
  context: string, 
  history: Array<{role: string, content: string}>,
  docNames: string[],
  mode: 'project_knowledge' | 'general_conversation',
  coverage: 'full' | 'high' | 'medium' | 'low' | 'minimal',
  sessionId?: string
): Promise<{content: string; mode: string; coverage: string}> {
  
  if (!deepseek) {
    return {
      content: `Respuesta simulada:\n\nBasado en:\n${docNames.join(', ')}\n\nPregunta: ${query}`,
      mode: 'simulated',
      coverage: coverage
    };
  }
  
  let systemPrompt: string;
  
  if (mode === 'general_conversation') {
    systemPrompt = `Eres un asistente experto. Los documentos del proyecto no cubren este tema específico.

REGLAS:
1. Responde con tu conocimiento general
2. INDICA claramente: "Este tema está fuera del alcance de los documentos del proyecto"
3. Sé útil pero no inventes información específica
4. Si el usuario quiere información basada en documentos, indica que no hay documentos relevantes cargados`;
  } else {
    systemPrompt = buildHybridSystemPrompt(context, docNames, coverage, sessionId);
  }
  
  const messages = [
    { role: 'system' as const, content: systemPrompt },
    ...history.slice(-4),
    { role: 'user' as const, content: query }
  ];
  
  try {
    const response = await deepseek.chat(messages, { temperature: 0.3, maxTokens: 1500 });
    
    log('INFO', 'DeepSeek response', { 
      tokens: response.tokensUsed,
      mode,
      coverage
    });
    
    return {
      content: response.content,
      mode,
      coverage
    };
  } catch (error) {
    log('ERROR', 'DeepSeek failed', { error: error instanceof Error ? error.message : 'Unknown' });
    throw error;
  }
}

// API Router
async function handleApi(req: Request): Promise<Response | null> {
  const url = new URL(req.url);
  const pathname = url.pathname;
  const method = req.method;
  
  if (method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }
  
  try {
    // GET /api/projects
    if (pathname === '/api/projects' && method === 'GET') {
      return json(Array.from(projects.values()));
    }
    
    // POST /api/projects
    if (pathname === '/api/projects' && method === 'POST') {
      const body = await req.json();
      const project = {
        id: crypto.randomUUID(),
        name: body.name,
        description: body.description || '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      projects.set(project.id, project);
      
      // Initialize knowledge graph for project
      projectKnowledgeGraphs.set(project.id, {
        entities: new Map(),
        relations: new Map(),
        offTopicInteractions: []
      });
      
      log('INFO', 'Project created', { id: project.id, name: project.name });
      return json(project, 201);
    }
    
    // POST /api/projects/load-example
    if (pathname === '/api/projects/load-example' && method === 'POST') {
      try {
        // Check if example project already exists
        const existingExample = Array.from(projects.values()).find((p: any) => p.isExample);
        if (existingExample) {
          return json({ 
            message: 'Example project already exists',
            project: existingExample
          });
        }
        
        const { project, documents: exampleDocs } = await loadExampleProject();
        
        return json({
          message: 'Example project loaded successfully',
          project,
          documents: exampleDocs
        }, 201);
      } catch (error) {
        log('ERROR', 'Failed to load example project', { error: error instanceof Error ? error.message : 'Unknown' });
        return json({ error: 'Failed to load example project' }, 500);
      }
    }
    
    // GET /api/projects/:id
    const projectGetMatch = pathname.match(/^\/api\/projects\/([^\/]+)$/);
    if (projectGetMatch && method === 'GET') {
      const project = projects.get(projectGetMatch[1]);
      if (!project) return json({ error: 'Not found' }, 404);
      return json(project);
    }
    
    // GET /api/projects/:id/documents
    const projectDocsMatch = pathname.match(/^\/api\/projects\/([^\/]+)\/documents$/);
    if (projectDocsMatch && method === 'GET') {
      const docs = Array.from(documents.values()).filter((d: any) => d.projectId === projectDocsMatch[1]);
      return json(docs);
    }
    
    // POST /api/projects/:id/documents
    if (projectDocsMatch && method === 'POST') {
      const formData = await req.formData();
      const file = formData.get('file') as File;
      if (!file) return json({ error: 'No file provided' }, 400);
      
      log('INFO', 'Uploading document', { name: file.name, size: file.size });
      
      const content = await extractContent(file);
      
      const doc = {
        id: crypto.randomUUID(),
        projectId: projectDocsMatch[1],
        name: file.name,
        fileName: file.name,
        type: file.name.split('.').pop() || 'unknown',
        size: file.size,
        fileSize: file.size,
        contentPreview: content.substring(0, 200) + '...',
        status: 'indexed',
        chunkCount: 0,
        tokenCount: Math.ceil(content.length / 4),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      
      const docChunks = chunkContent(content, doc.id, doc.name);
      doc.chunkCount = docChunks.length;
      
      for (const chunk of docChunks) {
        chunks.set(chunk.id, chunk);
      }
      
      documents.set(doc.id, doc);
      
      // Update knowledge graph with document entity
      const kg = getProjectKG(projectDocsMatch[1]);
      kg.entities.set(doc.name, {
        id: doc.name,
        name: doc.name,
        type: 'document',
        relevance: 1.0,
        createdAt: new Date(),
        lastAccessed: new Date()
      });
      
      // Generate embeddings for new chunks
      try {
        const projectId = projectDocsMatch[1];
        const projectChunks = Array.from(chunks.values()).filter((c: any) => {
          const d = documents.get(c.docId);
          return d && (d as any).projectId === projectId;
        }) as Array<{id: string, content: string, docId: string, docName: string}>;
        
        await embedProjectChunks(projectId, projectChunks);
      } catch (err) {
        log('ERROR', 'Failed to generate embeddings for new document', { error: err });
      }
      
      log('INFO', 'Document indexed', { id: doc.id, chunks: docChunks.length });
      
      return json(doc, 201);
    }
    
    // GET /api/projects/:id/sessions - Get all sessions for a project
    const projectSessionsMatch = pathname.match(/^\/api\/projects\/([^\/]+)\/sessions$/);
    if (projectSessionsMatch && method === 'GET') {
      const projectId = projectSessionsMatch[1];
      const projectSessions = getProjectSessions(projectId);
      return json({
        projectId,
        sessions: projectSessions,
      });
    }
    
    // POST /api/projects/:id/sessions - Create a new session for a project
    if (projectSessionsMatch && method === 'POST') {
      const projectId = projectSessionsMatch[1];
      const body = await req.json();
      const { name, personality, inferenceLevel } = body;
      
      const sessionId = await createSession(projectId, name, personality, inferenceLevel);
      const session = sessions.get(sessionId);
      
      return json({
        id: sessionId,
        projectId,
        name: session?.name,
        messageCount: 0,
        createdAt: session?.createdAt,
        updatedAt: session?.updatedAt,
        personality: session?.personality,
        inferenceLevel: session?.inferenceLevel,
      }, 201);
    }
    
    // GET /api/projects/:id/stats
    const projectStatsMatch = pathname.match(/^\/api\/projects\/([^\/]+)\/stats$/);
    if (projectStatsMatch && method === 'GET') {
      const docs = Array.from(documents.values()).filter((d: any) => d.projectId === projectStatsMatch[1]);
      const docChunks = Array.from(chunks.values()).filter((c: any) => {
        const doc = documents.get(c.docId);
        return doc && (doc as any).projectId === projectStatsMatch[1];
      });
      
      const kg = getProjectKG(projectStatsMatch[1]);
      
      return json({
        documentCount: docs.length,
        chunkCount: docChunks.length,
        queryCount: logs.filter(l => l.message === 'Query processed').length,
        storageSize: docs.reduce((sum: number, d: any) => sum + (d.fileSize || 0), 0),
        knowledgeGraph: {
          entities: kg.entities.size,
          relations: kg.relations.size
        }
      });
    }
    
    // GET /api/projects/:id/knowledge-graph
    const projectKGMatch = pathname.match(/^\/api\/projects\/([^\/]+)\/knowledge-graph$/);
    if (projectKGMatch && method === 'GET') {
      const kg = getProjectKG(projectKGMatch[1]);
      return json({
        entities: Array.from(kg.entities.values()),
        relations: Array.from(kg.relations.values())
      });
    }
    
    // POST /api/query
    if (pathname === '/api/query' && method === 'POST') {
      const body = await req.json() as any;
      const { projectId, query, sessionId, useThinking } = body;
      
      log('INFO', 'Query received', { projectId, query: query?.substring(0, 50), sessionId });
      
      // Get or create session with projectId
      let session = sessions.get(sessionId);
      if (!session) {
        const newSessionId = sessionId || crypto.randomUUID();
        session = {
          id: newSessionId,
          projectId,
          messages: [],
          name: `Chat ${new Date().toLocaleDateString()}`,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        sessions.set(newSessionId, session);
        log('DEBUG', 'New session created', { sessionId: newSessionId, projectId });
      }
      
      // Ensure session has projectId (for legacy sessions)
      if (!session.projectId) {
        session.projectId = projectId;
      }
      
      // Expand query with context for better retrieval
      const expandedQuery = expandQueryWithContext(query, session.messages);
      
      // Find relevant chunks
      const relevantChunks = await findRelevantChunks(expandedQuery, projectId, 5);
      const context = relevantChunks.map(c => 
        `[Documento: ${c.docName}]\n${c.content}`
      ).join('\n\n---\n\n');
      const docNames = [...new Set(relevantChunks.map(c => c.docName))];
      
      // Estimate coverage with session settings
      const coverage = estimateCoverage(query, relevantChunks, session.id);
      
      // Assess relevance to project theme with session settings
      const relevance = assessRelevance(query, '', projectId, relevantChunks, session.id);
      
      // Determine mode based on relevance
      const mode: 'project_knowledge' | 'general_conversation' = 
        relevance.isOnTopic ? 'project_knowledge' : 'general_conversation';
      
      log('DEBUG', 'Query analysis', { 
        chunks: relevantChunks.length, 
        coverage,
        relevance: relevance.similarity,
        isOnTopic: relevance.isOnTopic,
        maxChunkRelevance: relevantChunks.length > 0 ? Math.max(...relevantChunks.map(c => c.relevance)) : 0,
        inferenceLevel: getInferenceSettings(session.id).level,
        mode
      });
      
      // Query with hybrid strategy (pass sessionId for inference settings)
      const result = await queryWithDeepSeek(query, context, session.messages, docNames, mode, coverage, session.id);
      
      // Update session history
      session.messages.push({ role: 'user', content: query, timestamp: new Date() });
      session.messages.push({ role: 'assistant', content: result.content, timestamp: new Date() });
      session.updatedAt = new Date();
      
      if (session.messages.length > 10) {
        session.messages = session.messages.slice(-10);
      }
      
      // Persist session
      await saveSessions();
      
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
            interactionCount: suggestion.count
          };
        }
      }
      
      log('INFO', 'Query processed', { 
        sessionId: session.id, 
        historyLength: session.messages.length,
        mode,
        relevance: relevance.similarity
      });
      
      return json({
        content: result.content,
        sources: relevantChunks.map(c => ({
          chunkId: c.id,
          documentId: c.docId,
          documentName: c.docName,
          content: c.content.substring(0, 100) + '...',
          relevance: c.relevance
        })),
        confidence: relevantChunks.length > 0 ? 'high' : 'low',
        sessionId: session.id,
        mode: result.mode,
        coverage: result.coverage,
        relevance: relevance.similarity,
        newProjectSuggestion,
        thinking: useThinking ? `Chunks: ${relevantChunks.length}, Relevancia: ${Math.round(relevance.similarity * 100)}%` : undefined
      });
    }
    
    // POST /api/query/stream
    if (pathname === '/api/query/stream' && method === 'POST') {
      const body = await req.json() as any;
      const { projectId, query, sessionId } = body;
      
      log('INFO', 'Streaming query', { projectId, query: query?.substring(0, 50) });
      
      const stream = new ReadableStream({
        async start(controller) {
          const encoder = new TextEncoder();
          let isClosed = false;
          
          const safeEnqueue = (data: string) => {
            if (!isClosed) {
              try { controller.enqueue(encoder.encode(data)); } 
              catch (e) { isClosed = true; }
            }
          };
          
          const safeClose = () => {
            if (!isClosed) {
              try { isClosed = true; controller.close(); } 
              catch (e) { /* already closed */ }
            }
          };
          
          try {
            // Get or create session with projectId
            let session = sessions.get(sessionId);
            if (!session) {
              const newSessionId = sessionId || crypto.randomUUID();
              session = {
                id: newSessionId,
                projectId,
                messages: [],
                name: `Chat ${new Date().toLocaleDateString()}`,
                createdAt: new Date(),
                updatedAt: new Date(),
              };
              sessions.set(newSessionId, session);
            }
            
            // Ensure session has projectId
            if (!session.projectId) {
              session.projectId = projectId;
            }
            
            const expandedQuery = expandQueryWithContext(query, session.messages);
            const relevantChunks = await findRelevantChunks(expandedQuery, projectId, 5);
            const context = relevantChunks.map(c => `[${c.docName}]\n${c.content}`).join('\n\n');
            const docNames = [...new Set(relevantChunks.map(c => c.docName))];
            
            const coverage = estimateCoverage(query, relevantChunks, session.id);
            const relevance = assessRelevance(query, '', projectId, relevantChunks, session.id);
            const mode = relevance.isOnTopic ? 'project_knowledge' : 'general_conversation';
            const inferenceSettings = getInferenceSettings(session.id);
            
            safeEnqueue(`data: ${JSON.stringify({ type: 'thinking', content: `Analizando... ${relevantChunks.length} chunks encontrados. Relevancia: ${Math.round(relevance.similarity * 100)}% | Inferencia: ${inferenceSettings.level}` })}\n\n`);
            
            const result = await queryWithDeepSeek(query, context, session.messages, docNames, mode, coverage, session.id);
            
            // Stream response word by word
            const words = result.content.split(' ');
            let currentContent = '';
            
            for (let i = 0; i < words.length; i++) {
              currentContent += (i > 0 ? ' ' : '') + words[i];
              if ((i + 1) % 3 === 0 || i === words.length - 1) {
                safeEnqueue(`data: ${JSON.stringify({ type: 'content', content: currentContent })}\n\n`);
                await new Promise(r => setTimeout(r, 30));
              }
            }
            
            session.messages.push({ role: 'user', content: query, timestamp: new Date() });
            session.messages.push({ role: 'assistant', content: result.content, timestamp: new Date() });
            session.updatedAt = new Date();
            if (session.messages.length > 10) session.messages = session.messages.slice(-10);
            
            // Persist session
            await saveSessions();
            
            // Handle KG updates
            if (relevance.isOnTopic) {
              updateProjectKnowledge(projectId, query, result.content, relevantChunks, relevance);
            } else {
              trackOffTopicInteraction(projectId, query, relevance);
            }
            
            const suggestion = checkForNewProjectSuggestion(projectId);
            
            safeEnqueue(`data: ${JSON.stringify({ 
              type: 'sources', 
              sources: relevantChunks.map(c => ({ 
                documentName: c.docName, 
                relevance: c.relevance,
                content: c.content.substring(0, 200) + (c.content.length > 200 ? '...' : '')
              })),
              mode,
              coverage,
              relevance: relevance.similarity,
              newProjectSuggestion: suggestion.suggest ? suggestion.theme : null
            })}\n\n`);
            
            safeEnqueue(`data: ${JSON.stringify({ type: 'complete', confidence: 'high', sessionId: session.id })}\n\n`);
            safeClose();
            
          } catch (error) {
            log('ERROR', 'Stream error', { error: error instanceof Error ? error.message : 'Unknown' });
            safeEnqueue(`data: ${JSON.stringify({ type: 'error', message: 'Error en streaming' })}\n\n`);
            safeClose();
          }
        }
      });
      
      return new Response(stream, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          ...corsHeaders,
        },
      });
    }
    
    // GET /api/stats
    if (pathname === '/api/stats' && method === 'GET') {
      return json({
        projects: projects.size,
        documents: documents.size,
        chunks: chunks.size,
        sessions: sessions.size,
      });
    }
    
    // GET /api/logs
    if (pathname === '/api/logs' && method === 'GET') {
      const url = new URL(req.url);
      const limit = parseInt(url.searchParams.get('limit') || '100');
      return json(logs.slice(-limit));
    }
    
    // GET /api/logs/stream
    if (pathname === '/api/logs/stream' && method === 'GET') {
      const stream = new ReadableStream({
        start(controller) {
          logClients.add(controller);
          const encoder = new TextEncoder();
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'connected' })}\n\n`));
        },
        cancel(controller) {
          logClients.delete(controller);
        },
      });
      
      return new Response(stream, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          ...corsHeaders,
        },
      });
    }
    
    // GET /api/documents/:id/chunks
    const docChunksMatch = pathname.match(/^\/api\/documents\/([^\/]+)\/chunks$/);
    if (docChunksMatch && method === 'GET') {
      const docId = docChunksMatch[1];
      const doc = documents.get(docId);
      if (!doc) return json({ error: 'Document not found' }, 404);
      
      const docChunks = Array.from(chunks.values())
        .filter((c: any) => c.docId === docId)
        .map((c: any) => ({
          id: c.id,
          content: c.content.substring(0, 200) + (c.content.length > 200 ? '...' : ''),
          docId: c.docId,
          docName: c.docName,
        }));
      
      return json(docChunks);
    }
    
    // GET /api/debug/embeddings/:projectId - Debug endpoint to see all embeddings
    const debugEmbeddingsMatch = pathname.match(/^\/api\/debug\/embeddings\/([^\/]+)$/);
    if (debugEmbeddingsMatch && method === 'GET') {
      const projectId = debugEmbeddingsMatch[1];
      const embeddings = getProjectEmbeddings(projectId);
      
      return json({
        projectId,
        totalChunks: embeddings.length,
        chunks: embeddings.map(e => ({
          id: e.id,
          docId: e.docId,
          docName: e.docName,
          content: e.content.substring(0, 300) + (e.content.length > 300 ? '...' : ''),
          contentLength: e.content.length,
          embeddingDimensions: e.embedding.length,
          metadata: e.metadata
        }))
      });
    }
    
    // POST /api/debug/search - Test embedding search with details
    if (pathname === '/api/debug/search' && method === 'POST') {
      const body = await req.json();
      const { query, projectId, topK = 5 } = body;
      
      if (!query || !projectId) {
        return json({ error: 'query and projectId required' }, 400);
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
        hybridResults: results.map(r => ({
          id: r.id,
          docName: r.docName,
          relevance: r.relevance,
          content: r.content.substring(0, 300) + (r.content.length > 300 ? '...' : '')
        })),
        rawEmbeddingResults: rawEmbeddingResults.map(r => ({
          id: r.id,
          docName: r.docName,
          similarity: r.relevance,
          content: r.content.substring(0, 300) + (r.content.length > 300 ? '...' : '')
        }))
      });
    }
    
    // GET /api/settings/inference - Get current global inference settings
    if (pathname === '/api/settings/inference' && method === 'GET') {
      const settings = getInferenceSettings();
      return json({
        global: getGlobalInferenceLevel(),
        settings: settings
      });
    }
    
    // POST /api/settings/inference - Set global inference level
    if (pathname === '/api/settings/inference' && method === 'POST') {
      const body = await req.json();
      const { level } = body;
      
      if (!level || !['strict', 'balanced', 'creative'].includes(level)) {
        return json({ error: 'Invalid level. Use: strict, balanced, or creative' }, 400);
      }
      
      setGlobalInferenceLevel(level as InferenceLevel);
      log('INFO', 'Global inference level updated', { level });
      
      return json({ 
        message: 'Global inference level updated',
        level,
        settings: getInferenceSettings()
      });
    }
    
    // POST /api/sessions/:sessionId/inference - Set inference level for a session
    const sessionInferenceMatch = pathname.match(/^\/api\/sessions\/([^\/]+)\/inference$/);
    if (sessionInferenceMatch && method === 'POST') {
      const sessionId = sessionInferenceMatch[1];
      const body = await req.json();
      const { level } = body;
      
      if (!level || !['strict', 'balanced', 'creative'].includes(level)) {
        return json({ error: 'Invalid level. Use: strict, balanced, or creative' }, 400);
      }
      
      // Verify session exists or create it
      if (!sessions.has(sessionId)) {
        sessions.set(sessionId, { id: sessionId, messages: [] });
      }
      
      setSessionInferenceLevel(sessionId, level as InferenceLevel);
      log('INFO', 'Session inference level updated', { sessionId, level });
      
      return json({ 
        message: 'Session inference level updated',
        sessionId,
        level,
        settings: getInferenceSettings(sessionId)
      });
    }
    
    // GET /api/sessions/:sessionId/inference - Get inference settings for a session
    if (sessionInferenceMatch && method === 'GET') {
      const sessionId = sessionInferenceMatch[1];
      const settings = getInferenceSettings(sessionId);
      return json({
        sessionId,
        level: settings.level,
        settings: settings
      });
    }
    
    // GET /api/settings/personality - Get available personalities
    if (pathname === '/api/settings/personality' && method === 'GET') {
      const querySessionId = url.searchParams.get('sessionId') || undefined;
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
          name: currentConfig.name,
          ...getPersonalityInfo(currentConfig.type),
        },
        presets,
      });
    }
    
    // POST /api/settings/personality - Set global personality
    if (pathname === '/api/settings/personality' && method === 'POST') {
      const body = await req.json();
      const { type, customConfig } = body;
      
      if (!type || !['alfred', 'tars', 'guide', 'jarvis', 'kitt', 'custom'].includes(type)) {
        return json({ error: 'Invalid personality type' }, 400);
      }
      
      setGlobalPersonality(type as PersonalityType, customConfig);
      log('INFO', 'Global personality updated', { type });
      
      return json({
        message: 'Global personality updated',
        type,
        personality: getPersonalityInfo(type as PersonalityType),
      });
    }
    
    // POST /api/sessions/:sessionId/personality - Set personality for a session
    const sessionPersonalityMatch = pathname.match(/^\/api\/sessions\/([^\/]+)\/personality$/);
    if (sessionPersonalityMatch && method === 'POST') {
      const sessionId = sessionPersonalityMatch[1];
      const body = await req.json();
      const { type, customConfig } = body;
      
      if (!type || !['alfred', 'tars', 'guide', 'jarvis', 'kitt', 'custom'].includes(type)) {
        return json({ error: 'Invalid personality type' }, 400);
      }
      
      // Verify session exists or create it
      if (!sessions.has(sessionId)) {
        sessions.set(sessionId, { id: sessionId, messages: [] });
      }
      
      setSessionPersonality(sessionId, type as PersonalityType, customConfig);
      log('INFO', 'Session personality updated', { sessionId, type });
      
      return json({
        message: 'Session personality updated',
        sessionId,
        type,
        personality: getPersonalityInfo(type as PersonalityType),
      });
    }
    
    // GET /api/sessions/:sessionId/personality - Get personality for a session
    if (sessionPersonalityMatch && method === 'GET') {
      const sessionId = sessionPersonalityMatch[1];
      const config = getPersonalityConfig(sessionId);
      const sessionType = getSessionPersonality(sessionId);
      
      return json({
        sessionId,
        type: config.type,
        name: config.name,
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
    
    return null;
  } catch (error) {
    log('ERROR', 'API Error', { error: error instanceof Error ? error.message : 'Unknown', pathname, method });
    return json({ error: 'Internal Server Error', details: error instanceof Error ? error.message : 'Unknown' }, 500);
  }
}

// Static files - SPA support
async function serveStatic(pathname: string): Promise<Response> {
  if (pathname.includes('..')) return new Response('Forbidden', { status: 403 });
  
  // API routes should not be handled here
  if (pathname.startsWith('/api/')) {
    return new Response('API route not found', { status: 404 });
  }
  
  // For SPA routes (non-file paths), serve index.html
  // Check if pathname looks like a file (has extension)
  const hasExtension = /\.[^/]+$/.test(pathname);
  
  if (!hasExtension || pathname === '/') {
    // This is a route, not a file - serve index.html for SPA
    try {
      const indexPath = join(import.meta.dir, '../../web/dist/index.html');
      const indexFile = file(indexPath);
      return new Response(indexFile, { headers: { 'Content-Type': 'text/html' } });
    } catch {
      return new Response('index.html not found', { status: 404 });
    }
  }
  
  // This is a file request - try to serve it
  const fullPath = join(import.meta.dir, '../../web/dist', pathname);
  
  try {
    // Check if file exists first
    const f = file(fullPath);
    // Try to read a small portion to verify file exists
    const exists = await f.exists();
    if (!exists) {
      throw new Error('File not found');
    }
    
    const ext = pathname.split('.').pop() || '';
    const contentType = {
      'html': 'text/html', 'js': 'application/javascript', 'css': 'text/css',
      'json': 'application/json', 'png': 'image/png', 'jpg': 'image/jpeg',
      'svg': 'image/svg+xml', 'ico': 'image/x-icon',
    }[ext] || 'application/octet-stream';
    
    return new Response(f, { headers: { 'Content-Type': contentType } });
  } catch {
    // File not found - serve index.html for SPA fallback
    try {
      const indexPath = join(import.meta.dir, '../../web/dist/index.html');
      const indexFile = file(indexPath);
      return new Response(indexFile, { headers: { 'Content-Type': 'text/html' } });
    } catch {
      return new Response('Not Found', { status: 404 });
    }
  }
}

// Start server
// Load persisted sessions on startup
await loadSessions();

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

log('INFO', `RoboRAG server running on port ${PORT}`);
log('INFO', 'Hybrid strategy active', { 
  ratio: HYBRID_CONFIG.ratio,
  relevanceThreshold: HYBRID_CONFIG.relevanceThresholds.onTopic 
});
