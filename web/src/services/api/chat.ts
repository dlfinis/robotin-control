import { api } from './client';
import type { QueryRequest, QueryResponse, Source } from '@/types';

export interface StreamCallbacks {
  onThinking?: (content: string) => void;
  onContent?: (content: string) => void;
  onSources?: (sources: Source[], meta: {
    mode?: string;
    relevance?: number;
    newProjectSuggestion?: string | null;
  }) => void;
  onComplete?: (confidence: string, sessionId?: string) => void;
  onError?: (error: string) => void;
}

export interface Session {
  id: string;
  projectId: string;
  name: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
  personality?: string;
  inferenceLevel?: string;
}

export const chatApi = {
  // Regular query with session
  async query(request: QueryRequest & { sessionId?: string }): Promise<QueryResponse & { sessionId?: string }> {
    const response = await api.post('/api/query', request);
    return response.data;
  },

  // Streaming query with SSE
  streamQuery(request: QueryRequest & { sessionId?: string }, callbacks: StreamCallbacks): () => void {
    const abortController = new AbortController();
    let isCompleted = false;
    
    const cleanup = () => {
      isCompleted = true;
    };
    
    console.log('[ChatAPI] Starting stream request:', { projectId: request.projectId, query: request.query.slice(0, 50) });
    
    fetch(`${api.defaults.baseURL}/api/query/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
      signal: abortController.signal,
    }).then(async (response) => {
      console.log('[ChatAPI] Response received:', response.status, response.ok);
      
      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unknown error');
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }
      
      if (!response.body) {
        throw new Error('No response body');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let eventCount = 0;

      try {
        while (true) {
          const { done, value } = await reader.read();
          
          if (done) {
            console.log('[ChatAPI] Stream done, events received:', eventCount, 'completed:', isCompleted);
            // Stream ended - if not completed yet, mark as complete
            if (!isCompleted) {
              cleanup();
              console.log('[ChatAPI] Calling onComplete (stream ended)');
              callbacks.onComplete?.('high');
            }
            break;
          }

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const data = JSON.parse(line.slice(6));
                eventCount++;
                
                console.log('[ChatAPI] Event:', data.type, eventCount);
                
                switch (data.type) {
                  case 'thinking':
                    callbacks.onThinking?.(data.content);
                    break;
                  case 'content':
                    callbacks.onContent?.(data.content);
                    break;
                  case 'sources':
                    callbacks.onSources?.(data.sources, {
                      mode: data.mode,
                      relevance: data.relevance,
                      newProjectSuggestion: data.newProjectSuggestion
                    });
                    break;
                  case 'complete':
                    if (!isCompleted) {
                      cleanup();
                      console.log('[ChatAPI] Calling onComplete (received complete event)');
                      callbacks.onComplete?.(data.confidence, data.sessionId);
                    }
                    break;
                  case 'error':
                    if (!isCompleted) {
                      cleanup();
                      callbacks.onError?.(data.message);
                    }
                    break;
                }
              } catch (err) {
                console.error('[ChatAPI] Failed to parse SSE data:', err, line);
              }
            }
          }
        }
      } catch (err) {
        console.error('[ChatAPI] Stream error:', err);
        if (!isCompleted) {
          cleanup();
          if (err instanceof Error && err.name !== 'AbortError') {
            callbacks.onError?.(err.message);
          }
        }
      }
    }).catch((err) => {
      console.error('[ChatAPI] Fetch error:', err);
      if (!isCompleted) {
        cleanup();
        callbacks.onError?.(err.message);
      }
    });

    // Return cancel function
    return () => {
      console.log('[ChatAPI] Aborting stream');
      abortController.abort();
    };
  },

  // Session management
  async getProjectSessions(projectId: string): Promise<Session[]> {
    const response = await api.get(`/api/projects/${projectId}/sessions`);
    return response.data.sessions || [];
  },

  async createSession(projectId: string, name?: string, personality?: string, inferenceLevel?: string): Promise<Session> {
    const response = await api.post(`/api/projects/${projectId}/sessions`, {
      name,
      personality,
      inferenceLevel,
    });
    return response.data;
  },

  async deleteSession(sessionId: string): Promise<void> {
    // Note: This would need a backend endpoint
    await api.delete(`/api/sessions/${sessionId}`);
  },

  // Get messages for a session
  async getSessionMessages(sessionId: string): Promise<Array<{
    id: number;
    role: string;
    content: string;
    sources?: Source[];
    confidence?: number;
    thinking?: string;
    mode?: string;
    coverage?: number;
    relevance?: number;
    createdAt: string;
  }>> {
    const response = await api.get(`/api/sessions/${sessionId}/messages`);
    return response.data.messages || [];
  },
};
