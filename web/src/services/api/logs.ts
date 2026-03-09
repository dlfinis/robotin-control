import { api } from './client';
import type { LogEntry } from '@/types';

export const logsApi = {
  // Get recent logs
  async getRecent(limit = 100): Promise<LogEntry[]> {
    const response = await api.get(`/logs?limit=${limit}`);
    return response.data;
  },

  // Subscribe to real-time logs via SSE
  subscribe(callback: (log: LogEntry) => void): () => void {
    const eventSource = new EventSource(`${api.defaults.baseURL}/logs/stream`);
    
    eventSource.onmessage = (event) => {
      try {
        const log = JSON.parse(event.data);
        callback(log);
      } catch (err) {
        console.error('Failed to parse log:', err);
      }
    };
    
    eventSource.onerror = (err) => {
      console.error('SSE error:', err);
      eventSource.close();
    };
    
    // Return unsubscribe function
    return () => {
      eventSource.close();
    };
  },

  // Get log statistics
  async getStats(): Promise<{
    total: number;
    byLevel: Record<string, number>;
    byModule: Record<string, number>;
  }> {
    const response = await api.get('/logs/stats');
    return response.data;
  },

  // Search logs
  async search(query: string, options?: {
    level?: string;
    module?: string;
    from?: string;
    to?: string;
  }): Promise<LogEntry[]> {
    const params = new URLSearchParams();
    params.append('q', query);
    
    if (options?.level) params.append('level', options.level);
    if (options?.module) params.append('module', options.module);
    if (options?.from) params.append('from', options.from);
    if (options?.to) params.append('to', options.to);
    
    const response = await api.get(`/logs/search?${params.toString()}`);
    return response.data;
  },
};
