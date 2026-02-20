import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { QueryEngine } from '@/core/query';
import { getLogger } from '@/utils/logger';

const querySchema = z.object({
  projectId: z.string(),
  query: z.string().min(1),
  useThinking: z.boolean().optional(),
  sessionId: z.string().optional(),
});

export const queryRouter = new Hono()
  // Regular query
  .post('/', zValidator('json', querySchema), async (c) => {
    const data = c.req.valid('json');
    
    try {
      const queryEngine = new QueryEngine();
      const response = await queryEngine.query({
        projectId: data.projectId,
        query: data.query,
        useThinking: data.useThinking,
      });
      
      return c.json({
        content: response.content,
        sources: response.sources,
        confidence: response.confidence,
        thinking: response.thinking,
        tokensUsed: response.tokensUsed,
      });
    } catch (error) {
      getLogger().error({ error }, 'Query failed');
      return c.json({ 
        error: 'Query failed',
        message: error instanceof Error ? error.message : 'Unknown error',
      }, 500);
    }
  })
  
  // Streaming query
  .post('/stream', zValidator('json', querySchema), async (c) => {
    const data = c.req.valid('json');
    
    const stream = new ReadableStream({
      async start(controller) {
        try {
          const encoder = new TextEncoder();
          
          // Send thinking if enabled
          if (data.useThinking) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'thinking', content: 'Analyzing query...' })}\n\n`));
          }
          
          // Get streaming response
          const response = await queryEngine.query({
            projectId: data.projectId,
            query: data.query,
            useThinking: data.useThinking,
          });
          
          // Stream content in chunks
          const words = response.content.split(' ');
          let currentContent = '';
          
          for (let i = 0; i < words.length; i++) {
            currentContent += (i > 0 ? ' ' : '') + words[i];
            
            // Send every 5 words or last word
            if ((i + 1) % 5 === 0 || i === words.length - 1) {
              controller.enqueue(encoder.encode(
                `data: ${JSON.stringify({ type: 'content', content: currentContent })}\n\n`
              ));
              await new Promise(resolve => setTimeout(resolve, 50));
            }
          }
          
          // Send sources
          controller.enqueue(encoder.encode(
            `data: ${JSON.stringify({ type: 'sources', sources: response.sources })}\n\n`
          ));
          
          // Send completion
          controller.enqueue(encoder.encode(
            `data: ${JSON.stringify({ type: 'complete', confidence: response.confidence })}\n\n`
          ));
          
          controller.close();
        } catch (error) {
          getLogger().error({ error }, 'Streaming query failed');
          const encoder = new TextEncoder();
          controller.enqueue(encoder.encode(
            `data: ${JSON.stringify({ type: 'error', message: 'Query failed' })}\n\n`
          ));
          controller.close();
        }
      },
    });
    
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  });
