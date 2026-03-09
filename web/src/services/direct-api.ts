/**
 * Direct API Bridge
 * 
 * Conecta el frontend Vue con el backend Bun via HTTP REST API
 */

import type { Project } from '@/types';

// Get API base URL from localStorage settings or use default
function getApiBase(): string {
  try {
    const settings = localStorage.getItem('roborag_settings');
    if (settings) {
      const parsed = JSON.parse(settings);
      if (parsed.apiUrl) {
        // Remove trailing /api if present to avoid double /api/api
        return parsed.apiUrl.replace(/\/api$/, '');
      }
    }
  } catch (e) {
    console.error('Failed to read settings from localStorage:', e);
  }
  return import.meta.env.VITE_API_URL?.replace(/\/api$/, '') || 'http://localhost:3456';
}

// Helper para fetch
async function fetchApi(method: string, path: string, body?: any): Promise<any> {
  const url = `${getApiBase()}${path}`;
  const options: RequestInit = {
    method,
    headers: {
      'Content-Type': 'application/json',
    },
  };
  
  if (body) {
    options.body = JSON.stringify(body);
  }
  
  const response = await fetch(url, options);
  
  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || error.message || `HTTP ${response.status}`);
  }
  
  return response.json();
}

// API específica por dominio
export const projectApi = {
  getAll: () => fetchApi('GET', '/api/projects'),
  getById: (id: string) => fetchApi('GET', `/api/projects/${id}`),
  create: (data: { name: string; description?: string }) => fetchApi('POST', '/api/projects', data),
  update: (id: string, updates: Partial<Project>) => fetchApi('PATCH', `/api/projects/${id}`, updates),
  delete: (id: string) => fetchApi('DELETE', `/api/projects/${id}`),
  getStats: (id: string) => fetchApi('GET', `/api/projects/${id}/stats`),
  getDocuments: (id: string) => fetchApi('GET', `/api/projects/${id}/documents`),
};

export const documentApi = {
  getAll: (projectId: string) => fetchApi('GET', `/api/projects/${projectId}/documents`),
  getById: (id: string) => fetchApi('GET', `/api/documents/${id}`),
  upload: async (projectId: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    
    const response = await fetch(`${getApiBase()}/api/projects/${projectId}/documents`, {
      method: 'POST',
      body: formData,
    });
    
    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Upload failed' }));
      throw new Error(error.error || 'Upload failed');
    }
    
    return response.json();
  },
  delete: (id: string) => fetchApi('DELETE', `/api/documents/${id}`),
  reindex: async (id: string) => {
    console.log('Reindex document:', id);
    // TODO: Implementar reindex
  },
  getChunks: (id: string) => fetchApi('GET', `/api/documents/${id}/chunks`),
};

export const queryApi = {
  query: (projectId: string, query: string, useThinking?: boolean) => 
    fetchApi('POST', '/api/query', { projectId, query, useThinking }),
  
  streamQuery: async (
    request: { projectId: string; query: string; useThinking?: boolean },
    callbacks: {
      onThinking?: (content: string) => void;
      onContent?: (content: string) => void;
      onSources?: (sources: any[]) => void;
      onComplete?: (confidence: string) => void;
      onError?: (error: string) => void;
    }
  ) => {
    const abortController = new AbortController();
    
    try {
      console.log('[streamQuery] Starting stream', { projectId: request.projectId, query: request.query });
      
      const response = await fetch(`${getApiBase()}/api/query/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: request.projectId,
          query: request.query,
          useThinking: request.useThinking,
        }),
        signal: abortController.signal,
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      
      if (!response.body) {
        throw new Error('No response body');
      }
      
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              console.log('[streamQuery] Received:', data.type);
              
              switch (data.type) {
                case 'thinking':
                  callbacks.onThinking?.(data.content);
                  break;
                case 'content':
                  callbacks.onContent?.(data.content);
                  break;
                case 'sources':
                  callbacks.onSources?.(data.sources);
                  break;
                case 'complete':
                  callbacks.onComplete?.(data.confidence);
                  break;
                case 'error':
                  callbacks.onError?.(data.message);
                  break;
              }
            } catch (err) {
              console.error('[streamQuery] Parse error:', err);
            }
          }
        }
      }
      
      return () => abortController.abort();
    } catch (error) {
      console.error('[streamQuery] Error:', error);
      callbacks.onError?.(error instanceof Error ? error.message : 'Unknown error');
      return () => {};
    }
  },
};

export const statsApi = {
  getSystemStats: () => fetchApi('GET', '/api/stats'),
};

export const logsApi = {
  getRecent: (limit = 100) => fetchApi('GET', `/api/logs?limit=${limit}`),
  
  subscribe: (callback: (log: any) => void) => {
    const eventSource = new EventSource(`${getApiBase()}/api/logs/stream`);
    
    eventSource.onmessage = (event) => {
      try {
        const log = JSON.parse(event.data);
        if (log.type !== 'connected') {
          callback(log);
        }
      } catch (err) {
        console.error('Failed to parse log:', err);
      }
    };
    
    eventSource.onerror = (err) => {
      console.error('SSE error:', err);
      eventSource.close();
    };
    
    return () => eventSource.close();
  },
  
  getStats: () => fetchApi('GET', '/api/logs/stats'),
};

// Re-export for compatibility
// Knowledge System API
export const knowledgeApi = {
  // Query with knowledge inference
  query: (data: { 
    query: string; 
    context?: { projectId?: string; documentIds?: string[]; sessionId?: string };
    options?: { maxDepth?: number; minConfidence?: number; includePaths?: boolean; maxResults?: number };
  }) => fetchApi('POST', '/api/knowledge/query', data),
  
  // Get knowledge graph for project
  getGraph: (projectId: string) => fetchApi('GET', `/api/knowledge/projects/${projectId}/graph`),
  
  // Save knowledge graph
  saveGraph: (projectId: string, graph: any) => fetchApi('POST', `/api/knowledge/projects/${projectId}/graph`, graph),
  
  // Delete knowledge graph
  deleteGraph: (projectId: string) => fetchApi('DELETE', `/api/knowledge/projects/${projectId}/graph`),
  
  // Submit feedback
  submitFeedback: (feedback: {
    inferenceId: string;
    userId: string;
    type: 'positive' | 'negative' | 'neutral';
    rating?: number;
    comment?: string;
  }) => fetchApi('POST', '/api/knowledge/feedback', feedback),
  
  // Get cache statistics
  getCacheStats: () => fetchApi('GET', '/api/knowledge/cache/stats'),
  
  // Clear cache
  clearCache: (projectId?: string) => fetchApi('POST', '/api/knowledge/cache/clear', { projectId }),
  
  // Get feedback statistics
  getFeedbackStats: (projectId: string) => fetchApi('GET', `/api/knowledge/feedback/stats?projectId=${projectId}`),
};

export const api = {
  get: (url: string) => fetchApi('GET', url),
  post: (url: string, data?: any) => fetchApi('POST', url, data),
  patch: (url: string, data?: any) => fetchApi('PATCH', url, data),
  delete: (url: string) => fetchApi('DELETE', url),
};
