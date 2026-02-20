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
  onComplete?: (confidence: string) => void;
  onError?: (error: string) => void;
}

export const chatApi = {
  // Regular query with session
  async query(request: QueryRequest & { sessionId?: string }): Promise<QueryResponse & { sessionId?: string }> {
    const response = await api.post('/api/query', request);
    return response.data;
  },

  // Streaming query with SSE
  streamQuery(request: QueryRequest, callbacks: StreamCallbacks): () => void {
    // For POST with SSE, we need to use fetch instead
    const abortController = new AbortController();
    
    fetch(`${api.defaults.baseURL}/api/query/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
      signal: abortController.signal,
    }).then(async (response) => {
      if (!response.body) {
        callbacks.onError?.('No response body');
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      try {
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
                    callbacks.onComplete?.(data.confidence);
                    break;
                  case 'error':
                    callbacks.onError?.(data.message);
                    break;
                }
              } catch (err) {
                console.error('Failed to parse SSE data:', err);
              }
            }
          }
        }
      } catch (err) {
        if (err instanceof Error && err.name !== 'AbortError') {
          callbacks.onError?.(err.message);
        }
      }
    }).catch((err) => {
      callbacks.onError?.(err.message);
    });

    // Return cancel function
    return () => {
      abortController.abort();
    };
  },
};
