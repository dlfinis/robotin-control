#!/usr/bin/env bun
/**
 * RoboRAG - Full Core Implementation
 * 
 * Con DeepSeek API, LanceDB, y embeddings reales
 */

import { file, serve } from 'bun';
import { join } from 'path';
import { getConfig } from '@/config';
import { getStorageService } from '@/core/storage';
import { QueryEngine } from '@/core/query';
import { getIngestionService } from '@/core/ingestion.service';
import { DeepSeekProvider } from '@/core/llm/providers/deepseek.provider';
import { getLogger, createModuleLogger } from '@/utils/logger';

const logger = createModuleLogger('FullApp');
const config = getConfig();
const PORT = process.env.PORT || 3456;

// Initialize storage
const storage = getStorageService();

// Initialize LLM Provider (DeepSeek优先)
let llmProvider: DeepSeekProvider | null = null;
if (config.deepseekApiKey) {
  llmProvider = new DeepSeekProvider(config.deepseekApiKey);
  logger.info('DeepSeek provider initialized');
} else {
  logger.warn('No DeepSeek API key configured, using mock responses');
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

// API Router
async function handleApiRequest(req: Request, pathname: string, method: string): Promise<Response | null> {
  logger.debug('API Request', { method, pathname });
  
  try {
    // Health check
    if (pathname === '/health') {
      const stats = await storage.getStats();
      return json({ 
        status: 'ok', 
        timestamp: new Date().toISOString(), 
        version: '0.2.0',
        llm: llmProvider ? 'deepseek' : 'mock',
        stats
      });
    }
    
    // GET /api/projects
    if (pathname === '/api/projects' && method === 'GET') {
      const projects = storage.listProjects();
      return json(projects);
    }
    
    // POST /api/projects
    if (pathname === '/api/projects' && method === 'POST') {
      const body = await req.json();
      logger.info('Creating project', { name: body.name });
      
      const project = {
        id: crypto.randomUUID(),
        name: body.name,
        description: body.description || '',
        createdAt: new Date(),
        updatedAt: new Date(),
        config: config,
      };
      
      await storage.createProject(project);
      return json(project, 201);
    }
    
    // GET /api/projects/:id
    const projectGetMatch = pathname.match(/^\/api\/projects\/([^\/]+)$/);
    if (projectGetMatch && method === 'GET') {
      const project = storage.getProject(projectGetMatch[1]);
      if (!project) return json({ error: 'Not found' }, 404);
      return json(project);
    }
    
    // DELETE /api/projects/:id
    const projectDeleteMatch = pathname.match(/^\/api\/projects\/([^\/]+)$/);
    if (projectDeleteMatch && method === 'DELETE') {
      await storage.deleteProject(projectDeleteMatch[1]);
      return json({ success: true });
    }
    
    // GET /api/projects/:id/documents
    const projectDocsMatch = pathname.match(/^\/api\/projects\/([^\/]+)\/documents$/);
    if (projectDocsMatch && method === 'GET') {
      const docs = storage.listDocuments(projectDocsMatch[1]);
      return json(docs);
    }
    
    // POST /api/projects/:id/documents
    if (projectDocsMatch && method === 'POST') {
      const formData = await req.formData();
      const file = formData.get('file') as File;
      if (!file) return json({ error: 'No file provided' }, 400);
      
      logger.info('Uploading document', { name: file.name });
      
      const buffer = Buffer.from(await file.arrayBuffer());
      
      const document = {
        id: crypto.randomUUID(),
        projectId: projectDocsMatch[1],
        hash: '',
        fileName: file.name,
        type: file.name.split('.').pop() || 'unknown',
        fileSize: file.size,
        status: 'pending' as const,
        chunkCount: 0,
        tokenCount: 0,
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      
      storage.createDocument(document);
      
      // Process async
      getIngestionService().ingestDocument(document, buffer).catch(err => {
        logger.error({ err }, 'Ingestion failed');
      });
      
      return json(document, 201);
    }
    
    // GET /api/projects/:id/stats
    const projectStatsMatch = pathname.match(/^\/api\/projects\/([^\/]+)\/stats$/);
    if (projectStatsMatch && method === 'GET') {
      const docs = storage.listDocuments(projectStatsMatch[1]);
      return json({
        documentCount: docs.length,
        chunkCount: docs.reduce((sum, d) => sum + d.chunkCount, 0),
        queryCount: 0,
        storageSize: docs.reduce((sum, d) => sum + d.fileSize, 0),
      });
    }
    
    // POST /api/query
    if (pathname === '/api/query' && method === 'POST') {
      const body = await req.json();
      logger.info('Query received', { projectId: body.projectId, query: body.query?.substring(0, 50) });
      
      const queryEngine = new QueryEngine();
      
      try {
        const response = await queryEngine.query({
          projectId: body.projectId,
          query: body.query,
          useThinking: body.useThinking,
        });
        
        logger.info('Query completed', { confidence: response.confidence });
        return json(response);
      } catch (error) {
        logger.error({ error }, 'Query failed');
        return json({ 
          error: 'Query failed',
          message: error instanceof Error ? error.message : 'Unknown error'
        }, 500);
      }
    }
    
    // POST /api/query/stream
    if (pathname === '/api/query/stream' && method === 'POST') {
      const body = await req.json();
      logger.info('Streaming query', { projectId: body.projectId });
      
      const stream = new ReadableStream({
        async start(controller) {
          const encoder = new TextEncoder();
          
          try {
            if (body.useThinking) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'thinking', content: 'Analizando...' })}\n\n`));
            }
            
            const queryEngine = new QueryEngine();
            const response = await queryEngine.query({
              projectId: body.projectId,
              query: body.query,
              useThinking: body.useThinking,
            });
            
            // Stream content
            const words = response.content.split(' ');
            let currentContent = '';
            
            for (let i = 0; i < words.length; i++) {
              currentContent += (i > 0 ? ' ' : '') + words[i];
              if ((i + 1) % 3 === 0 || i === words.length - 1) {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'content', content: currentContent })}\n\n`));
                await new Promise(r => setTimeout(r, 50));
              }
            }
            
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'sources', sources: response.sources })}\n\n`));
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'complete', confidence: response.confidence })}\n\n`));
            controller.close();
            
          } catch (error) {
            logger.error({ error }, 'Streaming query failed');
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'error', message: 'Query failed' })}\n\n`));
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
      const stats = await storage.getStats();
      return json({
        ...stats,
        queries: 0,
        sessions: 0,
      });
    }
    
    return null;
  } catch (error) {
    logger.error({ error, pathname, method }, 'API Error');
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

logger.info('🚀 RoboRAG Full Core iniciado', { port: PORT, llm: llmProvider ? 'deepseek' : 'mock' });

// Graceful shutdown
process.on('SIGINT', async () => {
  logger.info('Shutting down...');
  await storage.close();
  process.exit(0);
});
