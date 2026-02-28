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
      <!-- Empty State - No Project -->
      <div v-if="!projectStore.currentProject" class="empty-state">
        <div class="empty-content">
          <i class="pi pi-folder-open empty-icon"></i>
          <h2>No Project Selected</h2>
          <p>Select a project to start querying your knowledge base.</p>
          <Button 
            label="Go to Projects" 
            icon="pi pi-arrow-right"
            @click="$router.push('/projects')"
          />
        </div>
      </div>
      
      <!-- Empty State - No Session -->
      <div v-else-if="!chatStore.currentSession" class="empty-chat">
        <i class="pi pi-comments empty-icon"></i>
        <h2>{{ chatStore.isLoadingSessions ? 'Loading conversations...' : 'Start a conversation' }}</h2>
        <p>{{ chatStore.isLoadingSessions ? 'Please wait while we load your chat history.' : 'Select an existing conversation or start a new one to begin querying your knowledge base.' }}</p>
        <ProgressSpinner v-if="chatStore.isLoadingSessions" style="width: 50px; height: 50px" />
        <Button 
          v-else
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
              <!-- Thinking indicator -->
              <div v-if="(message.thinking || message.isStreaming) && message.role === 'assistant'" class="thinking-box">
                <div class="thinking-header" @click="!message.isStreaming && toggleThinking(message.id)">
                  <i class="pi pi-brain"></i>
                  <span v-if="message.isStreaming && !message.thinking">Analyzing...</span>
                  <span v-else-if="message.isStreaming">{{ message.thinking }}</span>
                  <span v-else>Thinking Process</span>
                  <i v-if="!message.isStreaming" :class="expandedThinking[message.id] ? 'pi pi-chevron-down' : 'pi pi-chevron-right'"></i>
                  <i v-else class="pi pi-spin pi-spinner"></i>
                </div>
                <pre v-if="expandedThinking[message.id] && !message.isStreaming" class="thinking-content">{{ message.thinking }}</pre>
              </div>
              
              <!-- Message text with markdown and citations -->
              <div class="message-text markdown-body" v-html="renderMessage(message)"></div>
              
              <!-- Message Actions -->
              <div v-if="!message.isStreaming" class="message-actions">
                <Button 
                  icon="pi pi-copy"
                  text
                  rounded
                  class="action-btn"
                  v-tooltip="'Copy message'"
                  @click="copyMessage(message.content)"
                />
                <Button 
                  v-if="message.role === 'assistant'"
                  icon="pi pi-refresh"
                  text
                  rounded
                  class="action-btn"
                  v-tooltip="'Regenerate response'"
                  @click="regenerateMessage(message)"
                />
              </div>
              
              <!-- Sources Panel - Collapsible -->
              <div v-if="getUniqueSources(message.sources).length && !message.isStreaming" class="sources-panel">
                <div class="sources-header" @click="toggleSources(message.id)">
                  <i class="pi pi-bookmark"></i>
                  <span>Sources ({{ getUniqueSources(message.sources).length }})</span>
                  <Tag 
                    :value="`${Math.round(getAverageRelevance(getUniqueSources(message.sources)) * 100)}% relevance`"
                    :severity="getRelevanceSeverity(getAverageRelevance(getUniqueSources(message.sources)))"
                    class="relevance-tag"
                  />
                  <i :class="expandedSources[message.id] ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="expand-icon"></i>
                </div>
                
                <div v-show="expandedSources[message.id]" class="sources-list">
                  <div 
                    v-for="(source, idx) in getUniqueSources(message.sources)" 
                    :key="source.documentId || idx"
                    class="source-item"
                    :class="{ 'context-chunk': source.isContextChunk }"
                  >
                    <div class="source-header">
                      <span class="source-number">[{{ idx + 1 }}]</span>
                      <span class="source-name" :title="source.documentName || 'Unknown'">{{ source.documentName || 'Unknown document' }}</span>
                      <Tag 
                        v-if="source.isContextChunk"
                        value="context"
                        severity="info"
                        class="context-badge"
                        v-tooltip="`Context chunk ${source.contextDistance && source.contextDistance > 0 ? '+' : ''}${source.contextDistance} from primary`"
                      />
                      <Tag 
                        :value="`${Math.round((source.relevance || 0) * 100)}%`"
                        :severity="getRelevanceSeverity(source.relevance || 0)"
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
              <Button 
                v-if="currentCancelFn"
                icon="pi pi-stop"
                label="Stop"
                severity="danger"
                text
                class="stop-btn"
                @click="stopGeneration"
              />
            </div>
          </div>
        </div>
        
        <!-- Input Area -->
        <div class="input-area">
          <div v-if="error" class="error-message">
            <i class="pi pi-exclamation-circle"></i>
            <span>{{ error }}</span>
          </div>
          
          <div class="input-wrapper">
            <Textarea
              v-model="newMessage"
              :placeholder="projectStore.currentProject ? `Ask about ${projectStore.currentProject.name}...` : 'Ask about your project...'"
              :disabled="chatStore.isLoading"
              rows="1"
              autoResize
              class="chat-input"
              @keydown.enter.prevent="sendMessage"
            />
            <div class="input-actions">
              <!-- Personality Button -->
              <Button
                class="personality-btn"
                :class="`personality-${selectedPersonality}`"
                v-tooltip="`Personalidad: ${currentPersonalityName}`"
                @click="showPersonalityDialog = true"
              >
                <span class="personality-emoji">{{ currentPersonalityIcon }}</span>
              </Button>
              <!-- Inference Level Selector -->
              <Select
                v-model="selectedInferenceLevel"
                :options="inferenceOptions"
                optionLabel="label"
                optionValue="value"
                class="inference-select"
                v-tooltip="'Nivel de inferencia para este chat'"
                @change="onInferenceLevelChange"
              />
              <ToggleButton 
                v-model="useThinking"
                onIcon="pi pi-brain"
                offIcon="pi pi-brain"
                onLabel=""
                offLabel=""
                class="thinking-toggle"
                v-tooltip="useThinking ? 'Thinking mode on' : 'Thinking mode off'"
              />
              <Button 
                icon="pi pi-send" 
                :loading="chatStore.isLoading"
                :disabled="!newMessage.trim()"
                @click="sendMessage"
                class="send-btn"
              />
            </div>
          </div>
          
          <div class="input-hints">
            <span>Press Enter to send, Shift+Enter for new line</span>
            <span v-if="selectedPersonality" class="personality-hint">
              <i class="pi pi-user"></i>
              {{ currentPersonalityName }} está listo para ayudar
            </span>
            <span v-if="selectedInferenceLevel" class="inference-hint">
              <i class="pi pi-sliders-h"></i>
              {{ inferenceHint }}
            </span>
            <span v-if="useThinking" class="thinking-hint">
              <i class="pi pi-info-circle"></i>
              Thinking mode enabled - response may take longer
            </span>
          </div>
        </div>
      </template>
    </main>
    
    <!-- Personality Selector Dialog -->
    <Dialog 
      v-model:visible="showPersonalityDialog" 
      header="Elige tu compañero" 
      modal
      class="personality-dialog"
      :style="{ width: '500px' }"
    >
      <div class="personality-intro">
        <p>Cada personalidad tiene su propio estilo de comunicación y forma de ayudarte.</p>
      </div>
      <PersonalitySelector 
        v-model="selectedPersonality"
        :session-id="chatStore.currentSessionId || undefined"
        @change="onPersonalityChange"
      />
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, nextTick, watch, reactive, computed, onMounted } from 'vue';
import Button from 'primevue/button';
import Textarea from 'primevue/textarea';
import ToggleButton from 'primevue/togglebutton';
import Select from 'primevue/select';
import Tag from 'primevue/tag';
import Dialog from 'primevue/dialog';
import { useToast } from 'primevue/usetoast';
import { useChatStore, type Source } from '@/stores/chat';
import { useProjectStore } from '@/stores/projects';
import { useSettingsStore, type InferenceLevel } from '@/stores/settings';
import { usePersonalityStore, type PersonalityType } from '@/stores/personality';
import PersonalitySelector from '@/components/PersonalitySelector.vue';
import ProgressSpinner from 'primevue/progressspinner';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

const chatStore = useChatStore();
const projectStore = useProjectStore();
const settingsStore = useSettingsStore();
const personalityStore = usePersonalityStore();
const toast = useToast();
const newMessage = ref('');
const useThinking = ref(false);
const error = ref<string | null>(null);
const messagesContainer = ref<HTMLElement>();
const expandedThinking = reactive<Record<string, boolean>>({});
const expandedSources = reactive<Record<string, boolean>>({});
const currentCancelFn = ref<(() => void) | null>(null);

// Inference level options
const inferenceOptions = [
  { label: 'Strict', value: 'strict', icon: 'pi pi-lock' },
  { label: 'Balanced', value: 'balanced', icon: 'pi pi-sliders-h' },
  { label: 'Creative', value: 'creative', icon: 'pi pi-lightbulb' },
];

const selectedInferenceLevel = ref<InferenceLevel>('balanced');

// Personality
const selectedPersonality = ref<PersonalityType>('alfred');
const showPersonalityDialog = ref(false);

const currentPersonalityName = computed(() => {
  return personalityStore.currentPersonality?.name || 'Alfred';
});

const currentPersonalityIcon = computed(() => {
  const icons: Record<PersonalityType, string> = {
    alfred: '🎩',
    tars: '🤖',
    guide: '📖',
    jarvis: '🔷',
    kitt: '🚗',
    custom: '⚙️',
  };
  return icons[selectedPersonality.value];
});

const inferenceHint = computed(() => {
  return settingsStore.levelDescriptions[selectedInferenceLevel.value];
});

// Watch for session changes to load/save inference level
watch(() => chatStore.currentSessionId, async (sessionId) => {
  if (sessionId) {
    // Try to get session-specific level, fallback to global
    const sessionSettings = await settingsStore.fetchSessionSettings(sessionId);
    selectedInferenceLevel.value = sessionSettings?.level || settingsStore.globalLevel;
    
    // Load session personality
    const sessionPersonality = await personalityStore.fetchSessionPersonality(sessionId);
    selectedPersonality.value = sessionPersonality?.type || personalityStore.globalPersonality;
  } else {
    selectedInferenceLevel.value = settingsStore.globalLevel;
    selectedPersonality.value = personalityStore.globalPersonality;
  }
}, { immediate: true });

async function onInferenceLevelChange() {
  if (!chatStore.currentSessionId) return;
  
  try {
    await settingsStore.setSessionLevel(chatStore.currentSessionId, selectedInferenceLevel.value);
    toast.add({
      severity: 'success',
      summary: 'Nivel de inferencia actualizado',
      detail: `Modo ${selectedInferenceLevel.value} activado para este chat`,
      life: 2000,
    });
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: 'No se pudo actualizar el nivel de inferencia',
      life: 3000,
    });
  }
}

async function onPersonalityChange() {
  if (!chatStore.currentSessionId) return;
  
  try {
    await personalityStore.setSessionPersonality(chatStore.currentSessionId, selectedPersonality.value);
    showPersonalityDialog.value = false;
    toast.add({
      severity: 'success',
      summary: 'Personalidad actualizada',
      detail: `${currentPersonalityName.value} está listo para ayudarte`,
      life: 2000,
    });
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: 'No se pudo actualizar la personalidad',
      life: 3000,
    });
  }
}

onMounted(async () => {
  // Load global settings on mount
  try {
    await settingsStore.fetchGlobalSettings();
    await personalityStore.fetchPersonalities();
    if (!chatStore.currentSessionId) {
      selectedInferenceLevel.value = settingsStore.globalLevel;
      selectedPersonality.value = personalityStore.globalPersonality;
    }
  } catch (err) {
    console.error('Failed to load settings:', err);
  }
});

// Configure marked for safe rendering
marked.setOptions({
  breaks: true,
  gfm: true,
});

// Watch for project changes to load sessions
watch(() => projectStore.currentProject?.id, async (projectId) => {
  if (projectId) {
    await chatStore.loadProjectSessions(projectId);
  } else {
    chatStore.sessions = [];
    chatStore.currentSessionId = null;
  }
}, { immediate: true });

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

async function createNewSession() {
  await chatStore.createSession(undefined, selectedPersonality.value, selectedInferenceLevel.value);
}

function deleteSession(id: string) {
  if (confirm('Delete this conversation?')) {
    chatStore.deleteSession(id);
  }
}

// Deduplicate sources by document name
function getUniqueSources(sources?: Source[]): Source[] {
  if (!sources || sources.length === 0) return [];
  
  const seen = new Map<string, Source>();
  for (const source of sources) {
    const key = source.documentName || source.documentId || source.chunkId;
    if (!seen.has(key)) {
      seen.set(key, source);
    }
  }
  return Array.from(seen.values());
}

// Render message with markdown and citations
function renderMessage(message: { content: string; sources?: Source[] }): string {
  let content = message.content;
  const sources = getUniqueSources(message.sources);
  
  // Replace citations with styled spans
  if (sources.length > 0) {
    content = content.replace(/\[(\d+)\]/g, (match, num) => {
      const idx = parseInt(num, 10) - 1;
      if (idx >= 0 && idx < sources.length) {
        const source = sources[idx];
        const relevance = Math.round((source.relevance || 0) * 100);
        return `<span class="citation-badge" data-doc="${source.documentName}" data-relevance="${relevance}">[${num}]</span>`;
      }
      return match;
    });
  }
  
  // Convert markdown to HTML
  let html = marked.parse(content) as string;
  
  // Sanitize HTML
  html = DOMPurify.sanitize(html);
  
  return html;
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

function stopGeneration() {
  if (currentCancelFn.value) {
    currentCancelFn.value();
    currentCancelFn.value = null;
    toast.add({
      severity: 'info',
      summary: 'Stopped',
      detail: 'Response generation stopped',
      life: 2000,
    });
  }
}

function regenerateMessage(message: any) {
  // Find the user message that triggered this response
  const msgIndex = chatStore.messages.findIndex(m => m.id === message.id);
  if (msgIndex > 0) {
    const userMessage = chatStore.messages[msgIndex - 1];
    if (userMessage.role === 'user') {
      // Remove the assistant message and resend
      chatStore.messages.splice(msgIndex, 1);
      newMessage.value = userMessage.content;
      sendMessage();
    }
  }
}

function toggleThinking(messageId: string) {
  expandedThinking[messageId] = !expandedThinking[messageId];
}

function toggleSources(messageId: string) {
  expandedSources[messageId] = !expandedSources[messageId];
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
  if (!sources || sources.length === 0) return 0;
  return sources.reduce((sum, s) => sum + (s.relevance || 0), 0) / sources.length;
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

function truncate(text: string | undefined, length: number): string {
  if (!text) return '';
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

/* Empty State - No Project */
.empty-state {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2rem;
  background-color: var(--surface-ground);
}

.empty-content {
  text-align: center;
  color: var(--text-color-secondary);
  max-width: 400px;
}

.empty-state .empty-icon {
  font-size: 5rem;
  margin-bottom: 1.5rem;
  opacity: 0.5;
  color: var(--primary-color);
}

.empty-state h2 {
  color: var(--text-color);
  margin-bottom: 0.5rem;
}

.empty-state p {
  margin-bottom: 1.5rem;
  line-height: 1.6;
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
  padding-bottom: 2rem;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.message {
  display: flex;
  gap: 1rem;
  max-width: 85%;
}

.message--user {
  align-self: flex-end;
  flex-direction: row-reverse;
  margin-left: auto;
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
  max-width: 100%;
  min-width: 0;
  word-wrap: break-word;
  overflow-wrap: break-word;
}

.message--user .message-content {
  background-color: var(--primary-color);
  color: var(--primary-color-text);
  max-width: 100%;
}

/* Markdown styling */
.markdown-body :deep(h1),
.markdown-body :deep(h2),
.markdown-body :deep(h3),
.markdown-body :deep(h4) {
  margin-top: 1rem;
  margin-bottom: 0.5rem;
  font-weight: 600;
}

.markdown-body :deep(h1) { font-size: 1.5rem; }
.markdown-body :deep(h2) { font-size: 1.25rem; }
.markdown-body :deep(h3) { font-size: 1.125rem; }

.markdown-body :deep(p) {
  margin-bottom: 0.75rem;
  line-height: 1.6;
}

.markdown-body :deep(ul),
.markdown-body :deep(ol) {
  margin-bottom: 0.75rem;
  padding-left: 1.5rem;
}

.markdown-body :deep(li) {
  margin-bottom: 0.25rem;
}

.markdown-body :deep(code) {
  background-color: var(--surface-200);
  padding: 0.125rem 0.375rem;
  border-radius: 0.25rem;
  font-family: monospace;
  font-size: 0.875em;
}

.markdown-body :deep(pre) {
  background-color: var(--surface-900);
  color: var(--surface-0);
  padding: 1rem;
  border-radius: 0.5rem;
  overflow-x: auto;
  margin: 0.5rem 0;
}

.markdown-body :deep(pre code) {
  background-color: transparent;
  padding: 0;
  color: inherit;
}

.markdown-body :deep(blockquote) {
  border-left: 4px solid var(--primary-color);
  padding-left: 1rem;
  margin: 0.5rem 0;
  color: var(--text-color-secondary);
}

/* Citation badges */
.markdown-body :deep(.citation-badge) {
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
  cursor: pointer;
  margin: 0 0.125rem;
  transition: transform 0.15s;
  position: relative;
}

.markdown-body :deep(.citation-badge:hover) {
  transform: scale(1.15);
}

.markdown-body :deep(.citation-badge::after) {
  content: attr(data-doc) " (" attr(data-relevance) "% relevance)";
  position: absolute;
  bottom: 100%;
  left: 50%;
  transform: translateX(-50%);
  background-color: var(--surface-900);
  color: var(--surface-0);
  padding: 0.5rem 0.75rem;
  border-radius: 0.375rem;
  font-size: 0.75rem;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s;
  z-index: 100;
  margin-bottom: 0.5rem;
}

.markdown-body :deep(.citation-badge:hover::after) {
  opacity: 1;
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
  width: auto !important;
  height: 2rem !important;
  padding: 0 0.75rem !important;
  border-radius: 0.375rem !important;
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
  user-select: none;
}

.sources-header:hover {
  background-color: var(--surface-border);
}

.sources-header .expand-icon {
  margin-left: auto;
  transition: transform 0.2s;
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

.context-badge {
  font-size: 0.65rem;
  margin-right: 0.25rem;
}

.source-item.context-chunk {
  background-color: var(--blue-50);
  border-color: var(--blue-200);
  opacity: 0.9;
}

.source-item.context-chunk .source-number {
  color: var(--blue-500);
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

.stop-btn {
  margin-top: 0.5rem;
}

/* Input Area - Fixed to full width */
.input-area {
  padding: 1rem 1.5rem 2.5rem;
  border-top: 1px solid var(--surface-border);
  background-color: var(--surface-card);
  flex-shrink: 0;
}

.error-message {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem;
  margin-bottom: 0.75rem;
  background-color: var(--red-100);
  color: var(--red-700);
  border-radius: 0.5rem;
  font-size: 0.875rem;
}

.input-wrapper {
  display: flex;
  gap: 0.75rem;
  align-items: flex-end;
  width: 100%;
  position: relative;
}

.chat-input {
  flex: 1;
  min-height: 44px;
  max-height: 200px;
}

.chat-input :deep(.p-inputtextarea) {
  width: 100%;
  padding: 0.75rem 1rem;
  padding-right: 5.5rem;
  border-radius: 1.5rem;
  resize: none;
  min-height: 44px;
  max-height: 200px;
}

.input-actions {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  position: absolute;
  right: 0.75rem;
  bottom: 0.5rem;
  z-index: 10;
}

.inference-select {
  width: 7rem;
  font-size: 0.75rem;
}

.inference-select :deep(.p-select-label) {
  padding: 0.4rem 0.6rem;
  font-size: 0.75rem;
}

.thinking-toggle {
  width: 2.25rem !important;
  height: 2.25rem !important;
  border-radius: 0.375rem !important;
}

.thinking-toggle.p-highlight {
  background-color: var(--purple-500) !important;
  border-color: var(--purple-500) !important;
}

.inference-hint {
  color: var(--primary-color);
  font-size: 0.75rem;
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.personality-hint {
  color: var(--purple-500);
  font-size: 0.75rem;
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.personality-btn {
  width: 2.25rem !important;
  height: 2.25rem !important;
  border-radius: 0.375rem !important;
  font-size: 1.1rem !important;
  padding: 0 !important;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
}

.personality-btn:hover {
  transform: scale(1.05);
}

.personality-emoji {
  font-size: 1.1rem;
  line-height: 1;
}

/* Personality-specific button colors */
.personality-alfred {
  background: linear-gradient(135deg, #2c3e50, #34495e) !important;
  border-color: #2c3e50 !important;
}

.personality-tars {
  background: linear-gradient(135deg, #34495e, #5d6d7e) !important;
  border-color: #34495e !important;
}

.personality-guide {
  background: linear-gradient(135deg, #f39c12, #f5b041) !important;
  border-color: #f39c12 !important;
}

.personality-jarvis {
  background: linear-gradient(135deg, #3498db, #5dade2) !important;
  border-color: #3498db !important;
}

.personality-kitt {
  background: linear-gradient(135deg, #e74c3c, #ec7063) !important;
  border-color: #e74c3c !important;
}

.personality-custom {
  background: linear-gradient(135deg, #9b59b6, #af7ac5) !important;
  border-color: #9b59b6 !important;
}

.send-btn {
  width: 2.25rem !important;
  height: 2.25rem !important;
  border-radius: 0.375rem !important;
}

.input-hints {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  margin-top: 0.75rem;
  font-size: 0.75rem;
  color: var(--text-color-secondary);
  padding: 0 0.75rem;
  min-height: 1.25rem;
  line-height: 1.25rem;
}

.thinking-hint {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  color: var(--purple-500);
}

/* Personality Dialog */
.personality-dialog :deep(.p-dialog-header) {
  padding: 1.25rem 1.5rem;
}

.personality-dialog :deep(.p-dialog-content) {
  padding: 0 1.5rem 1.5rem;
}

.personality-intro {
  margin-bottom: 1rem;
  color: var(--text-color-secondary);
  font-size: 0.9rem;
}

.personality-intro p {
  margin: 0;
}

/* Mobile responsive */
@media (max-width: 768px) {
  .sessions-sidebar {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    z-index: 10;
    transform: translateX(-100%);
    transition: transform 0.3s;
  }
  
  .sessions-sidebar.open {
    transform: translateX(0);
  }
  
  .message {
    max-width: 95%;
  }
}
</style>
