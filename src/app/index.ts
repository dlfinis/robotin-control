#!/usr/bin/env bun
/**
 * RoboRAG - Monolito SPA
 * 
 * Frontend Vue + Backend Core en un solo proceso Bun
 */

import { file, serve } from 'bun';
import { join } from 'path';
import { storage } from '@/core/storage';
import { QueryEngine } from '@/core/query';
import { getIngestionService } from '@/core/ingestion.service';
import { getLogger, createModuleLogger } from '@/utils/logger';

const logger = createModuleLogger('App');
const PORT = process.env.PORT || 3000;

// Servir archivos estáticos del frontend buildado
const serveStatic = async (path: string) => {
  const filePath = join(import.meta.dir, '../../web/dist', path);
  try {
    const f = file(filePath);
    return new Response(f);
  } catch {
    return new Response('Not found', { status: 404 });
  }
};

// API directa - sin HTTP, solo funciones
export const api = {
  // Projects
  async getProjects() {
    return storage.listProjects();
  },
  
  async getProject(id: string) {
    return storage.getProject(id);
  },
  
  async createProject(data: { name: string; description?: string }) {
    const project = {
      id: crypto.randomUUID(),
      name: data.name,
      description: data.description,
      createdAt: new Date(),
      updatedAt: new Date(),
      config: {
        chunkSize: 512,
        chunkOverlap: 50,
        embeddingModel: 'Xenova/all-MiniLM-L6-v2',
        lmStudioHost: 'http://localhost:1234',
        lmStudioModel: 'local-model',
      },
    };
    await storage.createProject(project);
    return project;
  },
  
  async updateProject(id: string, updates: any) {
    const existing = storage.getProject(id);
    if (!existing) throw new Error('Project not found');
    const updated = { ...existing, ...updates, updatedAt: new Date() };
    storage.updateProject(updated);
    return updated;
  },
  
  async deleteProject(id: string) {
    await storage.deleteProject(id);
  },
  
  // Documents
  async getDocuments(projectId: string) {
    return storage.listDocuments(projectId);
  },
  
  async uploadDocument(projectId: string, file: File) {
    const buffer = Buffer.from(await file.arrayBuffer());
    
    const document = {
      id: crypto.randomUUID(),
      projectId,
      hash: '', // Computed during ingestion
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
    
    // Procesamiento async
    getIngestionService().ingestDocument(document, buffer).catch(err => {
      logger.error({ err, documentId: document.id }, 'Ingestion failed');
    });
    
    return document;
  },
  
  async deleteDocument(id: string) {
    await storage.deleteDocument(id);
  },
  
  // Query
  async query(projectId: string, query: string, options?: { useThinking?: boolean }) {
    const engine = new QueryEngine();
    return engine.query({ projectId, query, useThinking: options?.useThinking });
  },
  
  // Stats
  async getStats() {
    const projects = storage.listProjects();
    let documents = 0;
    let chunks = 0;
    
    for (const project of projects) {
      const docs = storage.listDocuments(project.id);
      documents += docs.length;
      chunks += docs.reduce((sum, d) => sum + d.chunkCount, 0);
    }
    
    return {
      projects: projects.length,
      documents,
      chunks,
      embeddings: chunks,
      queries: 0,
      sessions: 0,
    };
  },
  
  // Logs
  getLogs(limit = 100) {
    // TODO: Implementar sistema de logs persistente
    return [];
  },
};

// Exponer API global para el frontend
(globalThis as any).roboregApi = api;

// Servidor HTTP simple solo para servir el frontend
const server = serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    const pathname = url.pathname;
    
    // API endpoints (para compatibilidad si se necesita)
    if (pathname.startsWith('/api/')) {
      // Por ahora retornamos error, el frontend debería usar la API directa
      return Response.json({ error: 'Use window.roboregApi directly' }, { status: 400 });
    }
    
    // Servir archivos estáticos
    if (pathname === '/' || pathname === '/index.html') {
      return serveStatic('index.html');
    }
    
    // Intentar servir archivo estático
    const response = await serveStatic(pathname);
    if (response.status !== 404) {
      return response;
    }
    
    // SPA fallback
    return serveStatic('index.html');
  },
});

logger.info(`🚀 RoboRAG iniciado en http://localhost:${PORT}`);
logger.info(`   API disponible globalmente como window.roboregApi`);
