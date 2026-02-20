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
}

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  sources?: Source[];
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
}

export const useChatStore = defineStore('chat', () => {
  const projectStore = useProjectStore();
  
  // State
  const sessions = ref<Session[]>([]);
  const currentSessionId = ref<string | null>(null);
  const isLoading = ref(false);
  const error = ref<string | null>(null);
  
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
  
  // Actions
  function createSession(name = 'New Conversation'): Session {
    const session: Session = {
      id: crypto.randomUUID(),
      name,
      messages: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    sessions.value.unshift(session);
    currentSessionId.value = session.id;
    return session;
  }
  
  function setCurrentSession(sessionId: string) {
    currentSessionId.value = sessionId;
  }
  
  function deleteSession(sessionId: string) {
    const index = sessions.value.findIndex(s => s.id === sessionId);
    if (index > -1) {
      sessions.value.splice(index, 1);
      if (currentSessionId.value === sessionId) {
        currentSessionId.value = sessions.value[0]?.id || null;
      }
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
    
    return new Promise((resolve, reject) => {
      let fullContent = '';
      
      const cancel = chatApi.streamQuery(
        {
          projectId,
          query: content,
          sessionId: session.id,
          useThinking: options?.useThinking ?? false,
        },
        {
          onThinking: (thinking: string) => {
            message.thinking = thinking;
          },
          onContent: (chunk: string) => {
            fullContent = chunk;
            message.content = fullContent;
          },
          onSources: (sources: Source[]) => {
            message.sources = sources;
          },
          onComplete: (confidence: string, _sessionId?: string) => {
            message.confidence = confidence as Message['confidence'];
            message.usedThinking = options?.useThinking ?? false;
            message.isStreaming = false;
            resolve();
          },
          onError: (err: string) => {
            message.isStreaming = false;
            reject(new Error(err));
          },
        }
      );
      
      // Store cancel function for potential cancellation
      message.cancel = cancel;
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
    error,
    canSendMessage,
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
