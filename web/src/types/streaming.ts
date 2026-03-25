/**
 * Streaming Types for Frontend
 */

export interface StreamMessage {
  id?: string;
  event?: string;
  data: string;
}

export interface StreamChunk {
  type: "content" | "tool_call" | "tool_result" | "step" | "error" | "done";
  content?: string;
  delta?: string;
  toolCall?: {
    id: string;
    name: string;
    arguments: Record<string, unknown>;
  };
  toolResult?: {
    toolCallId: string;
    success: boolean;
    data?: unknown;
    error?: string;
  };
  step?: {
    type: string;
    number: number;
    description: string;
  };
  error?: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface StreamingOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  streamSteps?: boolean;
}

export interface StreamingState {
  isStreaming: boolean;
  isThinking: boolean;
  currentContent: string;
  error?: string;
  progress: number;
  currentStep?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: Date;
  isStreaming?: boolean;
  sources?: StreamSource[];
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface StreamSource {
  documentId: string;
  documentName: string;
  chunkId?: string;
  content: string;
  relevance: number;
}
