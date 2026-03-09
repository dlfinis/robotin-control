<template>
  <div class="memory-page">
    <div class="page-header">
      <h1 class="page-title">Context Memory</h1>
      <p v-if="projectStore.currentProject" class="page-subtitle">
        Project: {{ projectStore.currentProject.name }}
      </p>
    </div>
    
    <div class="memory-layout">
      <!-- Left Panel: Sessions -->
      <div class="sessions-panel">
        <div class="panel-header">
          <h3>Conversation Sessions</h3>
          <Button 
            icon="pi pi-plus"
            text
            rounded
            @click="createNewSession"
            v-tooltip="'New conversation'"
          />
        </div>
        
        <DataTable 
          :value="sessions"
          selectionMode="single"
          v-model:selection="selectedSession"
          class="p-datatable-sm"
          scrollable
          scrollHeight="flex"
        >
          <Column field="name" header="Session">
            <template #body="{ data }">
              <div class="session-cell">
                <i class="pi pi-comments"></i>
                <span>{{ data.name }}</span>
              </div>
            </template>
          </Column>
          <Column field="messageCount" header="Msgs" style="width: 70px">
            <template #body="{ data }">
              <Badge :value="data.messageCount" severity="secondary" />
            </template>
          </Column>
          <Column field="lastActivity" header="Last Active" style="width: 120px">
            <template #body="{ data }">
              {{ formatDate(data.lastActivity) }}
            </template>
          </Column>
        </DataTable>
        
        <div v-if="sessions.length === 0" class="empty-sessions">
          <i class="pi pi-inbox"></i>
          <p>No conversations yet</p>
          <Button 
            label="Start chatting" 
            icon="pi pi-arrow-right"
            text
            @click="$emit('navigate', '/query')"
          />
        </div>
      </div>
      
      <!-- Right Panel: Session Details -->
      <div class="details-panel">
        <Tabs v-if="selectedSession" value="0">
          <TabList>
            <Tab value="0">Messages</Tab>
            <Tab value="1">Context Window</Tab>
            <Tab value="2">Document Heatmap</Tab>
          </TabList>
          <TabPanels>
            <TabPanel value="0">
            <div class="messages-list">
              <div 
                v-for="msg in sessionMessages" 
                :key="msg.id"
                class="session-message"
                :class="`session-message--${msg.role}`"
              >
                <div class="message-header">
                  <Badge 
                    :value="msg.role" 
                    :severity="msg.role === 'user' ? 'primary' : 'secondary'"
                  />
                  <span class="message-time">{{ formatTime(msg.timestamp) }}</span>
                </div>
                <p class="message-preview">{{ truncate(msg.content, 200) }}</p>
                <div v-if="msg.sources?.length" class="message-sources-count">
                  <i class="pi pi-bookmark"></i>
                  <span>{{ msg.sources.length }} source(s)</span>
                </div>
              </div>
              
              <div v-if="sessionMessages.length === 0" class="empty-tab">
                <i class="pi pi-comment"></i>
                <p>No messages in this session</p>
              </div>
            </div>
            </TabPanel>
            
            <TabPanel value="1">
            <div class="context-info">
              <div class="context-stats">
                <div class="context-stat">
                  <span class="stat-label">Messages in context</span>
                  <span class="stat-value">{{ contextWindow.messages.length }} / 10</span>
                  <ProgressBar :value="(contextWindow.messages.length / 10) * 100" />
                </div>
                <div class="context-stat">
                  <span class="stat-label">Estimated tokens</span>
                  <span class="stat-value">{{ contextWindow.tokenCount.toLocaleString() }} / 4,000</span>
                  <ProgressBar :value="Math.min((contextWindow.tokenCount / 4000) * 100, 100)" />
                </div>
              </div>
              
              <div v-if="contextWindow.messages.length > 0" class="context-messages">
                <h4>Messages included in context:</h4>
                <div 
                  v-for="(msg, idx) in contextWindow.messages" 
                  :key="idx"
                  class="context-message-item"
                >
                  <Badge 
                    :value="msg.role" 
                    :severity="msg.role === 'user' ? 'primary' : 'secondary'"
                    class="message-role"
                  />
                  <span class="message-text">{{ truncate(msg.content, 80) }}</span>
                </div>
              </div>
              
              <div v-else class="empty-tab">
                <i class="pi pi-history"></i>
                <p>No context history yet</p>
              </div>
            </div>
            </TabPanel>
            
            <TabPanel value="2">
            <div class="heatmap-container">
              <h4>Most Referenced Documents</h4>
              <div v-if="documentHeatmap.length > 0" class="heatmap-list">
                <div 
                  v-for="doc in documentHeatmap" 
                  :key="doc.id"
                  class="heatmap-item"
                >
                  <div class="heatmap-bar-container">
                    <div 
                      class="heatmap-bar"
                      :style="{ width: `${maxReferences > 0 ? (doc.references / maxReferences) * 100 : 0}%` }"
                    ></div>
                  </div>
                  <div class="heatmap-info">
                    <span class="doc-name" :title="doc.name">{{ doc.name }}</span>
                    <span class="doc-count">{{ doc.references }} ref(s)</span>
                  </div>
                </div>
              </div>
              
              <div v-else class="empty-tab">
                <i class="pi pi-file"></i>
                <p>No documents referenced yet</p>
                <p class="hint">Start a conversation to see document usage</p>
              </div>
            </div>
            </TabPanel>
          </TabPanels>
        </Tabs>
        
        <div v-else class="empty-state">
          <i class="pi pi-comments empty-icon"></i>
          <h3>Select a session</h3>
          <p>Choose a conversation session to view its memory and context</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';

import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Button from 'primevue/button';
import Badge from 'primevue/badge';
import Tabs from 'primevue/tabs';
import TabList from 'primevue/tablist';
import Tab from 'primevue/tab';
import TabPanels from 'primevue/tabpanels';
import TabPanel from 'primevue/tabpanel';
import ProgressBar from 'primevue/progressbar';
import { useChatStore } from '@/stores/chat';
import { useProjectStore } from '@/stores/projects';

const chatStore = useChatStore();
const projectStore = useProjectStore();

// Map chat store sessions to the format expected by the UI
const sessions = computed(() => 
  chatStore.sessions.map(session => ({
    id: session.id,
    name: session.name,
    messageCount: session.messages.length,
    lastActivity: session.updatedAt.toISOString(),
  }))
);

const selectedSession = ref<any>(null);

// Watch for changes in chat store sessions
watch(() => chatStore.sessions, (newSessions) => {
  if (newSessions.length > 0 && !selectedSession.value) {
    selectedSession.value = sessions.value[0];
  }
}, { immediate: true });

// Watch for selected session and update session messages
const sessionMessages = computed(() => {
  if (!selectedSession.value) return [];
  const session = chatStore.sessions.find(s => s.id === selectedSession.value.id);
  return session?.messages.map(msg => ({
    id: msg.id,
    role: msg.role,
    content: msg.content,
    timestamp: msg.timestamp.toISOString(),
    sources: msg.sources,
  })) || [];
});

// Context window - last 10 messages (as configured in backend)
const contextWindow = computed(() => {
  const messages = sessionMessages.value.slice(-10);
  // Rough token estimation: ~4 chars per token on average
  const tokenCount = messages.reduce((acc, msg) => acc + Math.ceil(msg.content.length / 4), 0);
  return {
    messages,
    tokenCount,
  };
});

// Document heatmap - count references per document
const documentHeatmap = computed(() => {
  const docRefs = new Map<string, { id: string; name: string; references: number }>();
  
  sessionMessages.value.forEach(msg => {
    msg.sources?.forEach((source: any) => {
      const docId = source.documentId || source.chunkId?.split('-')[0] || 'unknown';
      const docName = source.documentName || `Document ${docId}`;
      
      if (docRefs.has(docId)) {
        docRefs.get(docId)!.references++;
      } else {
        docRefs.set(docId, { id: docId, name: docName, references: 1 });
      }
    });
  });
  
  return Array.from(docRefs.values())
    .sort((a, b) => b.references - a.references)
    .slice(0, 10); // Top 10 documents
});

const maxReferences = computed(() => 
  Math.max(...documentHeatmap.value.map(d => d.references), 0)
);

function createNewSession() {
  const name = prompt('Conversation name:', 'New Conversation');
  if (name) {
    chatStore.createSession(name);
    // Select the new session
    setTimeout(() => {
      selectedSession.value = sessions.value[0];
    }, 0);
  }
}

function formatDate(date: string): string {
  const d = new Date(date);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  
  // Less than 24 hours
  if (diff < 24 * 60 * 60 * 1000) {
    if (diff < 60 * 60 * 1000) {
      const mins = Math.floor(diff / (60 * 1000));
      return mins < 1 ? 'Just now' : `${mins}m ago`;
    }
    const hours = Math.floor(diff / (60 * 60 * 1000));
    return `${hours}h ago`;
  }
  
  // Less than 7 days
  if (diff < 7 * 24 * 60 * 60 * 1000) {
    const days = Math.floor(diff / (24 * 60 * 60 * 1000));
    return `${days}d ago`;
  }
  
  return d.toLocaleDateString();
}

function formatTime(date: string): string {
  return new Date(date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function truncate(text: string, length: number): string {
  if (text.length <= length) return text;
  return text.slice(0, length) + '...';
}
</script>

<style scoped>
.memory-page {
  height: calc(100vh - 60px);
  display: flex;
  flex-direction: column;
}

.page-header {
  padding: 1rem 1.5rem;
  border-bottom: 1px solid var(--surface-border);
}

.page-title {
  font-size: 1.5rem;
  font-weight: 600;
  margin: 0;
}

.page-subtitle {
  margin: 0.25rem 0 0 0;
  color: var(--text-color-secondary);
  font-size: 0.875rem;
}

.memory-layout {
  display: flex;
  flex: 1;
  overflow: hidden;
}

.sessions-panel {
  width: 380px;
  border-right: 1px solid var(--surface-border);
  display: flex;
  flex-direction: column;
  background-color: var(--surface-ground);
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  border-bottom: 1px solid var(--surface-border);
  background-color: var(--surface-card);
}

.panel-header h3 {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}

.session-cell {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.empty-sessions {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 3rem 1rem;
  color: var(--text-color-secondary);
  text-align: center;
}

.empty-sessions i {
  font-size: 2rem;
  margin-bottom: 0.75rem;
  opacity: 0.5;
}

.details-panel {
  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.details-panel :deep(.p-tabview) {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.details-panel :deep(.p-tabview-panels) {
  flex: 1;
  overflow-y: auto;
  padding: 1.5rem;
}

.messages-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.session-message {
  padding: 1rem;
  background-color: var(--surface-ground);
  border-radius: 0.5rem;
  border: 1px solid var(--surface-border);
}

.session-message--assistant {
  background-color: var(--surface-card);
}

.message-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
}

.message-time {
  font-size: 0.75rem;
  color: var(--text-color-secondary);
}

.message-preview {
  margin: 0;
  color: var(--text-color);
  line-height: 1.5;
}

.message-sources-count {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  margin-top: 0.5rem;
  font-size: 0.75rem;
  color: var(--text-color-secondary);
}

.context-info {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.context-stats {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.context-stat {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.stat-label {
  font-size: 0.875rem;
  color: var(--text-color-secondary);
}

.stat-value {
  font-size: 1.25rem;
  font-weight: 600;
}

.context-messages {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.context-messages h4 {
  margin: 0 0 0.5rem 0;
  font-size: 0.875rem;
  color: var(--text-color-secondary);
}

.context-message-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem;
  background-color: var(--surface-ground);
  border-radius: 0.375rem;
}

.message-role {
  flex-shrink: 0;
}

.message-text {
  color: var(--text-color-secondary);
  font-size: 0.875rem;
}

.heatmap-container {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.heatmap-container h4 {
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-color-secondary);
}

.heatmap-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.heatmap-item {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.heatmap-bar-container {
  height: 8px;
  background-color: var(--surface-ground);
  border-radius: 4px;
  overflow: hidden;
}

.heatmap-bar {
  height: 100%;
  background-color: var(--primary-color);
  border-radius: 4px;
  transition: width 0.3s ease;
}

.heatmap-info {
  display: flex;
  justify-content: space-between;
  font-size: 0.875rem;
}

.doc-name {
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 70%;
}

.doc-count {
  color: var(--text-color-secondary);
  font-size: 0.75rem;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: var(--text-color-secondary);
  text-align: center;
  padding: 2rem;
}

.empty-icon {
  font-size: 4rem;
  margin-bottom: 1rem;
  opacity: 0.5;
}

.empty-tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 3rem;
  color: var(--text-color-secondary);
  text-align: center;
}

.empty-tab i {
  font-size: 2rem;
  margin-bottom: 0.75rem;
  opacity: 0.5;
}

.empty-tab .hint {
  font-size: 0.875rem;
  margin-top: 0.5rem;
}
</style>
