<template>
  <div class="query-page">
    <!-- Sidebar: Session List -->
    <aside class="sessions-sidebar">
      <div class="sidebar-header">
        <h3>Conversations</h3>
        <Button 
          icon="pi pi-plus" 
          text 
          rounded
          @click="createNewSession"
          v-tooltip="'New conversation'"
        />
      </div>
      
      <div class="sessions-list">
        <div 
          v-for="session in chatStore.sessions" 
          :key="session.id"
          class="session-item"
          :class="{ active: session.id === chatStore.currentSessionId }"
          @click="chatStore.setCurrentSession(session.id)"
        >
          <i class="pi pi-comments"></i>
          <div class="session-info">
            <span class="session-name">{{ session.name }}</span>
            <span class="session-meta">{{ session.messages.length }} messages</span>
          </div>
          <Button 
            icon="pi pi-trash" 
            text 
            class="delete-btn"
            @click.stop="deleteSession(session.id)"
          />
        </div>
        
        <div v-if="chatStore.sessions.length === 0" class="empty-sessions">
          <p>No conversations yet</p>
          <Button 
            label="Start new chat" 
            icon="pi pi-plus"
            text
            @click="createNewSession"
          />
        </div>
      </div>
    </aside>
    
    <!-- Main Chat Area -->
    <main class="chat-main">
      <div v-if="!chatStore.currentSession" class="empty-chat">
        <i class="pi pi-comments empty-icon"></i>
        <h2>Start a conversation</h2>
        <p>Select an existing conversation or start a new one to begin querying your knowledge base.</p>
        <Button 
          label="New Conversation" 
          icon="pi pi-plus"
          @click="createNewSession"
        />
      </div>
      
      <template v-else>
        <!-- Messages -->
        <div ref="messagesContainer" class="messages-container">
          <div 
            v-for="message in chatStore.messages" 
            :key="message.id"
            class="message"
            :class="[`message--${message.role}`, { streaming: message.isStreaming }]"
          >
            <!-- Avatar -->
            <div class="message-avatar">
              <i :class="message.role === 'user' ? 'pi pi-user' : 'pi pi-robot'"></i>
            </div>
            
            <!-- Content -->
            <div class="message-content">
              <!-- Thinking indicator - only show if thinking was used for this message -->
              <div v-if="message.thinking && message.usedThinking && !message.isStreaming" class="thinking-box">
                <div class="thinking-header" @click="toggleThinking(message.id)">
                  <i class="pi pi-brain"></i>
                  <span>Thinking Process</span>
                  <i :class="expandedThinking[message.id] ? 'pi pi-chevron-down' : 'pi pi-chevron-right'"></i>
                </div>
                <pre v-if="expandedThinking[message.id]" class="thinking-content">{{ message.thinking }}</pre>
              </div>
              
              <!-- Message text with parsed citations -->
              <div class="message-text" v-html="formatMessageWithCitations(message.content, message.sources)"></div>
              
              <!-- Message Actions -->
              <div v-if="message.role === 'assistant' && !message.isStreaming" class="message-actions">
                <Button 
                  icon="pi pi-copy"
                  text
                  rounded
                  class="action-btn"
                  v-tooltip="'Copy response'"
                  @click="copyMessage(message.content)"
                />
              </div>
              
              <!-- Sources Panel - Collapsible -->
              <div v-if="message.sources?.length && !message.isStreaming" class="sources-panel">
                <div class="sources-header" @click.stop.prevent="toggleSources(message.id)">
                  <i class="pi pi-bookmark"></i>
                  <span>Sources ({{ message.sources.length }})</span>
                  <Tag 
                    :value="`${Math.round(getAverageRelevance(message.sources) * 100)}% relevance`"
                    :severity="getRelevanceSeverity(getAverageRelevance(message.sources))"
                    class="relevance-tag"
                  />
                  <i :class="expandedSources[message.id] ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="expand-icon"></i>
                </div>
                
                <div v-if="expandedSources[message.id]" class="sources-list">
                  <div 
                    v-for="(source, idx) in message.sources" 
                    :key="source.chunkId"
                    class="source-item"
                  >
                    <div class="source-header">
                      <span class="source-number">[{{ idx + 1 }}]</span>
                      <span class="source-name" :title="source.documentName">{{ source.documentName }}</span>
                      <Tag 
                        :value="`${Math.round(source.relevance * 100)}%`"
                        :severity="getRelevanceSeverity(source.relevance)"
                        class="source-relevance"
                      />
                    </div>
                    <p class="source-content">{{ truncate(source.content, 150) }}</p>
                  </div>
                </div>
              </div>
              
              <!-- Confidence badge -->
              <div v-if="message.confidence && !message.isStreaming" class="message-meta">
                <Tag 
                  :value="message.confidence" 
                  :severity="getConfidenceSeverity(message.confidence)"
                  class="confidence-badge"
                />
                <span class="message-time">{{ formatTime(message.timestamp) }}</span>
              </div>
            </div>
          </div>
          
          <!-- Loading indicator -->
          <div v-if="chatStore.isLoading" class="message message--assistant streaming">
            <div class="message-avatar">
              <i class="pi pi-robot"></i>
            </div>
            <div class="message-content">
              <div class="typing-indicator">
                <span></span>
                <span></span>
                <span></span>
              </div>
            </div>
          </div>
        </div>
        
        <!-- Input Area -->
        <div class="input-area">
          <div v-if="error" class="error-message">
            <i class="pi pi-exclamation-circle"></i>
            <span>{{ error }}</span>
          </div>
          
          <div class="input-row">
            <div class="input-wrapper">
              <Textarea
                v-model="newMessage"
                placeholder="Ask about your project..."
                :disabled="chatStore.isLoading"
                rows="1"
                autoResize
                @keydown.enter.prevent="sendMessage"
              />
              <div class="input-actions">
                <ToggleButton 
                  v-model="useThinking"
                  onIcon="pi pi-brain"
                  offIcon="pi pi-brain"
                  onLabel=""
                  offLabel=""
                  class="thinking-toggle"
                  v-tooltip="useThinking ? 'Thinking mode on' : 'Thinking mode off'"
                />
              </div>
            </div>
            <Button 
              icon="pi pi-send" 
              :loading="chatStore.isLoading"
              :disabled="!newMessage.trim()"
              @click="sendMessage"
              class="send-btn"
            />
          </div>
          
          <div class="input-hints">
            <span>Press Enter to send, Shift+Enter for new line</span>
            <span v-if="useThinking" class="thinking-hint">
              <i class="pi pi-info-circle"></i>
              Thinking mode enabled - response may take longer
            </span>
          </div>
        </div>
      </template>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, nextTick, watch, reactive } from 'vue';
import Button from 'primevue/button';
import Textarea from 'primevue/textarea';
import ToggleButton from 'primevue/togglebutton';
import Tag from 'primevue/tag';
import { useToast } from 'primevue/usetoast';
import { useChatStore, type Source } from '@/stores/chat';

const chatStore = useChatStore();
const toast = useToast();
const newMessage = ref('');
const useThinking = ref(false);
const error = ref<string | null>(null);
const messagesContainer = ref<HTMLElement>();
const expandedThinking = reactive<Record<string, boolean>>({});
const expandedSources = reactive<Record<string, boolean>>({});

// Auto-scroll to bottom when messages change
watch(() => chatStore.messages.length, () => {
  scrollToBottom();
});

watch(() => chatStore.messages[chatStore.messages.length - 1]?.content, () => {
  scrollToBottom();
});

function scrollToBottom() {
  nextTick(() => {
    if (messagesContainer.value) {
      messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight;
    }
  });
}

function createNewSession() {
  const name = prompt('Conversation name:', 'New Conversation');
  if (name) {
    chatStore.createSession(name);
  }
}

function deleteSession(id: string) {
  if (confirm('Delete this conversation?')) {
    chatStore.deleteSession(id);
  }
}

async function sendMessage() {
  const content = newMessage.value.trim();
  if (!content || chatStore.isLoading) return;
  
  if (!chatStore.canSendMessage) {
    error.value = 'Please select a project first';
    return;
  }
  
  error.value = null;
  newMessage.value = '';
  
  await chatStore.sendMessage(content, {
    useThinking: useThinking.value,
    stream: true,
  });
}

function toggleThinking(messageId: string) {
  expandedThinking[messageId] = !expandedThinking[messageId];
}

function toggleSources(messageId: string) {
  expandedSources[messageId] = !expandedSources[messageId];
}

function formatMessageWithCitations(content: string, sources?: Source[]): string {
  if (!sources || sources.length === 0) {
    return formatMessage(content);
  }
  
  // Create a map of citation numbers to document names
  const citationMap = new Map<number, Source>();
  sources.forEach((source, idx) => {
    citationMap.set(idx + 1, source);
  });
  
  // Replace citation patterns like [1], [2], etc. with styled spans that have tooltips
  let formattedContent = content;
  
  // First escape HTML
  formattedContent = formattedContent
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  
  // Replace citations with styled spans
  formattedContent = formattedContent.replace(/\[(\d+)\]/g, (match, num) => {
    const citationNum = parseInt(num, 10);
    const source = citationMap.get(citationNum);
    if (source) {
      const relevance = Math.round(source.relevance * 100);
      const tooltipText = `${source.documentName} (${relevance}% relevance)`;
      return `<span class="citation-badge" title="${tooltipText}">[${num}]</span>`;
    }
    return match;
  });
  
  // Apply markdown-like formatting
  formattedContent = formattedContent
    .replace(/```(\w+)?\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\n/g, '<br>');
  
  return formattedContent;
}

function formatMessage(content: string): string {
  // Escape HTML first
  let formatted = content
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  
  // Simple markdown-like formatting
  return formatted
    .replace(/```(\w+)?\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\n/g, '<br>');
}

function copyMessage(content: string) {
  navigator.clipboard.writeText(content).then(() => {
    toast.add({
      severity: 'success',
      summary: 'Copied',
      detail: 'Message copied to clipboard',
      life: 2000,
    });
  }).catch(() => {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: 'Failed to copy message',
      life: 2000,
    });
  });
}

function getAverageRelevance(sources: Source[]): number {
  if (sources.length === 0) return 0;
  return sources.reduce((sum, s) => sum + s.relevance, 0) / sources.length;
}

function getRelevanceSeverity(relevance: number): string {
  if (relevance >= 0.8) return 'success';
  if (relevance >= 0.5) return 'warning';
  return 'secondary';
}

function formatTime(timestamp: Date | string): string {
  const date = typeof timestamp === 'string' ? new Date(timestamp) : timestamp;
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getConfidenceSeverity(confidence: string): string {
  const map: Record<string, string> = {
    high: 'success',
    medium: 'warning',
    low: 'danger',
    insufficient: 'secondary',
  };
  return map[confidence] || 'secondary';
}

function truncate(text: string, length: number): string {
  if (text.length <= length) return text;
  return text.slice(0, length) + '...';
}
</script>

<style scoped>
.query-page {
  display: flex;
  height: calc(100vh - 60px);
  overflow: hidden;
}

/* Sidebar */
.sessions-sidebar {
  width: 260px;
  border-right: 1px solid var(--surface-border);
  display: flex;
  flex-direction: column;
  background-color: var(--surface-ground);
}

.sidebar-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  border-bottom: 1px solid var(--surface-border);
}

.sidebar-header h3 {
  margin: 0;
  font-size: 1rem;
}

.sessions-list {
  flex: 1;
  overflow-y: auto;
  padding: 0.5rem;
}

.session-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem;
  border-radius: 0.5rem;
  cursor: pointer;
  transition: background-color 0.2s;
}

.session-item:hover {
  background-color: var(--surface-hover);
}

.session-item.active {
  background-color: var(--primary-color);
  color: var(--primary-color-text);
}

.session-item.active .session-meta {
  color: var(--primary-color-text);
  opacity: 0.8;
}

.session-item .delete-btn {
  opacity: 0;
  margin-left: auto;
}

.session-item:hover .delete-btn {
  opacity: 1;
}

.session-info {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}

.session-name {
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.session-meta {
  font-size: 0.75rem;
  color: var(--text-color-secondary);
}

.empty-sessions {
  text-align: center;
  padding: 2rem 1rem;
  color: var(--text-color-secondary);
}

/* Main Chat Area */
.chat-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.empty-chat {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 2rem;
  color: var(--text-color-secondary);
}

.empty-icon {
  font-size: 4rem;
  margin-bottom: 1rem;
  opacity: 0.5;
}

.messages-container {
  flex: 1;
  overflow-y: auto;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.message {
  display: flex;
  gap: 1rem;
  max-width: 90%;
}

.message--user {
  align-self: flex-end;
  flex-direction: row-reverse;
}

.message--assistant {
  align-self: flex-start;
}

.message-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--surface-ground);
  flex-shrink: 0;
}

.message--user .message-avatar {
  background-color: var(--primary-color);
  color: var(--primary-color-text);
}

.message-content {
  background-color: var(--surface-ground);
  padding: 1rem;
  border-radius: 0.75rem;
  max-width: calc(100% - 52px);
}

.message--user .message-content {
  background-color: var(--primary-color);
  color: var(--primary-color-text);
}

.message-text {
  line-height: 1.6;
}

.message-text :deep(pre) {
  background-color: var(--surface-900);
  padding: 1rem;
  border-radius: 0.5rem;
  overflow-x: auto;
  margin: 0.5rem 0;
}

.message-text :deep(code) {
  font-family: 'Monaco', 'Menlo', monospace;
  font-size: 0.875rem;
}

/* Citation badges in message text */
.message-text :deep(.citation-badge) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.25rem;
  height: 1.25rem;
  background-color: var(--primary-color);
  color: var(--primary-color-text);
  border-radius: 0.25rem;
  font-size: 0.7rem;
  font-weight: 600;
  cursor: help;
  margin: 0 0.125rem;
  transition: transform 0.15s;
}

.message-text :deep(.citation-badge:hover) {
  transform: scale(1.15);
}

/* Message actions */
.message-actions {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.5rem;
  padding-top: 0.5rem;
  border-top: 1px solid var(--surface-border);
}

.message--user .message-actions {
  border-top-color: rgba(255, 255, 255, 0.2);
}

.action-btn {
  width: 2rem !important;
  height: 2rem !important;
}

/* Thinking box */
.thinking-box {
  margin-bottom: 0.75rem;
  background-color: var(--surface-card);
  border: 1px solid var(--surface-border);
  border-radius: 0.5rem;
  overflow: hidden;
}

.thinking-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  cursor: pointer;
  font-size: 0.875rem;
  font-weight: 500;
}

.thinking-header i:last-child {
  margin-left: auto;
}

.thinking-content {
  padding: 0.75rem;
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-color-secondary);
  white-space: pre-wrap;
  background-color: var(--surface-ground);
}

/* Sources Panel */
.sources-panel {
  margin-top: 0.75rem;
  background-color: var(--surface-card);
  border: 1px solid var(--surface-border);
  border-radius: 0.5rem;
  overflow: hidden;
}

.sources-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 0.75rem;
  cursor: pointer;
  font-size: 0.875rem;
  font-weight: 500;
  background-color: var(--surface-hover);
}

.sources-header .expand-icon {
  margin-left: auto;
}

.relevance-tag {
  font-size: 0.7rem;
  margin-left: 0.25rem;
}

.sources-list {
  padding: 0.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.source-item {
  padding: 0.625rem;
  background-color: var(--surface-ground);
  border-radius: 0.375rem;
  border: 1px solid var(--surface-border);
}

.source-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.375rem;
}

.source-number {
  font-weight: 600;
  color: var(--primary-color);
  font-size: 0.875rem;
}

.source-name {
  font-weight: 500;
  font-size: 0.875rem;
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.source-relevance {
  font-size: 0.7rem;
}

.source-content {
  margin: 0;
  font-size: 0.8rem;
  color: var(--text-color-secondary);
  line-height: 1.4;
}

/* Meta */
.message-meta {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-top: 0.75rem;
  font-size: 0.75rem;
}

.message-time {
  color: var(--text-color-secondary);
}

/* Typing indicator */
.typing-indicator {
  display: flex;
  gap: 0.25rem;
  padding: 0.5rem 0;
}

.typing-indicator span {
  width: 8px;
  height: 8px;
  background-color: var(--text-color-secondary);
  border-radius: 50%;
  animation: typing 1.4s infinite;
}

.typing-indicator span:nth-child(2) {
  animation-delay: 0.2s;
}

.typing-indicator span:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes typing {
  0%, 60%, 100% { transform: translateY(0); }
  30% { transform: translateY(-10px); }
}

/* Input Area */
.input-area {
  padding: 1rem;
  border-top: 1px solid var(--surface-border);
}

.error-message {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem;
  margin-bottom: 0.75rem;
  background-color: var(--red-50);
  color: var(--red-700);
  border-radius: 0.5rem;
  font-size: 0.875rem;
}

.input-row {
  display: flex;
  gap: 0.75rem;
  align-items: flex-end;
}

.input-wrapper {
  flex: 1;
  position: relative;
}

.input-wrapper :deep(.p-inputtextarea) {
  width: 100%;
  padding-right: 3rem;
}

.input-actions {
  position: absolute;
  right: 0.5rem;
  bottom: 0.5rem;
  display: flex;
  gap: 0.25rem;
}

.thinking-toggle {
  width: 2rem !important;
  height: 2rem !important;
}

.thinking-toggle.p-highlight {
  background-color: var(--purple-500) !important;
  border-color: var(--purple-500) !important;
}

.send-btn {
  height: 2.5rem;
  width: 2.5rem;
}

.input-hints {
  display: flex;
  justify-content: space-between;
  margin-top: 0.5rem;
  font-size: 0.75rem;
  color: var(--text-color-secondary);
}

.thinking-hint {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  color: var(--purple-500);
}
</style>
