import { Hono } from 'hono';
import { getLogger, createModuleLogger, type LogEntry } from '@/utils/logger';

// In-memory log buffer for demo (replace with persistent storage)
const logBuffer: LogEntry[] = [];
const MAX_LOGS = 1000;

// SSE clients
const clients = new Set<ReadableStreamDefaultController>();

// Subscribe to logger
const logger = createModuleLogger('API');

export const logsRouter = new Hono()
  // Get recent logs
  .get('/', async (c) => {
    const limit = parseInt(c.req.query('limit') || '100');
    const level = c.req.query('level');
    const module = c.req.query('module');
    
    let logs = [...logBuffer].reverse().slice(0, limit);
    
    if (level) {
      logs = logs.filter(l => l.level === level);
    }
    
    if (module) {
      logs = logs.filter(l => l.module === module);
    }
    
    return c.json(logs);
  })
  
  // SSE stream for real-time logs
  .get('/stream', async (c) => {
    const stream = new ReadableStream({
      start(controller) {
        clients.add(controller);
        
        // Send initial connection message
        const encoder = new TextEncoder();
        controller.enqueue(encoder.encode(
          `data: ${JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() })}\n\n`
        ));
      },
      cancel(controller) {
        clients.delete(controller);
      },
    });
    
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  })
  
  // Search logs
  .get('/search', async (c) => {
    const q = c.req.query('q') || '';
    const level = c.req.query('level');
    const from = c.req.query('from');
    const to = c.req.query('to');
    
    let results = [...logBuffer];
    
    if (q) {
      const lowerQ = q.toLowerCase();
      results = results.filter(l => 
        l.message.toLowerCase().includes(lowerQ) ||
        l.module.toLowerCase().includes(lowerQ)
      );
    }
    
    if (level) {
      results = results.filter(l => l.level === level);
    }
    
    if (from) {
      results = results.filter(l => new Date(l.timestamp) >= new Date(from));
    }
    
    if (to) {
      results = results.filter(l => new Date(l.timestamp) <= new Date(to));
    }
    
    return c.json(results.reverse());
  })
  
  // Get log stats
  .get('/stats', async (c) => {
    const stats = {
      total: logBuffer.length,
      byLevel: {} as Record<string, number>,
      byModule: {} as Record<string, number>,
    };
    
    logBuffer.forEach(log => {
      stats.byLevel[log.level] = (stats.byLevel[log.level] || 0) + 1;
      stats.byModule[log.module] = (stats.byModule[log.module] || 0) + 1;
    });
    
    return c.json(stats);
  });
