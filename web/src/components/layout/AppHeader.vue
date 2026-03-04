<template>
  <header class="app-header">
    <div class="header-left">
      <Button
        icon="pi pi-bars"
        text
        rounded
        @click="$emit('toggle-sidebar')"
        class="menu-btn"
      />
      <router-link to="/" class="logo">
        <i class="pi pi-database"></i>
        <span>RoboRAG</span>
      </router-link>
    </div>
    
    <div class="header-right">
      <Button
        icon="pi pi-chart-bar"
        text
        rounded
        @click="$router.push('/eval')"
        v-tooltip="'Model Evaluation'"
      />
      
      <Button
        :icon="isDark ? 'pi pi-sun' : 'pi pi-moon'"
        text
        rounded
        @click="toggleTheme"
        v-tooltip="isDark ? 'Light mode' : 'Dark mode'"
      />
      
      <Button
        icon="pi pi-cog"
        text
        rounded
        @click="openSettings"
        v-tooltip="'Settings'"
      />
      
      <Button
        icon="pi pi-user"
        text
        rounded
        v-tooltip="'Profile'"
      />
    </div>
    
    <!-- Settings Dialog -->
    <Dialog 
      v-model:visible="showSettings" 
      header="⚙️ Settings" 
      modal
      :style="{ width: '500px' }"
      :closable="true"
      :dismissableMask="true"
      class="settings-dialog"
    >
      <div class="settings-content">
        <!-- API Configuration -->
        <div class="settings-section">
          <h4 class="section-title">
            <i class="pi pi-server"></i>
            API Configuration
          </h4>
          
          <div class="setting-item">
            <label>API Base URL</label>
            <div class="flex gap-2">
              <InputText 
                v-model="settings.apiUrl" 
                placeholder="http://localhost:3456/api"
                class="w-full"
              />
              <Button 
                icon="pi pi-refresh" 
                text
                @click="settings.apiUrl = defaultSettings.apiUrl"
                v-tooltip="'Reset to default'"
              />
            </div>
            <small class="help-text">The base URL for the RoboRAG API server</small>
          </div>
        </div>

        <!-- LLM Configuration -->
        <div class="settings-section">
          <h4 class="section-title">
            <i class="pi pi-bolt"></i>
            LLM Configuration
          </h4>
          
          <div class="setting-item">
            <label>Model Provider</label>
            <Select
              v-model="settings.provider"
              :options="providerOptions"
              optionLabel="label"
              optionValue="value"
              class="w-full"
            />
          </div>
          
          <div class="setting-item">
            <label>Model Name</label>
            <Select
              v-model="settings.model"
              :options="modelOptions"
              optionLabel="label"
              optionValue="value"
              class="w-full"
              :disabled="settings.provider !== 'deepseek'"
            />
            <small class="help-text" v-if="settings.provider !== 'deepseek'">
              Model selection is only available for DeepSeek provider
            </small>
          </div>
          
          <div class="setting-item">
            <label>Reasoning Mode</label>
            <ToggleButton 
              v-model="settings.reasoning"
              onLabel="Enabled"
              offLabel="Disabled"
              onIcon="pi pi-check"
              offIcon="pi pi-times"
              class="reasoning-toggle"
            />
            <small class="help-text">
              Shows the AI's thinking process before the final answer
            </small>
          </div>
        </div>

        <!-- Embeddings Configuration -->
        <div class="settings-section">
          <h4 class="section-title">
            <i class="pi pi-database"></i>
            Embeddings Configuration
          </h4>
          
          <div class="setting-item">
            <label>Embedding Provider</label>
            <Select
              v-model="settings.embeddingProvider"
              :options="embeddingProviderOptions"
              optionLabel="label"
              optionValue="value"
              class="w-full"
            />
            <small class="help-text">
              Local (all-MiniLM) is free and runs on your machine. OpenAI/Mistral require API keys.
            </small>
          </div>
          
          <div v-if="settings.embeddingProvider !== 'local'" class="setting-item">
            <label>API Key</label>
            <Password 
              v-model="settings.embeddingApiKey" 
              :feedback="false"
              toggleMask
              class="w-full"
              placeholder="Enter your API key"
            />
            <small class="help-text">
              Your API key is stored locally and never sent to our servers
            </small>
          </div>
        </div>

        <!-- Appearance -->
        <div class="settings-section">
          <h4 class="section-title">
            <i class="pi pi-palette"></i>
            Appearance
          </h4>
          
          <div class="setting-item">
            <label>Theme</label>
            <Select
              v-model="settings.theme"
              :options="themeOptions"
              optionLabel="label"
              optionValue="value"
              class="w-full"
            />
          </div>
        </div>

        <!-- Example Project -->
        <div class="settings-section">
          <h4 class="section-title">
            <i class="pi pi-book"></i>
            Example Project
          </h4>
          
          <div class="setting-item">
            <p class="help-text mb-2">
              Load "El Arte de Vender" - a sample project with 3 documents about sales techniques.
            </p>
            <Button 
              label="Load Example Project" 
              icon="pi pi-download"
              @click="loadExampleProject"
              :loading="loadingExample"
              class="w-full"
            />
          </div>
        </div>
      </div>
      
      <template #footer>
        <div class="dialog-footer">
          <Button 
            label="Reset to Defaults" 
            text 
            severity="secondary"
            @click="resetSettings" 
            class="mr-auto"
          />
          <Button 
            label="Cancel" 
            text 
            @click="showSettings = false" 
          />
          <Button 
            label="Save Changes" 
            @click="saveSettings" 
            :loading="saving"
          />
        </div>
      </template>
    </Dialog>
  </header>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Select from 'primevue/select';
import InputText from 'primevue/inputtext';
import Password from 'primevue/password';
import ToggleButton from 'primevue/togglebutton';
import { useToast } from 'primevue/usetoast';
import { useQueryClient } from '@tanstack/vue-query';
import { useProjectStore } from '@/stores/projects';
import { settingsApi } from '@/services/api/settings';

// Vue 3.5+ defineProps destructuring - sidebarOpen prefixed with _ to indicate unused
const { sidebarOpen: _sidebarOpen } = defineProps<{
  sidebarOpen: boolean;
}>();

const emit = defineEmits<{
  'toggle-sidebar': [];
  'settings-changed': [settings: any];
}>();

const toast = useToast();
const queryClient = useQueryClient();
const projectStore = useProjectStore();

const showSettings = ref(false);
const isDark = ref(false);
const saving = ref(false);
const loadingExample = ref(false);

// Default settings
const defaultSettings = {
  apiUrl: 'http://localhost:3456/api',
  provider: 'deepseek',
  model: 'deepseek-chat',
  reasoning: false,
  theme: 'aura-light-blue',
  embeddingProvider: 'local', // 'local' | 'openai' | 'mistral'
  embeddingApiKey: '',
};

// Reactive settings object
const settings = reactive({ ...defaultSettings });

const themeOptions = [
  { label: '☀️ Light Blue', value: 'aura-light-blue' },
  { label: '🌙 Dark Blue', value: 'aura-dark-blue' },
  { label: '💜 Light Purple', value: 'aura-light-purple' },
  { label: '🔮 Dark Purple', value: 'aura-dark-purple' },
];

const providerOptions = [
  { label: '🧠 DeepSeek', value: 'deepseek' },
  { label: '🖥️ LM Studio (Local)', value: 'lmstudio' },
];

const modelOptions = computed(() => {
  if (settings.provider === 'deepseek') {
    return [
      { label: 'DeepSeek Chat (General)', value: 'deepseek-chat' },
      { label: 'DeepSeek Reasoner (Advanced)', value: 'deepseek-reasoner' },
    ];
  }
  return [];
});

const embeddingProviderOptions = [
  { label: '🏠 Local (all-MiniLM-L6-v2) - Free', value: 'local' },
  { label: '🌐 OpenAI (text-embedding-3-small)', value: 'openai' },
  { label: '⚡ Mistral (mistral-embed)', value: 'mistral' },
];

function openSettings() {
  // Load current settings from localStorage
  const saved = localStorage.getItem('roborag_settings');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      Object.assign(settings, parsed);
    } catch (e) {
      console.error('Failed to parse settings:', e);
    }
  }
  showSettings.value = true;
}

function toggleTheme() {
  isDark.value = !isDark.value;
  document.documentElement.classList.toggle('dark-mode', isDark.value);
  document.documentElement.classList.toggle('dark', isDark.value);
}

async function saveSettings() {
  saving.value = true;
  
  try {
    // Save to localStorage
    localStorage.setItem('roborag_settings', JSON.stringify(settings));
    
    // Sync with backend
    try {
      await settingsApi.syncSettings({
        apiUrl: settings.apiUrl,
        provider: settings.provider,
        model: settings.model,
        reasoning: settings.reasoning,
        theme: settings.theme,
        embeddingProvider: settings.embeddingProvider,
        embeddingApiKey: settings.embeddingApiKey,
      });
    } catch (syncError) {
      console.warn('Failed to sync settings with backend:', syncError);
      // Continue anyway, local settings are saved
    }
    
    // Apply dark mode based on theme selection
    isDark.value = settings.theme.includes('dark');
    document.documentElement.classList.toggle('dark-mode', isDark.value);
    document.documentElement.classList.toggle('dark', isDark.value);
    
    // Notify parent component
    emit('settings-changed', { ...settings });
    
    toast.add({
      severity: 'success',
      summary: 'Settings Saved',
      detail: 'Your preferences have been updated',
      life: 3000,
    });
    
    showSettings.value = false;
  } catch (error) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: 'Failed to save settings',
      life: 3000,
    });
  } finally {
    saving.value = false;
  }
}

function resetSettings() {
  Object.assign(settings, defaultSettings);
  toast.add({
    severity: 'info',
    summary: 'Settings Reset',
    detail: 'Default values restored. Click Save to apply.',
    life: 3000,
  });
}

async function loadExampleProject() {
  loadingExample.value = true;
  
  try {
    // First check if API is reachable
    const healthCheck = await fetch(`${settings.apiUrl.replace('/api', '')}/health`, {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    }).catch(() => null);
    
    if (!healthCheck || !healthCheck.ok) {
      throw new Error(
        `Cannot connect to API at ${settings.apiUrl}. ` +
        `Please check:\n` +
        `1. API server is running (bun start.ts api)\n` +
        `2. API URL is correct in settings\n` +
        `3. Default URL: http://localhost:3456/api`
      );
    }
    
    const response = await fetch(`${settings.apiUrl}/projects/load-example`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(30000)
    });
    
    const data = await response.json();
    
    if (response.ok) {
      toast.add({
        severity: 'success',
        summary: 'Example Project Loaded',
        detail: `${data.project.name} with ${data.documents?.length || 0} documents`,
        life: 3000,
      });
      
      // Invalidate projects cache to refresh the list
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      
      // Select the newly created project
      if (data.project?.id) {
        projectStore.setCurrentProject(data.project.id);
      }
      
      showSettings.value = false;
      
      // Redirect to projects page to see the loaded project
      setTimeout(() => {
        window.location.href = '/projects';
      }, 500);
    } else {
      throw new Error(data.error || 'Failed to load example');
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Failed to load example project';
    toast.add({
      severity: 'error',
      summary: 'Network Error',
      detail: errorMessage,
      life: 5000,
    });
  } finally {
    loadingExample.value = false;
  }
}

onMounted(() => {
  // Check for saved theme preference
  const saved = localStorage.getItem('roborag_settings');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      isDark.value = parsed.theme?.includes('dark') || false;
      if (isDark.value) {
        document.documentElement.classList.add('dark');
      }
    } catch (e) {
      console.error('Failed to parse settings:', e);
    }
  }
});
</script>

<style scoped>
.app-header {
  height: 60px;
  background-color: var(--surface-card);
  border-bottom: 1px solid var(--surface-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 1rem;
  flex-shrink: 0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.logo {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--text-color);
  text-decoration: none;
  font-size: 1.25rem;
  font-weight: 600;
}

.logo i {
  color: var(--primary-color);
  font-size: 1.5rem;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

/* Settings Dialog Styles */
.settings-content {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  padding: 0.5rem 0;
}

.settings-section {
  background: var(--surface-ground);
  border-radius: 0.75rem;
  padding: 1.25rem;
  border: 1px solid var(--surface-border);
}

.section-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-color);
  margin: 0 0 1rem 0;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--surface-border);
  text-transform: uppercase;
  letter-spacing: 0.025em;
}

.section-title i {
  color: var(--primary-color);
}

.setting-item {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.setting-item:last-child {
  margin-bottom: 0;
}

.setting-item label {
  font-weight: 500;
  font-size: 0.875rem;
  color: var(--text-color);
}

.setting-item .help-text {
  color: var(--text-color-secondary);
  font-size: 0.75rem;
  line-height: 1.4;
}

.dialog-footer {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
}

:deep(.p-dialog-content) {
  padding: 1.5rem !important;
}

:deep(.p-dialog-footer) {
  padding: 1rem 1.5rem !important;
  border-top: 1px solid var(--surface-border);
}

:deep(.p-dialog-header) {
  padding: 1.25rem 1.5rem !important;
  border-bottom: 1px solid var(--surface-border);
}

.w-full {
  width: 100%;
}

.flex {
  display: flex;
}

.items-center {
  align-items: center;
}

.gap-2 {
  gap: 0.5rem;
}

.mr-auto {
  margin-right: auto;
}

.reasoning-toggle {
  width: 120px;
}
</style>
