import { Hono } from 'hono';
import { storage, getDocument, saveDocument, deleteDocument } from '../storage';
import { getIngestionService } from '@/core/ingestion.service';
import { randomUUID } from 'crypto';
import type { Document, DocumentStatus } from '@/models/types';

export const documentsRouter = new Hono()
  // Get document by ID
  .get('/:id', async (c) => {
    const id = c.req.param('id');
    const document = await getDocument(id);
    
    if (!document) {
      return c.json({ error: 'Document not found' }, 404);
    }
    
    return c.json(document);
  })
  
  // Delete document
  .delete('/:id', async (c) => {
    const id = c.req.param('id');
    await deleteDocument(id);
    return c.json({ success: true });
  })
  
  // Reindex document
  .post('/:id/reindex', async (c) => {
    const id = c.req.param('id');
    const document = await getDocument(id);
    
    if (!document) {
      return c.json({ error: 'Document not found' }, 404);
    }
    
    // Trigger reindexing
    await getIngestionService().reindexDocument(id);
    
    return c.json({ success: true, message: 'Reindexing started' });
  })
  
  // Upload document to project
  .post('/project/:projectId', async (c) => {
    const projectId = c.req.param('projectId');
    const body = await c.req.parseBody();
    const file = body.file as File;
    
    if (!file) {
      return c.json({ error: 'No file provided' }, 400);
    }
    
    const buffer = Buffer.from(await file.arrayBuffer());
    
    const document: Document = {
      id: randomUUID(),
      projectId,
      hash: '', // Will be computed during ingestion
      fileName: file.name,
      type: file.name.split('.').pop() || 'unknown' as any,
      fileSize: file.size,
      status: 'pending' as DocumentStatus,
      chunkCount: 0,
      tokenCount: 0,
      metadata: {} as any,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    
    await saveDocument(document);
    
    // Start async ingestion
    getIngestionService().ingestDocument(document, buffer).catch(console.error);
    
    return c.json(document, 201);
  });
