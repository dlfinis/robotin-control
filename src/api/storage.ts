// API-friendly storage wrapper
// Re-exports storage methods with the interface expected by API routes

import { getStorageService } from '@/core/storage';
import type { Project, Document } from '@/models/types';

const storageService = getStorageService();

// Projects
export async function getProjects(): Promise<Project[]> {
  return storageService.listProjects();
}

export async function getProject(id: string): Promise<Project | undefined> {
  return storageService.getProject(id);
}

export async function saveProject(project: Project): Promise<void> {
  const existing = storageService.getProject(project.id);
  if (existing) {
    storageService.updateProject(project);
  } else {
    await storageService.createProject(project);
  }
}

export async function deleteProject(id: string): Promise<void> {
  await storageService.deleteProject(id);
}

export async function getProjectStats(id: string): Promise<{
  documentCount: number;
  chunkCount: number;
  queryCount: number;
  storageSize: number;
}> {
  const documents = storageService.listDocuments(id);
  return {
    documentCount: documents.length,
    chunkCount: documents.reduce((sum, d) => sum + d.chunkCount, 0),
    queryCount: 0, // TODO: Track queries
    storageSize: documents.reduce((sum, d) => sum + (d.fileSize || 0), 0),
  };
}

// Documents
export async function getDocumentsByProject(projectId: string): Promise<Document[]> {
  return storageService.listDocuments(projectId);
}

export async function getDocument(id: string): Promise<Document | undefined> {
  return storageService.getDocument(id);
}

export async function saveDocument(document: Document): Promise<void> {
  const existing = storageService.getDocument(document.id);
  if (existing) {
    // Update logic
    storageService.updateDocumentStatus(document.id, document.status, document);
  } else {
    storageService.createDocument(document);
  }
}

export async function deleteDocument(id: string): Promise<void> {
  await storageService.deleteDocument(id);
}

// Export storage service for advanced usage
export { storageService as storage };
