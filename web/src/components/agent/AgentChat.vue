<template>
  <div class="agent-chat">
    <!-- Header -->
    <div class="agent-header">
      <div class="agent-title">
        <BrainIcon class="agent-icon" />
        <h3>AI Agent</h3>
        <span v-if="status.isProcessing" class="status-badge processing">
          <Loader2Icon class="spinner" />
          Processing
        </span>
      </div>
      <div class="agent-actions">
        <button
          v-if="hasResult"
          class="btn-icon"
          @click="clearResult"
          title="Clear conversation"
        >
          <Trash2Icon />
        </button>
      </div>
    </div>

    <!-- Messages -->
    <div ref="messagesContainer" class="messages-container">
      <!-- Welcome Message -->
      <div v-if="messages.length === 0" class="welcome-message">
        <BrainIcon class="welcome-icon" />
        <h4>How can I help you today?</h4>
        <p class="welcome-description">
          I can analyze documents, answer complex questions, and help you research topics across your knowledge base.
        </p>
        <div class="quick-actions">
          <button
            v-for="action in quickActions"
            :key="action"
            class="quick-action-btn"
            @click="setQuery(action)"
          >
            {{ action }}
          </button>
        </div>
      </div>

      <!-- Chat Messages -->
      <template v-else>
        <div
          v-for="(message, index) in messages"
          :key="index"
          :class="['message', message.role]"
        >
          <div class="message-avatar">
            <UserIcon v-if="message.role === 'user'" />
            <BrainIcon v-else />
          </div>
          <div class="message-content">
            <div class="message-text" v-html="formatMessage(message.content)" />
            <div v-if="message.sources && message.sources.length > 0" class="message-sources">
              <div class="sources-header">
                <BookOpenIcon />
                <span>Sources ({{ message.sources.length }})</span>
              </div>
              <div class="sources-list">
                <div
                  v-for="source in message.sources"
                  :key="source.documentId"
                  class="source-item"
                  :title="source.content"
                >
                  <span class="source-name">{{ source.documentName }}</span>
                  <span class="source-relevance">{{ Math.round(source.relevance * 100) }}%</span>
                </div>
              </div>
            </div>
            <div class="message-time">
              {{ formatTime(message.timestamp) }}
            </div>
          </div>
        </div>

        <!-- Streaming Indicator -->
        <div v-if="isStreaming" class="message assistant streaming">
          <div class="message-avatar">
            <BrainIcon />
          </div>
          <div class="message-content">
            <StreamingIndicator />
          </div>
        </div>
      </template>
    </div>

    <!-- Input Area -->
    <div class="input-area">
      <div class="input-wrapper">
        <textarea
          v-model="inputQuery"
          placeholder="Ask me anything about your documents..."
          :disabled="status.isProcessing"
          @keydown.enter.prevent="handleSubmit"
          @input="autoResize"
          ref="inputRef"
          rows="1"
        />
        <button
          class="submit-btn"
          :disabled="!canSubmit"
          @click="handleSubmit"
        >
          <SendIcon v-if="!status.isProcessing" />
          <Loader2Icon v-else class="spinner" />
        </button>
      </div>
      <div class="input-hints">
        <span>Press Enter to send, Shift+Enter for new line</span>
        <span v-if="currentProject" class="project-badge">
          <FolderIcon />
          {{ currentProject.name }}
        </span>
      </div>
    </div>

    <!-- Error -->
    <div v-if="error" class="error-banner">
      <AlertCircleIcon />
      <span>{{ error }}</span>
      <button @click="clearError">Dismiss</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from "vue";
import {
  BrainIcon,
  UserIcon,
  SendIcon,
  Loader2Icon,
  Trash2Icon,
  BookOpenIcon,
  FolderIcon,
  AlertCircleIcon,
} from "lucide-vue-next";
import { useAgentStore } from "@/stores/agent";
import { useProjectStore } from "@/stores/projects";
import StreamingIndicator from "@/components/streaming/StreamingIndicator.vue";
import type { AgentMessage, AgentSource } from "@/types/agent";

const agentStore = useAgentStore();
const projectsStore = useProjectStore();

// Refs
const inputQuery = ref("");
const inputRef = ref<HTMLTextAreaElement>();
const messagesContainer = ref<HTMLDivElement>();
const messages = ref<AgentMessage[]>([]);
const isStreaming = ref(false);
const currentSources = ref<AgentSource[]>([]);

// Computed
const status = computed(() => agentStore.status);
const hasResult = computed(() => agentStore.hasResult);
const error = computed(() => agentStore.error);
const currentProject = computed(() => projectsStore.currentProject);

const canSubmit = computed(() => {
  return inputQuery.value.trim().length > 0 && !status.value.isProcessing;
});

const quickActions = [
  "Summarize the main points",
  "Compare these documents",
  "Find related information",
  "Analyze the trends",
];

// Methods
function formatMessage(content: string): string {
  // Simple markdown formatting
  return content
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.*?)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\n/g, "<br>");
}

function formatTime(date?: Date): string {
  if (!date) return "";
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "numeric",
  }).format(date);
}

function setQuery(query: string) {
  inputQuery.value = query;
  inputRef.value?.focus();
}

function autoResize() {
  const textarea = inputRef.value;
  if (!textarea) return;

  textarea.style.height = "auto";
  textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`;
}

async function handleSubmit() {
  const query = inputQuery.value.trim();
  if (!query || !currentProject.value) return;

  // Add user message
  messages.value.push({
    role: "user",
    content: query,
    timestamp: new Date(),
  });

  inputQuery.value = "";
  if (inputRef.value) {
    inputRef.value.style.height = "auto";
  }

  isStreaming.value = true;

  try {
    // Use streaming for better UX
    const stream = agentStore.analyzeStream(query, currentProject.value.id);
    let accumulatedContent = "";

    for await (const chunk of stream) {
      if (chunk.type === "content" && chunk.content) {
        accumulatedContent += chunk.content;
      } else if (chunk.type === "complete" && chunk.result) {
        accumulatedContent = chunk.result.answer;
        currentSources.value = chunk.result.sources;
      }
    }

    // Add assistant message
    messages.value.push({
      role: "assistant",
      content: accumulatedContent,
      timestamp: new Date(),
      sources: currentSources.value,
    });
  } catch (err) {
    console.error("Agent error:", err);
  } finally {
    isStreaming.value = false;
    scrollToBottom();
  }
}

function clearResult() {
  messages.value = [];
  currentSources.value = [];
  agentStore.clearResult();
}

function clearError() {
  agentStore.clearError();
}

function scrollToBottom() {
  nextTick(() => {
    if (messagesContainer.value) {
      messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight;
    }
  });
}

// Watch for new messages
watch(messages, scrollToBottom, { deep: true });
</script>

<style scoped>
.agent-chat {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--surface-color);
  border-radius: 12px;
  overflow: hidden;
}

.agent-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  border-bottom: 1px solid var(--border-color);
  background: var(--surface-hover);
}

.agent-title {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.agent-title h3 {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
}

.agent-icon {
  width: 24px;
  height: 24px;
  color: var(--primary-color);
}

.status-badge {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.75rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 500;
}

.status-badge.processing {
  background: var(--primary-color-light);
  color: var(--primary-color);
}

.spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.btn-icon {
  padding: 0.5rem;
  border: none;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  border-radius: 6px;
  transition: all 0.2s;
}

.btn-icon:hover {
  background: var(--surface-hover);
  color: var(--text-color);
}

.messages-container {
  flex: 1;
  overflow-y: auto;
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.welcome-message {
  text-align: center;
  padding: 3rem 2rem;
  color: var(--text-muted);
}

.welcome-icon {
  width: 64px;
  height: 64px;
  margin-bottom: 1rem;
  color: var(--primary-color);
  opacity: 0.5;
}

.welcome-message h4 {
  margin: 0 0 0.5rem;
  color: var(--text-color);
}

.welcome-description {
  max-width: 400px;
  margin: 0 auto 1.5rem;
  line-height: 1.6;
}

.quick-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
}

.quick-action-btn {
  padding: 0.5rem 1rem;
  border: 1px solid var(--border-color);
  background: var(--surface-color);
  color: var(--text-color);
  border-radius: 20px;
  cursor: pointer;
  font-size: 0.875rem;
  transition: all 0.2s;
}

.quick-action-btn:hover {
  border-color: var(--primary-color);
  background: var(--primary-color-light);
}

.message {
  display: flex;
  gap: 0.875rem;
  max-width: 85%;
}

.message.user {
  align-self: flex-end;
  flex-direction: row-reverse;
}

.message.assistant {
  align-self: flex-start;
}

.message-avatar {
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: var(--surface-hover);
  color: var(--text-muted);
  flex-shrink: 0;
}

.message.assistant .message-avatar {
  background: var(--primary-color-light);
  color: var(--primary-color);
}

.message-content {
  background: var(--surface-hover);
  padding: 0.875rem 1rem;
  border-radius: 12px;
  border-bottom-left-radius: 4px;
}

.message.user .message-content {
  background: var(--primary-color);
  color: white;
  border-bottom-left-radius: 12px;
  border-bottom-right-radius: 4px;
}

.message-text {
  line-height: 1.6;
}

.message-text :deep(code) {
  background: rgba(0, 0, 0, 0.1);
  padding: 0.125rem 0.375rem;
  border-radius: 4px;
  font-family: monospace;
  font-size: 0.9em;
}

.message-sources {
  margin-top: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--border-color);
}

.sources-header {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.75rem;
  color: var(--text-muted);
  margin-bottom: 0.5rem;
}

.sources-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}

.source-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0.5rem;
  background: var(--surface-color);
  border-radius: 4px;
  font-size: 0.75rem;
  max-width: 200px;
}

.source-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.source-relevance {
  color: var(--primary-color);
  font-weight: 500;
}

.message-time {
  margin-top: 0.25rem;
  font-size: 0.75rem;
  color: var(--text-muted);
  opacity: 0.7;
}

.input-area {
  padding: 1rem 1.5rem;
  border-top: 1px solid var(--border-color);
  background: var(--surface-hover);
}

.input-wrapper {
  display: flex;
  gap: 0.75rem;
  align-items: flex-end;
}

.input-wrapper textarea {
  flex: 1;
  padding: 0.75rem 1rem;
  border: 1px solid var(--border-color);
  border-radius: 12px;
  background: var(--surface-color);
  color: var(--text-color);
  resize: none;
  min-height: 44px;
  max-height: 200px;
  font-family: inherit;
  font-size: 0.9375rem;
  line-height: 1.5;
}

.input-wrapper textarea:focus {
  outline: none;
  border-color: var(--primary-color);
}

.input-wrapper textarea:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.submit-btn {
  padding: 0.75rem;
  border: none;
  background: var(--primary-color);
  color: white;
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
}

.submit-btn:hover:not(:disabled) {
  background: var(--primary-color-dark);
}

.submit-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.input-hints {
  display: flex;
  justify-content: space-between;
  margin-top: 0.5rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.project-badge {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.error-banner {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  background: var(--error-color-light);
  color: var(--error-color);
  border-top: 1px solid var(--error-color);
}

.error-banner button {
  margin-left: auto;
  padding: 0.25rem 0.75rem;
  border: none;
  background: var(--error-color);
  color: white;
  border-radius: 4px;
  cursor: pointer;
  font-size: 0.875rem;
}
</style>
