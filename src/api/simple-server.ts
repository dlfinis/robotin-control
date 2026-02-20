#!/usr/bin/env bun
/**
 * Simple API Server for RoboRAG
 * Minimal implementation for demo purposes
 */

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { serve } from '@hono/node-server';

const app = new Hono();

// Middleware
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:4173'],
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
}));

// In-memory storage
const projects = new Map();
const documents = new Map();
const logs: any[] = [];

// Health check
app.get('/health', (c) => c.json({ 
  status: 'ok', 
  timestamp: new Date().toISOString(),
  version: '0.1.0'
}));

// Projects API
app.get('/api/projects', async (c) => {
  return c.json(Array.from(projects.values()));
});

app.get('/api/projects/:id', async (c) => {
  const id = c.req.param('id');
  const project = projects.get(id);
  if (!project) return c.json({ error: 'Not found' }, 404);
  return c.json(project);
});

app.post('/api/projects', async (c) => {
  const data = await c.req.json();
  const id = crypto.randomUUID();
  const project = {
    id,
    name: data.name,
    description: data.description,
    status: data.status || 'active',
    phase: data.phase || 'planning',
    objectives: data.objectives || [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  projects.set(id, project);
  return c.json(project, 201);
});

app.patch('/api/projects/:id', async (c) => {
  const id = c.req.param('id');
  const existing = projects.get(id);
  if (!existing) return c.json({ error: 'Not found' }, 404);
  
  const updates = await c.req.json();
  const updated = { ...existing, ...updates, id, updatedAt: new Date().toISOString() };
  projects.set(id, updated);
  return c.json(updated);
});

app.delete('/api/projects/:id', async (c) => {
  const id = c.req.param('id');
  projects.delete(id);
  return c.json({ success: true });
});

app.get('/api/projects/:id/stats', async (c) => {
  const id = c.req.param('id');
  const projectDocs = Array.from(documents.values()).filter((d: any) => d.projectId === id);
  return c.json({
    documentCount: projectDocs.length,
    chunkCount: projectDocs.reduce((sum: number, d: any) => sum + (d.chunkCount || 0), 0),
    queryCount: 0,
    storageSize: projectDocs.reduce((sum: number, d: any) => sum + (d.size || 0), 0),
  });
});

app.get('/api/projects/:id/documents', async (c) => {
  const id = c.req.param('id');
  const projectDocs = Array.from(documents.values()).filter((d: any) => d.projectId === id);
  return c.json(projectDocs);
});

// Documents API
app.get('/api/documents/:id', async (c) => {
  const id = c.req.param('id');
  const doc = documents.get(id);
  if (!doc) return c.json({ error: 'Not found' }, 404);
  return c.json(doc);
});

app.delete('/api/documents/:id', async (c) => {
  const id = c.req.param('id');
  documents.delete(id);
  return c.json({ success: true });
});

app.post('/api/projects/:projectId/documents', async (c) => {
  const projectId = c.req.param('projectId');
  const body = await c.req.parseBody();
  const file = body.file as File;
  
  if (!file) return c.json({ error: 'No file' }, 400);
  
  const id = crypto.randomUUID();
  const doc = {
    id,
    projectId,
    name: file.name,
    fileName: file.name,
    type: file.name.split('.').pop() || 'unknown',
    size: file.size,
    status: 'indexed',
    chunkCount: Math.floor(Math.random() * 10) + 1,
    tokenCount: Math.floor(Math.random() * 1000) + 100,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  documents.set(id, doc);
  
  // Add log
  logs.push({
    id: crypto.randomUUID(),
    level: 'info',
    module: 'IngestionService',
    message: `Document uploaded: ${file.name}`,
    timestamp: new Date().toISOString(),
  });
  
  return c.json(doc, 201);
});

// Stats API
app.get('/api/stats', async (c) => {
  const allDocs = Array.from(documents.values());
  return c.json({
    projects: projects.size,
    documents: allDocs.length,
    chunks: allDocs.reduce((sum: number, d: any) => sum + (d.chunkCount || 0), 0),
    embeddings: allDocs.reduce((sum: number, d: any) => sum + (d.chunkCount || 0), 0),
    queries: 0,
    sessions: 0,
    storageSize: allDocs.reduce((sum: number, d: any) => sum + (d.size || 0), 0),
  });
});

// Query API
app.post('/api/query', async (c) => {
  const data = await c.req.json();
  
  // Mock response
  return c.json({
    content: `This is a mock response for: "${data.query}"\n\nIn a real implementation, this would query the vector database and return relevant information from your documents.`,
    sources: [
      {
        chunkId: '1',
        documentId: 'doc-1',
        documentName: 'example.md',
        content: 'Relevant content from document...',
        relevance: 0.92,
      }
    ],
    confidence: 'high',
    thinking: data.useThinking ? 'Analyzing query...\nSearching relevant documents...\nFormulating response...' : undefined,
  });
});

app.post('/api/query/stream', async (c) => {
  const data = await c.req.json();
  
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      
      if (data.useThinking) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'thinking', content: 'Analyzing...' })}\n\n`));
        await delay(100);
      }
      
      const words = `This is a streaming response for: "${data.query}"`.split(' ');
      let content = '';
      
      for (let i = 0; i < words.length; i++) {
        content += (i > 0 ? ' ' : '') + words[i];
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'content', content })}\n\n`));
        await delay(50);
      }
      
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'sources', sources: [] })}\n\n`));
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'complete', confidence: 'high' })}\n\n`));
      controller.close();
    },
  });
  
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
    },
  });
});

// Logs API
app.get('/api/logs', async (c) => {
  const limit = parseInt(c.req.query('limit') || '100');
  return c.json(logs.slice(-limit).reverse());
});

app.get('/api/logs/stream', async (c) => {
  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'connected' })}\n\n`));
      
      // Send a log every 5 seconds
      const interval = setInterval(() => {
        const log = {
          id: crypto.randomUUID(),
          level: ['info', 'debug', 'warn'][Math.floor(Math.random() * 3)],
          module: ['QueryEngine', 'IngestionService', 'StorageService'][Math.floor(Math.random() * 3)],
          message: 'System heartbeat',
          timestamp: new Date().toISOString(),
        };
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(log)}\n\n`));
      }, 5000);
      
      // Clean up on close
      c.req.raw.signal.addEventListener('abort', () => {
        clearInterval(interval);
      });
    },
  });
  
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
    },
  });
});

app.get('/api/logs/stats', async (c) => {
  const stats = { total: logs.length, byLevel: {} as Record<string, number>, byModule: {} as Record<string, number> };
  logs.forEach(log => {
    stats.byLevel[log.level] = (stats.byLevel[log.level] || 0) + 1;
    stats.byModule[log.module] = (stats.byModule[log.module] || 0) + 1;
  });
  return c.json(stats);
});

function delay(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Start server
const port = parseInt(process.env.PORT || '3456');
console.log(`🚀 RoboRAG API Server starting on http://localhost:${port}`);
console.log(`   Health: http://localhost:${port}/health`);
console.log(`   API: http://localhost:${port}/api`);

serve({ fetch: app.fetch, port });

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n👋 Shutting down...');
  process.exit(0);
});
