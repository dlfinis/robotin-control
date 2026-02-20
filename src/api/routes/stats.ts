import { Hono } from 'hono';
import { storage, getProjects, getDocumentsByProject } from '../storage';

export const statsRouter = new Hono()
  // Get system-wide stats
  .get('/', async (c) => {
    const projects = await getProjects();
    const allDocs = await Promise.all(
      projects.map(p => getDocumentsByProject(p.id))
    );
    const documents = allDocs.flat();
    
    const stats = {
      projects: projects.length,
      documents: documents.length,
      chunks: documents.reduce((sum, d) => sum + (d.chunkCount || 0), 0),
      embeddings: documents.reduce((sum, d) => sum + (d.chunkCount || 0), 0), // Same as chunks for now
      queries: 0, // TODO: Track queries
      sessions: 0, // TODO: Track sessions
      storageSize: documents.reduce((sum, d) => sum + (d.fileSize || 0), 0),
    };
    
    return c.json(stats);
  });
