<template>
  <div class="logs-page">
    <div class="page-header">
      <h1 class="page-title">Processing Logs</h1>
      <div class="header-actions">
        <Button 
          :icon="isStreaming ? 'pi pi-pause' : 'pi pi-play'"
          :label="isStreaming ? 'Pause' : 'Resume'"
          @click="toggleStreaming"
        />
        <Button 
          icon="pi pi-download"
          label="Export"
          text
          @click="exportLogs"
        />
        <Button 
          icon="pi pi-trash"
          label="Clear"
          text
          severity="danger"
          @click="clearLogs"
        />
      </div>
    </div>
    
    <!-- Filters -->
    <div class="filters-bar">
      <Dropdown 
        v-model="levelFilter"
        :options="levelOptions"
        optionLabel="label"
        optionValue="value"
        placeholder="All levels"
        showClear
        class="filter-dropdown"
      />
      
      <Dropdown 
        v-model="moduleFilter"
        :options="moduleOptions"
        optionLabel="label"
        optionValue="value"
        placeholder="All modules"
        showClear
        class="filter-dropdown"
      />
      
      <span class="p-input-icon-left filter-search">
        <i class="pi pi-search"></i>
        <InputText 
          v-model="searchFilter"
          placeholder="Search logs..."
        />
      </span>
      
      <div class="auto-scroll-toggle">
        <Checkbox v-model="autoScroll" :binary="true" inputId="autoScroll" />
        <label for="autoScroll">Auto-scroll</label>
      </div>
    </div>
    
    <!-- Stats -->
    <div class="logs-stats">
      <div class="stat-item">
        <span class="stat-value">{{ filteredLogs.length }}</span>
        <span class="stat-label">Total</span>
      </div>
      <div class="stat-item stat-item--info">
        <span class="stat-value">{{ countByLevel('info') }}</span>
        <span class="stat-label">Info</span>
      </div>
      <div class="stat-item stat-item--warn">
        <span class="stat-value">{{ countByLevel('warn') }}</span>
        <span class="stat-label">Warnings</span>
      </div>
      <div class="stat-item stat-item--error">
        <span class="stat-value">{{ countByLevel('error') }}</span>
        <span class="stat-label">Errors</span>
      </div>
    </div>
    
    <!-- Terminal -->
    <div ref="terminalRef" class="terminal" @scroll="handleScroll">
      <div 
        v-for="log in filteredLogs" 
        :key="log.id"
        class="terminal-line"
        :class="`terminal-line--${log.level}`"
      >
        <span class="terminal-timestamp">{{ formatTime(log.timestamp) }}</span>
        <span class="terminal-level">{{ log.level.toUpperCase().padStart(5) }}</span>
        <span class="terminal-module">[{{ log.module }}]</span>
        <span class="terminal-message">{{ log.message }}</span>
      </div>
      
      <div v-if="filteredLogs.length === 0" class="terminal-empty">
        No logs to display
      </div>
    </div>
    
    <!-- Live indicator -->
    <div v-if="isStreaming" class="live-indicator">
      <span class="live-dot"></span>
      <span>Live</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue';
import Button from 'primevue/button';
import Dropdown from 'primevue/dropdown';
import InputText from 'primevue/inputtext';
import Checkbox from 'primevue/checkbox';
import { logsApi } from '@/services/api';
import type { LogEntry } from '@/types';

// State
const logs = ref<LogEntry[]>([]);
const isStreaming = ref(true);
const levelFilter = ref<string | null>(null);
const moduleFilter = ref<string | null>(null);
const searchFilter = ref('');
const autoScroll = ref(true);
const terminalRef = ref<HTMLElement>();
let unsubscribe: (() => void) | null = null;

const levelOptions = [
  { label: 'Trace', value: 'trace' },
  { label: 'Debug', value: 'debug' },
  { label: 'Info', value: 'info' },
  { label: 'Warn', value: 'warn' },
  { label: 'Error', value: 'error' },
  { label: 'Fatal', value: 'fatal' },
];

const moduleOptions = [
  { label: 'Ingestion', value: 'IngestionService' },
  { label: 'Query', value: 'QueryEngine' },
  { label: 'Storage', value: 'StorageService' },
  { label: 'LLM', value: 'LLMService' },
  { label: 'Parser', value: 'Parser' },
  { label: 'Embedder', value: 'EmbedderService' },
];

// Filtered logs
const filteredLogs = computed(() => {
  return logs.value.filter(log => {
    const matchesLevel = !levelFilter.value || log.level === levelFilter.value;
    const matchesModule = !moduleFilter.value || log.module === moduleFilter.value;
    const matchesSearch = !searchFilter.value || 
      log.message.toLowerCase().includes(searchFilter.value.toLowerCase()) ||
      log.module.toLowerCase().includes(searchFilter.value.toLowerCase());
    return matchesLevel && matchesModule && matchesSearch;
  });
});

function countByLevel(level: string): number {
  return logs.value.filter(log => log.level === level).length;
}

function formatTime(timestamp: string): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function handleScroll() {
  if (!terminalRef.value) return;
  
  const { scrollTop, scrollHeight, clientHeight } = terminalRef.value;
  const isAtBottom = scrollHeight - scrollTop - clientHeight < 50;
  autoScroll.value = isAtBottom;
}

function scrollToBottom() {
  if (autoScroll.value && terminalRef.value) {
    nextTick(() => {
      terminalRef.value!.scrollTop = terminalRef.value!.scrollHeight;
    });
  }
}

function toggleStreaming() {
  isStreaming.value = !isStreaming.value;
  if (isStreaming.value) {
    startStreaming();
  } else if (unsubscribe) {
    unsubscribe();
    unsubscribe = null;
  }
}

function startStreaming() {
  if (unsubscribe) return;
  
  unsubscribe = logsApi.subscribe((log) => {
    logs.value.push(log);
    
    // Keep only last 1000 logs
    if (logs.value.length > 1000) {
      logs.value = logs.value.slice(-1000);
    }
    
    scrollToBottom();
  });
}

function exportLogs() {
  const blob = new Blob(
    [JSON.stringify(filteredLogs.value, null, 2)],
    { type: 'application/json' }
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `logs-${new Date().toISOString()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function clearLogs() {
  logs.value = [];
}

// Lifecycle
onMounted(async () => {
  // Load initial logs
  const initialLogs = await logsApi.getRecent(100);
  logs.value = initialLogs;
  
  // Start streaming
  startStreaming();
});

onUnmounted(() => {
  if (unsubscribe) {
    unsubscribe();
  }
});
</script>

<style scoped>
.logs-page {
  display: flex;
  flex-direction: column;
  height: calc(100vh - 60px);
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  border-bottom: 1px solid var(--surface-border);
}

.page-title {
  font-size: 1.5rem;
  font-weight: 600;
  margin: 0;
}

.header-actions {
  display: flex;
  gap: 0.5rem;
}

.filters-bar {
  display: flex;
  gap: 1rem;
  padding: 1rem;
  border-bottom: 1px solid var(--surface-border);
  align-items: center;
  flex-wrap: wrap;
}

.filter-dropdown {
  min-width: 150px;
}

.filter-search {
  flex: 1;
  min-width: 200px;
}

.auto-scroll-toggle {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
}

.logs-stats {
  display: flex;
  gap: 2rem;
  padding: 0.75rem 1rem;
  background-color: var(--surface-ground);
  border-bottom: 1px solid var(--surface-border);
}

.stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.stat-value {
  font-size: 1.25rem;
  font-weight: 600;
}

.stat-label {
  font-size: 0.75rem;
  color: var(--text-color-secondary);
  text-transform: uppercase;
}

.stat-item--info .stat-value { color: var(--blue-500); }
.stat-item--warn .stat-value { color: var(--orange-500); }
.stat-item--error .stat-value { color: var(--red-500); }

.terminal {
  flex: 1;
  background-color: var(--surface-900);
  color: var(--surface-0);
  font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
  font-size: 0.875rem;
  line-height: 1.6;
  padding: 1rem;
  overflow-y: auto;
  overflow-x: auto;
}

.terminal-line {
  display: flex;
  gap: 0.75rem;
  padding: 0.25rem 0;
  white-space: nowrap;
}

.terminal-timestamp {
  color: var(--surface-400);
  flex-shrink: 0;
}

.terminal-level {
  flex-shrink: 0;
  font-weight: 600;
}

.terminal-module {
  color: var(--surface-400);
  flex-shrink: 0;
}

.terminal-message {
  white-space: pre-wrap;
  word-break: break-word;
}

.terminal-line--trace { opacity: 0.6; }
.terminal-line--debug { color: var(--surface-300); }
.terminal-line--info { color: var(--blue-400); }
.terminal-line--warn { color: var(--orange-400); }
.terminal-line--error { color: var(--red-400); }
.terminal-line--fatal { 
  color: var(--red-400); 
  font-weight: bold;
  background-color: rgba(239, 68, 68, 0.1);
}

.terminal-empty {
  text-align: center;
  padding: 2rem;
  color: var(--surface-400);
}

.live-indicator {
  position: fixed;
  bottom: 1rem;
  right: 1rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background-color: var(--surface-card);
  border: 1px solid var(--surface-border);
  border-radius: 2rem;
  font-size: 0.875rem;
  font-weight: 500;
}

.live-dot {
  width: 8px;
  height: 8px;
  background-color: var(--green-500);
  border-radius: 50%;
  animation: pulse 2s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}
</style>
