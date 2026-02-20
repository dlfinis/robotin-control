import { Hono } from 'hono';
import { storage, getProjects, getProject, saveProject, deleteProject, getProjectStats, getDocumentsByProject } from '../storage';
import { randomUUID } from 'crypto';
import { DEFAULT_PROJECT_CONFIG, type Project } from '@/models/types';

export const projectsRouter = new Hono()
  // Get all projects
  .get('/', async (c) => {
    const projects = await getProjects();
    return c.json(projects);
  })
  
  // Get project by ID
  .get('/:id', async (c) => {
    const id = c.req.param('id');
    const project = await getProject(id);
    
    if (!project) {
      return c.json({ error: 'Project not found' }, 404);
    }
    
    return c.json(project);
  })
  
  // Create project
  .post('/', async (c) => {
    const data = await c.req.json();
    
    const project: Project = {
      id: randomUUID(),
      name: data.name,
      description: data.description,
      createdAt: new Date(),
      updatedAt: new Date(),
      config: DEFAULT_PROJECT_CONFIG,
    };
    
    await saveProject(project);
    return c.json(project, 201);
  })
  
  // Update project
  .patch('/:id', async (c) => {
    const id = c.req.param('id');
    const updates = await c.req.json();
    
    const existing = await storage.getProject(id);
    if (!existing) {
      return c.json({ error: 'Project not found' }, 404);
    }
    
    const updated: Project = {
      ...existing,
      ...updates,
      id,
      updatedAt: new Date(),
    };
    
    await storage.saveProject(updated);
    return c.json(updated);
  })
  
  // Delete project
  .delete('/:id', async (c) => {
    const id = c.req.param('id');
    await deleteProject(id);
    return c.json({ success: true });
  })
  
  // Get project stats
  .get('/:id/stats', async (c) => {
    const id = c.req.param('id');
    const stats = await getProjectStats(id);
    return c.json(stats);
  })
  
  // Get project documents
  .get('/:id/documents', async (c) => {
    const id = c.req.param('id');
    const documents = await getDocumentsByProject(id);
    return c.json(documents);
  });
