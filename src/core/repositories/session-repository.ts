/**
 * Session Repository
 * 
 * SQLite-based persistence for chat sessions and messages.
 * Supports full-text search via FTS5.
 */

import { Database } from 'bun:sqlite';
import { getDatabase } from '@/core/storage/metadata.store';
import type { Source } from '@/app/enhanced-app';

export interface ChatSession {
  id: string;
  projectId: string;
  name: string;
  personality: string;
  inferenceLevel: string;
  messageCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ChatMessage {
  id: number;
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  sources?: Source[];
  confidence?: string;
  thinking?: string;
  usedThinking?: boolean;
  mode?: string;
  coverage?: string;
  relevance?: number;
  createdAt: Date;
}

export interface CreateSessionInput {
  projectId: string;
  name?: string;
  personality?: string;
  inferenceLevel?: string;
}

export interface CreateMessageInput {
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  sources?: Source[];
  confidence?: string;
  thinking?: string;
  usedThinking?: boolean;
  mode?: string;
  coverage?: string;
  relevance?: number;
}

export class SessionRepository {
  private db: Database;

  constructor() {
    // Get database from MetadataStore singleton
    this.db = getDatabase();
  }

  /**
   * Create a new chat session
   */
  async createSession(input: CreateSessionInput): Promise<ChatSession> {
    const id = crypto.randomUUID();
    const name = input.name || `Chat ${new Date().toLocaleDateString()}`;
    
    this.db.run(
      `INSERT INTO chat_sessions (id, project_id, name, personality, inference_level)
       VALUES (?, ?, ?, ?, ?)`,
      [id, input.projectId, name, input.personality || 'alfred', input.inferenceLevel || 'balanced']
    );

    return this.getSessionById(id)!;
  }

  /**
   * Get session by ID
   */
  getSessionById(id: string): ChatSession | null {
    const row = this.db.query(
      `SELECT id, project_id, name, personality, inference_level, message_count,
              created_at, updated_at
       FROM chat_sessions WHERE id = ?`
    ).get(id) as any;

    if (!row) return null;

    return this.mapSessionRow(row);
  }

  /**
   * Get all sessions for a project
   */
  getSessionsByProject(projectId: string): ChatSession[] {
    const rows = this.db.query(
      `SELECT id, project_id, name, personality, inference_level, message_count,
              created_at, updated_at
       FROM chat_sessions 
       WHERE project_id = ?
       ORDER BY updated_at DESC`
    ).all(projectId) as any[];

    return rows.map(r => this.mapSessionRow(r));
  }

  /**
   * Update session name
   */
  updateSessionName(id: string, name: string): void {
    this.db.run(
      `UPDATE chat_sessions SET name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [name, id]
    );
  }

  /**
   * Delete a session (cascades to messages via FK)
   */
  deleteSession(id: string): boolean {
    const result = this.db.run(`DELETE FROM chat_sessions WHERE id = ?`, [id]);
    return result.changes > 0;
  }

  /**
   * Add a message to a session
   */
  async addMessage(input: CreateMessageInput): Promise<ChatMessage> {
    const result = this.db.run(
      `INSERT INTO chat_messages 
       (session_id, role, content, sources, confidence, thinking, used_thinking, mode, coverage, relevance)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.sessionId,
        input.role,
        input.content,
        input.sources ? JSON.stringify(input.sources) : null,
        input.confidence || null,
        input.thinking || null,
        input.usedThinking ? 1 : 0,
        input.mode || null,
        input.coverage || null,
        input.relevance || null,
      ]
    );

    return this.getMessageById(result.lastInsertRowid as number)!;
  }

  /**
   * Get message by ID
   */
  getMessageById(id: number): ChatMessage | null {
    const row = this.db.query(
      `SELECT id, session_id, role, content, sources, confidence, thinking, 
              used_thinking, mode, coverage, relevance, created_at
       FROM chat_messages WHERE id = ?`
    ).get(id) as any;

    if (!row) return null;

    return this.mapMessageRow(row);
  }

  /**
   * Get messages for a session
   */
  getMessagesBySession(sessionId: string, limit: number = 100): ChatMessage[] {
    const rows = this.db.query(
      `SELECT id, session_id, role, content, sources, confidence, thinking, 
              used_thinking, mode, coverage, relevance, created_at
       FROM chat_messages 
       WHERE session_id = ?
       ORDER BY created_at ASC
       LIMIT ?`
    ).all(sessionId, limit) as any[];

    return rows.map(r => this.mapMessageRow(r));
  }

  /**
   * Search messages across all sessions (full-text search)
   */
  searchMessages(query: string, projectId?: string, limit: number = 20): Array<{
    messageId: number;
    sessionId: string;
    sessionName: string;
    role: string;
    content: string;
    createdAt: Date;
  }> {
    let sql: string;
    let params: any[];

    if (projectId) {
      sql = `
        SELECT m.id, m.session_id, s.name as session_name, m.role, m.content, m.created_at
        FROM chat_messages m
        JOIN chat_sessions s ON m.session_id = s.id
        WHERE m.id IN (
          SELECT rowid FROM chat_messages_fts WHERE content MATCH ?
        )
        AND s.project_id = ?
        ORDER BY m.created_at DESC
        LIMIT ?
      `;
      params = [query, projectId, limit];
    } else {
      sql = `
        SELECT m.id, m.session_id, s.name as session_name, m.role, m.content, m.created_at
        FROM chat_messages m
        JOIN chat_sessions s ON m.session_id = s.id
        WHERE m.id IN (
          SELECT rowid FROM chat_messages_fts WHERE content MATCH ?
        )
        ORDER BY m.created_at DESC
        LIMIT ?
      `;
      params = [query, limit];
    }

    const rows = this.db.query(sql).all(...params) as any[];

    return rows.map(r => ({
      messageId: r.id,
      sessionId: r.session_id,
      sessionName: r.session_name,
      role: r.role,
      content: r.content,
      createdAt: new Date(r.created_at),
    }));
  }

  /**
   * Get recent sessions across all projects
   */
  getRecentSessions(limit: number = 10): ChatSession[] {
    const rows = this.db.query(
      `SELECT id, project_id, name, personality, inference_level, message_count,
              created_at, updated_at
       FROM chat_sessions 
       ORDER BY updated_at DESC
       LIMIT ?`
    ).all(limit) as any[];

    return rows.map(r => this.mapSessionRow(r));
  }

  /**
   * Get session statistics
   */
  getSessionStats(sessionId: string): {
    totalMessages: number;
    userMessages: number;
    assistantMessages: number;
    firstMessageAt: Date | null;
    lastMessageAt: Date | null;
  } {
    const row = this.db.query(
      `SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN role = 'user' THEN 1 ELSE 0 END) as user_count,
        SUM(CASE WHEN role = 'assistant' THEN 1 ELSE 0 END) as assistant_count,
        MIN(created_at) as first_at,
        MAX(created_at) as last_at
       FROM chat_messages 
       WHERE session_id = ?`
    ).get(sessionId) as any;

    return {
      totalMessages: row?.total || 0,
      userMessages: row?.user_count || 0,
      assistantMessages: row?.assistant_count || 0,
      firstMessageAt: row?.first_at ? new Date(row.first_at) : null,
      lastMessageAt: row?.last_at ? new Date(row.last_at) : null,
    };
  }

  // Private helpers
  private mapSessionRow(row: any): ChatSession {
    return {
      id: row.id,
      projectId: row.project_id,
      name: row.name,
      personality: row.personality,
      inferenceLevel: row.inference_level,
      messageCount: row.message_count,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  }

  private mapMessageRow(row: any): ChatMessage {
    return {
      id: row.id,
      sessionId: row.session_id,
      role: row.role,
      content: row.content,
      sources: row.sources ? JSON.parse(row.sources) : undefined,
      confidence: row.confidence || undefined,
      thinking: row.thinking || undefined,
      usedThinking: row.used_thinking === 1,
      mode: row.mode || undefined,
      coverage: row.coverage || undefined,
      relevance: row.relevance || undefined,
      createdAt: new Date(row.created_at),
    };
  }
}

// Singleton instance
let repository: SessionRepository | null = null;

export function getSessionRepository(): SessionRepository {
  if (!repository) {
    repository = new SessionRepository();
  }
  return repository;
}
