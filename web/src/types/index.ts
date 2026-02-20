// Common types for the web interface

export interface Project {
  id: string;
  name: string;
  description?: string;
  status: 'active' | 'archived' | 'completed';
  phase?: string;
  objectives?: string[];
  createdAt: string;
  updatedAt: string;
  documentCount?: number;
  lastActivity?: string;
}

export interface Document {
  id: string;
  projectId: string;
  name: string;
  fileName: string;
  type: string;
  size: number;
  status: 'pending' | 'processing' | 'indexed' | 'error';
  chunkCount: number;
  tokenCount: number;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface LogEntry {
  id: string;
  level: 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';
  module: string;
  message: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

export interface QueryRequest {
  projectId: string;
  query: string;
  useThinking?: boolean;
  stream?: boolean;
  sessionId?: string;
}

export interface QueryResponse {
  content: string;
  sources: Source[];
  confidence: 'high' | 'medium' | 'low' | 'insufficient';
  thinking?: string;
  tokensUsed?: number;
}

export interface Source {
  chunkId: string;
  documentId: string;
  documentName: string;
  content: string;
  relevance: number;
}

export interface Session {
  id: string;
  projectId: string;
  name: string;
  messages: Message[];
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  sources?: Source[];
  confidence?: 'high' | 'medium' | 'low' | 'insufficient';
  thinking?: string;
  timestamp: string;
}

export interface ContextWindow {
  messages: Message[];
  tokenCount: number;
  maxTokens: number;
}

export interface ProjectState {
  phase: string;
  objectives: string[];
  decisions: Decision[];
  blockers: Blocker[];
}

export interface Decision {
  id: string;
  description: string;
  status: 'proposed' | 'accepted' | 'rejected' | 'superseded';
  date: string;
  author: string;
  supersededBy?: string;
}

export interface Blocker {
  id: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  dateIdentified: string;
  resolvedAt?: string;
}

export interface Stats {
  projects: number;
  documents: number;
  chunks: number;
  embeddings: number;
  queries: number;
  sessions: number;
  documentCount: number;
  chunkCount: number;
  queryCount: number;
  storageSize: number;
}

export interface Activity {
  id: string;
  type: 'document_added' | 'query_made' | 'project_created' | 'decision_made';
  description: string;
  timestamp: string;
  projectId?: string;
  metadata?: Record<string, unknown>;
}
