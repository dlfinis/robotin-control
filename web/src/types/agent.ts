/**
 * Agent Mode Types for Frontend
 */

export type AgentTaskType =
  | "analyze"
  | "synthesize"
  | "compare"
  | "research"
  | "summarize"
  | "extract"
  | "answer";

export type AgentStepType =
  | "plan"
  | "retrieve"
  | "analyze"
  | "synthesize"
  | "verify"
  | "expand"
  | "revise"
  | "complete";

export interface AgentTask {
  id: string;
  type: AgentTaskType;
  query: string;
  projectId?: string;
  context?: AgentContext;
  maxSteps?: number;
  stream?: boolean;
}

export interface AgentContext {
  history?: AgentMessage[];
  documentIds?: string[];
  sections?: string[];
  metadata?: Record<string, unknown>;
}

export interface AgentMessage {
  role: "user" | "assistant" | "system";
  content: string;
  timestamp?: Date;
  sources?: AgentSource[];
  isStreaming?: boolean;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface AgentStep {
  id: string;
  stepNumber: number;
  type: AgentStepType;
  input: unknown;
  output: unknown;
  reasoning?: string;
  durationMs: number;
  timestamp: Date;
}

export interface AgentResult {
  answer: string;
  steps: AgentStep[];
  sources: AgentSource[];
  confidence: number;
  durationMs: number;
  completedAt: Date;
}

export interface AgentSource {
  documentId: string;
  documentName: string;
  chunkId?: string;
  content: string;
  relevance: number;
}

export interface AgentStreamChunk {
  type: "step" | "content" | "tool_call" | "tool_result" | "complete" | "error";
  step?: AgentStep;
  content?: string;
  toolCall?: AgentToolCall;
  toolResult?: AgentToolResult;
  error?: string;
  result?: AgentResult;
}

export interface AgentToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface AgentToolResult {
  toolCallId: string;
  success: boolean;
  data?: unknown;
  error?: string;
}

export interface AgentTool {
  name: string;
  description: string;
  icon?: string;
  category: "retrieval" | "analysis" | "calculation" | "utility";
}

export const AGENT_TOOLS: AgentTool[] = [
  {
    name: "retrieve",
    description: "Search and retrieve relevant documents",
    icon: "Search",
    category: "retrieval",
  },
  {
    name: "analyze",
    description: "Deep analysis of documents",
    icon: "Brain",
    category: "analysis",
  },
  {
    name: "calculate",
    description: "Mathematical operations and statistics",
    icon: "Calculator",
    category: "calculation",
  },
  {
    name: "document",
    description: "Get document metadata and details",
    icon: "FileText",
    category: "utility",
  },
];

export interface AgentStatus {
  isProcessing: boolean;
  currentStep?: AgentStepType;
  stepNumber: number;
  totalSteps: number;
  progress: number;
  message: string;
}
