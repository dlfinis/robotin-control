import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { useProjectStore } from './projects';
import { chatApi } from '@/services/api/chat';

export interface Source {
  chunkId: string;
  documentId: string;
  documentName: string;
  content: string;
  relevance: number;
  // Context window fields
  isContextChunk?: boolean;
  primaryChunkId?: string;
  contextDistance?: number;
  // Knowledge system fields
  confidence?: number;
  inferenceType?: string;
  connectionPath?: Array<{ id: string; name?: string; label?: string; type: string }>;
  explanation?: string;
  entityType?: string;
  entityName?: string;
  relationType?: string;
  relatedEntities?: Array<{ name: string; type: string; relation?: string }>;
}

export interface ReasoningPath {
  id: string;
  type: string;
  inferenceType?: string;
  confidence: number;
  nodes: Array<{
    id: string;
    name?: string;
    label?: string;
    type: 'entity' | 'document' | 'topic' | 'concept' | 'chunk';
    confidence?: number;
  }>;
  explanation?: string;
  sourceDocument?: { id: string; name?: string };
  timestamp?: string;
}

export interface ReasoningStep {
  stepNumber: number;
  totalSteps: number;
  action: 'retrieve' | 'analyze' | 'synthesize' | 'verify' | string;
  thought: string;
  query?: string;
  confidence: number;
  partialConclusion?: string;
  sources: Source[];
  isRevision?: boolean;
  revisesStep?: number;
}

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  sources?: Source[];
  // Knowledge system sources
  inferredSources?: Source[];
  knowledgeSources?: Source[];
  reasoningPaths?: ReasoningPath[];
  // SOLID Architecture: Reasoning steps from sequential thinking
  reasoningSteps?: ReasoningStep[];
  reasoningConfidence?: number;
  currentReasoningStep?: number;
  inferenceId?: string;
  confidence?: 'high' | 'medium' | 'low' | 'insufficient';
  thinking?: string;
  usedThinking?: boolean;
  mode?: 'project_knowledge' | 'general_conversation' | 'simulated';
  coverage?: 'full' | 'high' | 'medium' | 'low' | 'minimal';
  relevance?: number;
  newProjectSuggestion?: {
    message: string;
    suggestedTheme: string;
    interactionCount: number;
  } | null;
  timestamp: Date;
  isStreaming?: boolean;
}

export interface Session {
  id: string;
  name: string;
  messages: Message[];
  createdAt: Date;
  updatedAt: Date;
  isDefaultName?: boolean; // Track if name was auto-generated
  personality?: string;
  inferenceLevel?: string;
}

// Generate a short title from the first user message
function generateSessionName(content: string): string {
  // Remove extra whitespace and truncate
  const clean = content.trim().replace(/\s+/g, ' ');
  
  // Extract first sentence or first 40 chars
  const firstSentence = clean.split(/[.!?]/)[0];
  const truncated = firstSentence.length > 40 
    ? firstSentence.slice(0, 40) + '...'
    : firstSentence;
    
  return truncated || 'New Conversation';
}

export const useChatStore = defineStore('chat', () => {
  const projectStore = useProjectStore();
  
  // State
  const sessions = ref<Session[]>([]);
  const currentSessionId = ref<string | null>(null);
  const isLoading = ref(false);
  const error = ref<string | null>(null);
  const isLoadingSessions = ref(false);
  
  // Getters
  const currentSession = computed(() => 
    sessions.value.find(s => s.id === currentSessionId.value)
  );
  
  const messages = computed(() => 
    currentSession.value?.messages || []
  );
  
  const canSendMessage = computed(() => 
    !isLoading.value && !!projectStore.currentProject
  );
  
  // Load sessions for current project
  async function loadProjectSessions(projectId: string) {
    isLoadingSessions.value = true;
    console.log('[ChatStore] Loading sessions for project:', projectId);
    try {
      const projectSessions = await chatApi.getProjectSessions(projectId);
      console.log('[ChatStore] Loaded', projectSessions.length, 'sessions');
      
      // Clear current session to force reload when project changes
      const hadPreviousSession = currentSessionId.value !== null;
      if (hadPreviousSession) {
        currentSessionId.value = null;
      }
      
      // Convert backend sessions to frontend format
      sessions.value = projectSessions.map(s => ({
        id: s.id,
        name: s.name,
        messages: [], // Messages are not loaded initially, only on demand
        createdAt: new Date(s.createdAt),
        updatedAt: new Date(s.updatedAt),
        isDefaultName: false,
        personality: s.personality,
        inferenceLevel: s.inferenceLevel,
      }));
      
      // If there are sessions, select the most recent one and load its messages
      if (sessions.value.length > 0) {
        currentSessionId.value = sessions.value[0].id;
        console.log('[ChatStore] Auto-selecting session:', sessions.value[0].id);
        // Load messages for the selected session
        await loadSessionMessages(sessions.value[0].id);
      }
      
      return sessions.value;
    } catch (err) {
      console.error('[ChatStore] Failed to load sessions:', err);
      error.value = 'Failed to load chat sessions';
      return [];
    } finally {
      isLoadingSessions.value = false;
    }
  }
  
  // Actions
  async function createSession(name?: string, personality?: string, inferenceLevel?: string): Promise<Session> {
    const projectId = projectStore.currentProject?.id;
    if (!projectId) {
      throw new Error('No project selected');
    }
    
    try {
      // Create session on backend
      const backendSession = await chatApi.createSession(projectId, name, personality, inferenceLevel);
      
      const session: Session = {
        id: backendSession.id,
        name: backendSession.name,
        messages: [],
        createdAt: new Date(backendSession.createdAt),
        updatedAt: new Date(backendSession.updatedAt),
        isDefaultName: !name,
        personality: backendSession.personality,
        inferenceLevel: backendSession.inferenceLevel,
      };
      sessions.value.unshift(session);
      currentSessionId.value = session.id;
      return session;
    } catch (err) {
      console.error('Failed to create session:', err);
      // Fallback to local-only session
      const session: Session = {
        id: crypto.randomUUID(),
        name: name || 'New Conversation',
        messages: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        isDefaultName: !name,
      };
      sessions.value.unshift(session);
      currentSessionId.value = session.id;
      return session;
    }
  }
  
  async function setCurrentSession(sessionId: string) {
    currentSessionId.value = sessionId;
    // Load messages for this session
    await loadSessionMessages(sessionId);
  }
  
  // Load messages for a specific session
  async function loadSessionMessages(sessionId: string) {
    const session = sessions.value.find(s => s.id === sessionId);
    if (!session) {
      console.log('[ChatStore] Session not found:', sessionId);
      return;
    }
    
    // Only load if messages are empty (not already loaded)
    if (session.messages.length > 0) {
      console.log('[ChatStore] Messages already loaded for session:', sessionId);
      return;
    }
    
    try {
      console.log('[ChatStore] Loading messages for session:', sessionId);
      const messages = await chatApi.getSessionMessages(sessionId);
      console.log('[ChatStore] Loaded', messages.length, 'messages');
      session.messages = messages.map(m => ({
        id: String(m.id),
        role: m.role as 'user' | 'assistant' | 'system',
        content: m.content,
        sources: m.sources,
        confidence: m.confidence ? 
          (m.confidence >= 0.8 ? 'high' : m.confidence >= 0.5 ? 'medium' : m.confidence >= 0.3 ? 'low' : 'insufficient') 
          : undefined,
        thinking: m.thinking,
        mode: m.mode as 'project_knowledge' | 'general_conversation' | 'simulated',
        coverage: m.coverage ? 
          (m.coverage >= 0.8 ? 'full' : m.coverage >= 0.6 ? 'high' : m.coverage >= 0.4 ? 'medium' : m.coverage >= 0.2 ? 'low' : 'minimal')
          : undefined,
        relevance: m.relevance,
        timestamp: new Date(m.createdAt),
      }));
      console.log('[ChatStore] Messages assigned to session, count:', session.messages.length);
    } catch (err) {
      console.error('[ChatStore] Failed to load session messages:', err);
    }
  }
  
  async function deleteSession(sessionId: string) {
    const index = sessions.value.findIndex(s => s.id === sessionId);
    if (index > -1) {
      sessions.value.splice(index, 1);
      if (currentSessionId.value === sessionId) {
        currentSessionId.value = sessions.value[0]?.id || null;
      }
      // TODO: Delete on backend
    }
  }
  
  // Update session name based on first user message
  function updateSessionName(session: Session, firstMessage: string) {
    if (session.isDefaultName && firstMessage) {
      session.name = generateSessionName(firstMessage);
      session.isDefaultName = false;
    }
  }
  
  async function sendMessage(content: string, options?: {
    useThinking?: boolean;
    stream?: boolean;
  }): Promise<void> {
    if (!projectStore.currentProject) {
      error.value = 'No project selected';
      return;
    }
    
    // Create session if none exists
    if (!currentSession.value) {
      createSession();
    }
    
    const session = currentSession.value!;
    
    // Update session name if this is the first message
    if (session.messages.length === 0) {
      updateSessionName(session, content);
    }
    
    // Add user message
    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content,
      timestamp: new Date(),
    };
    session.messages.push(userMessage);
    session.updatedAt = new Date();
    
    isLoading.value = true;
    error.value = null;
    
    // Create placeholder for assistant message
    const assistantMessage: Message = {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: '',
      isStreaming: true,
      timestamp: new Date(),
    };
    session.messages.push(assistantMessage);
    
    try {
      if (options?.stream !== false) {
        // Use streaming API
        await streamChatResponse(content, assistantMessage, options);
      } else {
        // Use regular API
        await regularChatResponse(content, assistantMessage, options);
      }
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to send message';
      assistantMessage.content = 'Sorry, I encountered an error processing your request.';
      assistantMessage.isStreaming = false;
    } finally {
      isLoading.value = false;
      // Ensure message is marked as not streaming
      assistantMessage.isStreaming = false;
    }
  }
  
  // Regular (non-streaming) response
  async function regularChatResponse(
    content: string,
    message: Message,
    options?: { useThinking?: boolean }
  ): Promise<void> {
    const projectId = projectStore.currentProject!.id;
    const session = currentSession.value!;
    
    const response = await chatApi.query({
      projectId,
      query: content,
      sessionId: session.id,
      useThinking: options?.useThinking ?? false,
    });
    
    message.content = response.content;
    message.sources = response.sources;
    message.confidence = response.confidence;
    message.thinking = response.thinking;
    message.usedThinking = options?.useThinking ?? false;
    message.isStreaming = false;
    
    // Update session ID if returned
    if (response.sessionId && response.sessionId !== session.id) {
      console.log('[Chat] Session ID updated:', response.sessionId);
    }
  }
  
  // Streaming response
  async function streamChatResponse(
    content: string,
    message: Message,
    options?: { useThinking?: boolean }
  ): Promise<void> {
    const projectId = projectStore.currentProject!.id;
    const session = currentSession.value!;
    
    console.log('[Chat] Starting streamChatResponse');
    
    return new Promise((resolve, reject) => {
      let fullContent = '';
      let isResolved = false;
      
      const finalize = () => {
        if (!isResolved) {
          isResolved = true;
          message.isStreaming = false;
        }
      };
      
      const cancel = chatApi.streamQuery(
        {
          projectId,
          query: content,
          sessionId: session.id,
          useThinking: options?.useThinking ?? false,
        },
        {
          onThinking: (thinking: string) => {
            console.log('[Chat] onThinking received');
            message.thinking = thinking;
          },
          onContent: (chunk: string) => {
            fullContent = chunk;
            message.content = fullContent;
          },
          onSources: (sources: Source[]) => {
            console.log('[Chat] onSources received:', sources.length);
            message.sources = sources;
          },
          onComplete: (confidence: string, _sessionId?: string) => {
            console.log('[Chat] onComplete received:', confidence);
            finalize();
            message.confidence = confidence as Message['confidence'];
            message.usedThinking = options?.useThinking ?? false;
            resolve();
          },
          onError: (err: string) => {
            console.error('[Chat] onError received:', err);
            finalize();
            reject(new Error(err));
          },
        }
      );
      
      // Store cancel function for potential cancellation
      message.cancel = cancel;
      
      // Safety timeout - force resolve after 30 seconds (reduced from 2 minutes)
      setTimeout(() => {
        if (!isResolved) {
          console.warn('[Chat] Stream timeout - forcing completion');
          finalize();
          message.content = fullContent || message.content || 'Response timed out';
          resolve();
        }
      }, 30000);
    });
  }
  
  function clearMessages() {
    if (currentSession.value) {
      currentSession.value.messages = [];
    }
  }
  
  return {
    sessions,
    currentSessionId,
    currentSession,
    messages,
    isLoading,
    isLoadingSessions,
    error,
    canSendMessage,
    loadProjectSessions,
    loadSessionMessages,
    createSession,
    setCurrentSession,
    deleteSession,
    sendMessage,
    clearMessages,
  };
});

// Extend Message type for cancel function
declare module './chat' {
  interface Message {
    cancel?: () => void;
  }
}
