/**
 * LLM Mock Utilities
 * 
 * Provides deterministic mocks for LLM calls in tests.
 * Ensures tests are fast, reliable, and don't depend on external services.
 */

import type { LLMProvider, LLMResponse } from "@/core/llm/llm.service";

export interface MockLLMConfig {
  /** Default response for any prompt */
  defaultResponse?: string;
  /** Responses for specific prompt patterns */
  responses?: Map<string | RegExp, string>;
  /** Simulate latency in ms */
  latency?: number;
  /** Error rate (0-1) for testing error handling */
  errorRate?: number;
  /** Callback to inspect prompts */
  onPromptReceived?: (prompt: string) => void;
}

/**
 * Create a mock LLM provider for testing
 */
export function createMockLLM(config: MockLLMConfig = {}): LLMProvider {
  const {
    defaultResponse = "This is a mock response for testing.",
    responses = new Map(),
    latency = 0,
    errorRate = 0,
    onPromptReceived,
  } = config;

  return {
    name: "mock-llm",
    
    async generateResponse(prompt: string, _options?: unknown): Promise<LLMResponse> {
      // Notify listener
      onPromptReceived?.(prompt);
      
      // Simulate latency
      if (latency > 0) {
        await new Promise(resolve => setTimeout(resolve, latency));
      }
      
      // Simulate errors
      if (errorRate > 0 && Math.random() < errorRate) {
        throw new Error("Mock LLM error");
      }
      
      // Find matching response
      for (const [pattern, response] of responses) {
        if (typeof pattern === "string") {
          if (prompt.includes(pattern)) {
            return createResponse(response);
          }
        } else if (pattern instanceof RegExp) {
          if (pattern.test(prompt)) {
            return createResponse(response);
          }
        }
      }
      
      return createResponse(defaultResponse);
    },
    
    async *streamResponse(prompt: string, _options?: unknown): AsyncGenerator<string> {
      onPromptReceived?.(prompt);
      
      const response = await this.generateResponse(prompt, _options);
      const chunks = response.content.split(" ");
      
      for (const chunk of chunks) {
        yield chunk + " ";
        if (latency > 0) {
          await new Promise(resolve => setTimeout(resolve, latency / chunks.length));
        }
      }
    },
  };
}

function createResponse(content: string): LLMResponse {
  return {
    content,
    usage: {
      promptTokens: content.length / 4,
      completionTokens: content.length / 4,
      totalTokens: content.length / 2,
    },
    finishReason: "stop",
  };
}

/**
 * Pre-configured mocks for common scenarios
 */
export const MOCK_LLM_SCENARIOS = {
  /** For testing knowledge extraction */
  knowledgeExtraction: createMockLLM({
    responses: new Map([
      ["intent", JSON.stringify({
        intent: "definition",
        entities: ["AI", "Machine Learning"],
        confidence: 0.9,
      })],
      ["extract", JSON.stringify({
        entities: [
          { name: "AI", type: "concept", confidence: 0.95 },
          { name: "Machine Learning", type: "concept", confidence: 0.9 },
        ],
        relationships: [
          { source: "Machine Learning", target: "AI", type: "is_a", confidence: 0.95 },
        ],
      })],
    ]),
    defaultResponse: JSON.stringify({ result: "success" }),
  }),
  
  /** For testing query responses */
  queryResponse: createMockLLM({
    responses: new Map([
      [/what is/i, "AI is a field of computer science focused on creating intelligent machines."],
      [/how does/i, "It works by using algorithms to learn patterns from data."],
      [/explain/i, "Let me explain this concept in simple terms."],
    ]),
    defaultResponse: "Based on the provided context, I can answer your question.",
  }),
  
  /** For testing error handling */
  errorProne: createMockLLM({
    errorRate: 0.5,
    defaultResponse: "This should not appear often",
  }),
  
  /** For testing streaming */
  streaming: createMockLLM({
    latency: 100,
    defaultResponse: "This is a streaming response that will be chunked",
  }),
};

/**
 * Assert that a prompt contains expected content
 */
export function assertPromptContains(prompt: string, expected: string | RegExp): void {
  if (typeof expected === "string") {
    if (!prompt.includes(expected)) {
      throw new Error(`Expected prompt to contain "${expected}" but got:\n${prompt}`);
    }
  } else if (!expected.test(prompt)) {
    throw new Error(`Expected prompt to match ${expected} but got:\n${prompt}`);
  }
}

/**
 * Assert that a prompt has valid JSON structure
 */
export function assertValidJSONPrompt(prompt: string): unknown {
  try {
    return JSON.parse(prompt);
  } catch (e) {
    throw new Error(`Expected valid JSON in prompt but got:\n${prompt}`);
  }
}
