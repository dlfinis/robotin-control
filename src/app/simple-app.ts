#!/usr/bin/env bun
/**
 * RoboRAG - App con DeepSeek LLM
 * 
 * Storage en memoria + DeepSeek API para respuestas reales
 */

import { file, serve } from 'bun';
import { join } from 'path';
import { getConfig } from '@/config';
import { DeepSeekProvider } from '@/core/llm/providers/deepseek.provider';

const config = getConfig();
const PORT = process.env.PORT || 3456;

// Storage en memoria
const projects = new Map();
const documents = new Map();
const logs: any[] = [];
const logClients = new Set<ReadableStreamDefaultController>();

// Initialize DeepSeek
let deepseek: DeepSeekProvider | null = null;
if (config.deepseekApiKey) {
  deepseek = new DeepSeekProvider(config.deepseekApiKey);
  console.log('[LLM] DeepSeek initialized');
} else {
  console.log('[LLM] No DeepSeek API key, using mock responses');
}

// CORS headers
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

function addLog(level: string, module: string, message: string) {
  const log = {
    id: crypto.randomUUID(),
    level,
    module,
    message,
    timestamp: new Date().toISOString(),
  };
  logs.push(log);
  
  const encoder = new TextEncoder();
  const data = `data: ${JSON.stringify(log)}\n\n`;
  logClients.forEach(client => {
    try {
      client.enqueue(encoder.encode(data));
    } catch {
      logClients.delete(client);
    }
  });
}

// Query con DeepSeek
async function queryWithDeepSeek(query: string, context: string): Promise<string> {
  if (!deepseek) {
    return `Respuesta simulada (no DeepSeek API key):\n\nBasado en el contexto proporcionado, no tengo suficiente información para responder "${query}" de manera precisa.`;
  }
  
  const messages = [
    {
      role: 'system' as const,
      content: `Eres un asistente útil que responde preguntas basándose ÚNICAMENTE en el contexto proporcionado. Si la respuesta no está en el contexto, indica que no tienes suficiente información.\n\nContexto:\n${context}`
    },
    { role: 'user' as const, content: query }
  ];
  
  try {
    console.log('[DeepSeek] Sending query...');
    const response = await deepseek.chat(messages, { temperature: 0.7, maxTokens: 1024 });
    console.log('[DeepSeek] Response received', { tokens: response.tokensUsed });
    return response.content;
  } catch (error) {
    console.error('[DeepSeek] Error:', error);
    return `Error al consultar DeepSeek: ${error instanceof Error ? error.message : 'Unknown error'}`;
  }
}

// API Router
async function handleApiRequest(req: Request, pathname: string, method: string): Promise<Response | null> {
  console.log(`[API] ${method} ${pathname}`);
  
  try {
    if (pathname === '/health') {
      return json({ 
        status: 'ok', 
        timestamp: new Date().toISOString(), 
        version: '0.2.0',
        llm: deepseek ? 'deepseek' : 'mock'
      });
    }
    
    // GET /api/projects
    if (pathname === '/api/projects' && method === 'GET') {
      return json(Array.from(projects.values()));
    }
    
    // POST /api/projects
    if (pathname === '/api/projects' && method === 'POST') {
      const body = await req.json() as any;
      const project = {
        id: crypto.randomUUID(),
        name: body.name,
        description: body.description || '',
        status: 'active',
        phase: 'planning',
        objectives: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      projects.set(project.id, project);
      addLog('info', 'ProjectService', `Project created: ${project.name}`);
      return json(project, 201);
    }
    
    // GET /api/projects/:id
    const projectGetMatch = pathname.match(/^\/api\/projects\/([^\/]+)$/);
    if (projectGetMatch && method === 'GET') {
      const project = projects.get(projectGetMatch[1]);
      if (!project) return json({ error: 'Not found' }, 404);
      return json(project);
    }
    
    // DELETE /api/projects/:id
    const projectDeleteMatch = pathname.match(/^\/api\/projects\/([^\/]+)$/);
    if (projectDeleteMatch && method === 'DELETE') {
      projects.delete(projectDeleteMatch[1]);
      for (const [docId, doc] of documents) {
        if ((doc as any).projectId === projectDeleteMatch[1]) {
          documents.delete(docId);
        }
      }
      return json({ success: true });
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
      
      const doc = {
        id: crypto.randomUUID(),
        projectId: projectDocsMatch[1],
        name: file.name,
        fileName: file.name,
        type: file.name.split('.').pop() || 'unknown',
        size: file.size,
        fileSize: file.size,
        status: 'indexed',
        chunkCount: Math.floor(Math.random() * 10) + 3,
        tokenCount: Math.floor(Math.random() * 1000) + 500,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      documents.set(doc.id, doc);
      addLog('info', 'IngestionService', `Document uploaded: ${file.name}`);
      return json(doc, 201);
    }
    
    // GET /api/projects/:id/stats
    const projectStatsMatch = pathname.match(/^\/api\/projects\/([^\/]+)\/stats$/);
    if (projectStatsMatch && method === 'GET') {
      const docs = Array.from(documents.values()).filter((d: any) => d.projectId === projectStatsMatch[1]);
      return json({
        documentCount: docs.length,
        chunkCount: docs.reduce((sum: number, d: any) => sum + (d.chunkCount || 0), 0),
        queryCount: 0,
        storageSize: docs.reduce((sum: number, d: any) => sum + (d.fileSize || 0), 0),
      });
    }
    
    // GET /api/documents/:id
    const docMatch = pathname.match(/^\/api\/documents\/([^\/]+)$/);
    if (docMatch && method === 'GET') {
      const doc = documents.get(docMatch[1]);
      if (!doc) return json({ error: 'Not found' }, 404);
      return json(doc);
    }
    
    // DELETE /api/documents/:id
    if (docMatch && method === 'DELETE') {
      documents.delete(docMatch[1]);
      return json({ success: true });
    }
    
    // POST /api/query
    if (pathname === '/api/query' && method === 'POST') {
      const body = await req.json() as any;
      console.log('[Query]', { projectId: body.projectId, query: body.query?.substring(0, 50) });
      
      const projectDocs = Array.from(documents.values()).filter((d: any) => d.projectId === body.projectId);
      
      // Build context from documents
      const context = projectDocs.map((d: any) => `Documento: ${d.name}\nTipo: ${d.type}\nChunks: ${d.chunkCount}`).join('\n\n');
      
      // Get response from DeepSeek
      const answer = await queryWithDeepSeek(body.query, context || 'No hay documentos en este proyecto.');
      
      const response = {
        content: answer,
        sources: projectDocs.slice(0, 2).map((d: any, i: number) => ({
          chunkId: `chunk-${i}`,
          documentId: d.id,
          documentName: d.name,
          content: `Contenido de ${d.name}`,
          relevance: 0.85 + Math.random() * 0.1,
        })),
        confidence: 'high',
        thinking: body.useThinking ? 'Análisis completado' : undefined,
      };
      
      addLog('info', 'QueryEngine', 'Query processed');
      return json(response);
    }
    
    // POST /api/query/stream
    if (pathname === '/api/query/stream' && method === 'POST') {
      const body = await req.json() as any;
      console.log('[StreamQuery]', { projectId: body.projectId });
      
      const projectDocs = Array.from(documents.values()).filter((d: any) => d.projectId === body.projectId);
      const context = projectDocs.map((d: any) => `Documento: ${d.name}`).join('\n');
      
      const stream = new ReadableStream({
        async start(controller) {
          const encoder = new TextEncoder();
          
          try {
            if (body.useThinking) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'thinking', content: 'Analizando...' })}\n\n`));
            }
            
            // Get full response from DeepSeek
            const answer = await queryWithDeepSeek(body.query, context || 'No hay documentos.');
            
            // Stream word by word
            const words = answer.split(' ');
            let currentContent = '';
            
            for (let i = 0; i < words.length; i++) {
              currentContent += (i > 0 ? ' ' : '') + words[i];
              if ((i + 1) % 3 === 0 || i === words.length - 1) {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'content', content: currentContent })}\n\n`));
                await new Promise(r => setTimeout(r, 30));
              }
            }
            
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'sources', sources: [] })}\n\n`));
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'complete', confidence: 'high' })}\n\n`));
            controller.close();
            
          } catch (error) {
            console.error('[Stream] Error:', error);
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'error', message: 'Streaming failed' })}\n\n`));
            controller.close();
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
      const allDocs = Array.from(documents.values());
      return json({
        projects: projects.size,
        documents: allDocs.length,
        chunks: allDocs.reduce((sum: number, d: any) => sum + (d.chunkCount || 0), 0),
        embeddings: allDocs.reduce((sum: number, d: any) => sum + (d.chunkCount || 0), 0),
        queries: logs.filter(l => l.module === 'QueryEngine').length,
        sessions: 0,
        documentCount: allDocs.length,
        chunkCount: allDocs.reduce((sum: number, d: any) => sum + (d.chunkCount || 0), 0),
        queryCount: logs.filter(l => l.module === 'QueryEngine').length,
        storageSize: allDocs.reduce((sum: number, d: any) => sum + (d.size || 0), 0),
      });
    }
    
    // GET /api/logs
    if (pathname === '/api/logs' && method === 'GET') {
      const url = new URL(req.url);
      const limit = parseInt(url.searchParams.get('limit') || '100');
      return json(logs.slice(-limit).reverse());
    }
    
    // GET /api/logs/stats
    if (pathname === '/api/logs/stats' && method === 'GET') {
      const stats = { total: logs.length, byLevel: {} as Record<string, number>, byModule: {} as Record<string, number> };
      logs.forEach(log => {
        stats.byLevel[log.level] = (stats.byLevel[log.level] || 0) + 1;
        stats.byModule[log.module] = (stats.byModule[log.module] || 0) + 1;
      });
      return json(stats);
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
    
    return null;
  } catch (error) {
    console.error('[API Error]', error);
    return json({ error: 'Internal Server Error' }, 500);
  }
}

// Serve static files
async function serveStatic(pathname: string): Promise<Response> {
  if (pathname.includes('..')) return new Response('Forbidden', { status: 403 });
  
  let filePath = pathname === '/' ? '/index.html' : pathname;
  const fullPath = join(import.meta.dir, '../../web/dist', filePath);
  
  try {
    const f = file(fullPath);
    const ext = filePath.split('.').pop() || '';
    const contentType = {
      'html': 'text/html', 'js': 'application/javascript', 'css': 'text/css',
      'json': 'application/json', 'png': 'image/png', 'jpg': 'image/jpeg',
      'svg': 'image/svg+xml', 'ico': 'image/x-icon',
    }[ext] || 'application/octet-stream';
    
    return new Response(f, { headers: { 'Content-Type': contentType } });
  } catch {
    try {
      const indexFile = file(join(import.meta.dir, '../../web/dist/index.html'));
      return new Response(indexFile, { headers: { 'Content-Type': 'text/html' } });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  }
}

// Main server
const server = serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    const pathname = url.pathname;
    const method = req.method;
    
    if (method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }
    
    if (pathname === '/favicon.ico') {
      return new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="20" fill="#3b82f6"/><text x="50" y="75" font-size="60" text-anchor="middle" fill="white">🤖</text></svg>', { 
        headers: { 'Content-Type': 'image/svg+xml' } 
      });
    }
    
    if (pathname.startsWith('/api/') || pathname === '/health') {
      const apiResponse = await handleApiRequest(req, pathname, method);
      if (apiResponse) return apiResponse;
    }
    
    return serveStatic(pathname);
  },
});

console.log(`🚀 RoboRAG con DeepSeek iniciado en http://localhost:${PORT}`);
console.log(`   LLM: ${deepseek ? 'DeepSeek' : 'Mock (no API key)'}`);

// Create demo project
setTimeout(() => {
  if (projects.size === 0) {
    const project = {
      id: crypto.randomUUID(),
      name: 'Demo Project',
      description: 'Proyecto de demostración con DeepSeek',
      status: 'active',
      phase: 'planning',
      objectives: ['Probar DeepSeek', 'Testear queries'],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    projects.set(project.id, project);
    console.log(`   📁 Proyecto demo: ${project.name}`);
    
    const doc = {
      id: crypto.randomUUID(),
      projectId: project.id,
      name: 'README.md',
      fileName: 'README.md',
      type: 'md',
      size: 2048,
      fileSize: 2048,
      status: 'indexed',
      chunkCount: 5,
      tokenCount: 850,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    documents.set(doc.id, doc);
    console.log(`   📄 Documento demo: ${doc.name}`);
  }
}, 100);
