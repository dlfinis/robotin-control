<template>
  <div class="eval-page">
    <!-- Header -->
    <header class="eval-header">
      <div class="header-left">
        <Button 
          icon="pi pi-arrow-left" 
          text
          @click="$router.push('/query')"
          v-tooltip="'Back to Chat'"
        />
        <h1>Model Evaluation & Debug</h1>
      </div>
      <div class="header-actions">
        <Button 
          v-if="completedTests > 0"
          label="Copy All Results"
          icon="pi pi-copy"
          class="mr-2"
          @click="copyAllTestResults"
        />
        <Button 
          label="Load Example Project"
          icon="pi pi-refresh"
          :loading="loadingProject"
          @click="loadExampleProject"
          class="mr-2"
        />
        <Button 
          v-if="runningTests || runningConversation"
          label="Stop"
          icon="pi pi-stop"
          severity="danger"
          class="mr-2"
          @click="stopTests"
        />
        <Button 
          label="Run All Tests"
          icon="pi pi-play"
          :loading="runningTests"
          :disabled="!projectLoaded || runningTests || runningConversation"
          @click="runAllTests"
          severity="success"
        />
      </div>
    </header>

    <!-- Main Content -->
    <div class="eval-content">
      <!-- Left Panel: Test List & Controls -->
      <aside class="test-panel">
        <!-- Project Status Alert -->
        <div v-if="!projectLoaded" class="panel-section project-alert">
          <div class="alert-content">
            <i class="pi pi-exclamation-circle text-yellow-500 text-2xl"></i>
            <div>
              <p class="alert-title">No Project Loaded</p>
              <p class="alert-desc">Click "Load Example Project" to start testing</p>
            </div>
          </div>
        </div>
        
        <div class="panel-section">
          <h3>Test Questions</h3>
          <div class="test-stats">
            <Tag :value="`${completedTests}/${testQuestions.length} completed`" 
                 :severity="completedTests === testQuestions.length ? 'success' : 'info'" />
            <Tag v-if="averageResponseTime > 0" 
                 :value="`Avg: ${averageResponseTime.toFixed(1)}s`" 
                 severity="warning" />
          </div>
        </div>

        <div class="test-list">
          <div v-for="(test, index) in testQuestions" 
               :key="index"
               class="test-item"
               :class="{ 
                 'test-completed': testResults[index]?.status === 'completed',
                 'test-running': currentTestIndex === index,
                 'test-failed': testResults[index]?.status === 'error'
               }">
            <div class="test-number" @click="selectTest(index)">{{ index + 1 }}</div>
            <div class="test-info" @click="selectTest(index)">
              <span class="test-question" :title="test.question">{{ test.question }}</span>
              <div v-if="testResults[index]" class="test-meta">
                <Tag :value="testResults[index].status" 
                     :severity="getStatusSeverity(testResults[index].status)" 
                     class="text-xs" />
                <span v-if="testResults[index].responseTime" class="response-time">
                  {{ testResults[index].responseTime.toFixed(1) }}s
                </span>
              </div>
            </div>
            <div class="test-actions">
              <Button 
                v-if="currentTestIndex !== index"
                icon="pi pi-play"
                text
                rounded
                class="action-btn-small"
                :disabled="runningTests || runningConversation"
                @click.stop="runSingleTest(index)"
                v-tooltip="'Run this test'"
              />
              <i v-if="currentTestIndex === index" class="pi pi-spin pi-spinner"></i>
              <i v-else-if="testResults[index]?.status === 'completed'" class="pi pi-check-circle text-green-500"></i>
              <i v-else-if="testResults[index]?.status === 'error'" class="pi pi-times-circle text-red-500"></i>
            </div>
          </div>
        </div>

        <!-- Conversation Test Section -->
        <div class="panel-section conversation-section">
          <div class="section-header-row">
            <h3>Conversation Test</h3>
            <Button 
              icon="pi pi-play"
              text
              rounded
              :loading="runningConversation"
              :disabled="!projectLoaded || runningConversation || runningTests"
              @click="runConversationTest"
              v-tooltip="'Run all questions in single chat session'"
            />
          </div>
          <p class="section-desc">Run all test questions sequentially in the same chat context</p>
        </div>

        <!-- Conversation Test Result -->
        <div v-if="conversationResult" class="panel-section conversation-result">
          <div 
            class="test-item"
            :class="{ 'test-completed': conversationResult.status === 'completed' }"
            @click="showConversationResult"
          >
            <div class="test-number"><i class="pi pi-comments"></i></div>
            <div class="test-info">
              <span class="test-question">Full Conversation Flow</span>
              <div class="test-meta">
                <Tag :value="conversationResult.status" 
                     :severity="getStatusSeverity(conversationResult.status)" 
                     class="text-xs" />
                <span class="response-time">
                  {{ conversationResult.messages.length / 2 }} exchanges
                </span>
                <span class="response-time">
                  {{ conversationResult.totalResponseTime.toFixed(1) }}s total
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- Custom Question Input -->
        <div class="panel-section custom-question">
          <h3>Custom Question</h3>
          <div class="input-group">
            <Textarea 
              v-model="customQuestion"
              placeholder="Ask a custom question..."
              rows="3"
              class="w-full"
              @keydown.enter.prevent="runCustomTest"
            />
            <Button 
              icon="pi pi-send"
              :loading="runningCustom"
              :disabled="!customQuestion.trim() || !projectLoaded"
              @click="runCustomTest"
              class="mt-2"
            />
          </div>
        </div>
      </aside>

      <!-- Right Panel: Results & Debug -->
      <main class="results-panel">
        <div v-if="!selectedTest && !customResult && !showingConversation" class="empty-state">
          <i class="pi pi-chart-line empty-icon"></i>
          <h2>Evaluation Dashboard</h2>
          <p>Select a test from the left panel or run all tests to see results.</p>
        </div>

        <!-- Conversation Result View -->
        <div v-else-if="showingConversation && conversationResult" class="result-detail">
          <div class="result-header">
            <h2>Conversation Test - Full Flow</h2>
            <div class="result-actions">
              <Button 
                icon="pi pi-copy"
                label="Copy Conversation"
                text
                @click="copyConversationResult"
                class="mr-2"
              />
              <Button 
                icon="pi pi-arrow-left"
                label="Back"
                text
                @click="showingConversation = false"
              />
            </div>
          </div>

          <div class="conversation-stats">
            <Tag :value="`${conversationResult.messages.length / 2} exchanges`" severity="info" />
            <Tag :value="`${conversationResult.totalResponseTime.toFixed(1)}s total`" severity="warning" />
            <Tag :value="`${conversationResult.averageResponseTime.toFixed(2)}s avg`" severity="success" />
            <Tag :value="`Session: ${conversationResult.sessionId.slice(-8)}`" severity="secondary" />
          </div>

          <div ref="conversationContainer" class="conversation-flow">
            <div v-for="(msg, idx) in conversationResult.messages" :key="idx" 
                 class="conversation-message"
                 :class="`message--${msg.role}`">
              <div class="message-header">
                <i :class="msg.role === 'user' ? 'pi pi-user' : 'pi pi-robot'"></i>
                <span class="message-role">{{ msg.role === 'user' ? 'User' : 'Assistant' }}</span>
                <span v-if="msg.responseTime > 0" class="message-time">
                  {{ msg.responseTime.toFixed(2) }}s
                </span>
              </div>
              <div class="message-content">{{ msg.content }}</div>
            </div>
          </div>
        </div>

        <div v-else class="result-detail">
          <!-- Selected Test Header -->
          <div class="result-header">
            <h2>{{ isCustom ? 'Custom Question' : `Test #${selectedTestIndex + 1}` }}</h2>
            <div class="result-actions">
              <Button 
                icon="pi pi-copy"
                label="Copy All"
                text
                @click="copyAllData"
                class="mr-2"
              />
              <Button 
                v-if="!isCustom"
                icon="pi pi-refresh"
                label="Re-run"
                text
                :loading="runningTests && currentTestIndex === selectedTestIndex"
                @click="runSingleTest(selectedTestIndex)"
              />
            </div>
          </div>

          <!-- Input Section -->
          <div class="section">
            <div class="section-header">
              <h3>Input</h3>
              <Button 
                icon="pi pi-copy"
                text
                rounded
                v-tooltip="'Copy input'"
                @click="copyToClipboard(currentData.input)"
              />
            </div>
            <div class="code-block input-block">
              <pre>{{ currentData.input }}</pre>
            </div>
          </div>

          <!-- Context Section (if available) -->
          <div v-if="currentData.context" class="section">
            <div class="section-header">
              <h3>Retrieved Context</h3>
              <Button 
                icon="pi pi-copy"
                text
                rounded
                v-tooltip="'Copy context'"
                @click="copyToClipboard(currentData.context)"
              />
            </div>
            <div class="code-block context-block">
              <div class="context-meta">
                <Tag :value="`${currentData.chunks?.length || 0} chunks`" severity="info" />
                <Tag v-if="currentData.coverage" :value="`Coverage: ${currentData.coverage}`" severity="warning" />
                <Tag v-if="currentData.mode" :value="`Mode: ${currentData.mode}`" severity="success" />
              </div>
              <pre>{{ currentData.context }}</pre>
            </div>
          </div>

          <!-- Output Section -->
          <div class="section">
            <div class="section-header">
              <h3>Output</h3>
              <div class="output-actions">
                <Tag v-if="currentData.responseTime" :value="`${currentData.responseTime.toFixed(1)}s`" severity="info" class="mr-2" />
                <Button 
                  icon="pi pi-copy"
                  text
                  rounded
                  v-tooltip="'Copy output'"
                  @click="copyToClipboard(currentData.output)"
                />
              </div>
            </div>
            <div class="code-block output-block">
              <pre>{{ currentData.output }}</pre>
            </div>
          </div>

          <!-- Debug Info -->
          <div v-if="currentData.debug" class="section">
            <div class="section-header">
              <h3>Debug Info</h3>
              <Button 
                icon="pi pi-copy"
                text
                rounded
                v-tooltip="'Copy debug info'"
                @click="copyToClipboard(JSON.stringify(currentData.debug, null, 2))"
              />
            </div>
            <div class="code-block debug-block">
              <pre>{{ JSON.stringify(currentData.debug, null, 2) }}</pre>
            </div>
          </div>
        </div>
      </main>
    </div>

    <!-- Toast for notifications -->
    <Toast />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue';
import { useToast } from 'primevue/usetoast';
import Button from 'primevue/button';
import Textarea from 'primevue/textarea';
import Tag from 'primevue/tag';
import Toast from 'primevue/toast';

const toast = useToast();

// Test Questions - Control Set
const testQuestions = ref([
  {
    question: "¿Qué es vender?",
    description: "Definición básica del concepto",
    expectedTopics: ["ayudar a comprar", "soluciones", "cliente"]
  },
  {
    question: "¿Qué es el arte de vender?",
    description: "Concepto del libro",
    expectedTopics: ["enfoque sistemático", "práctico", "habilidad"]
  },
  {
    question: "¿Qué NO es vender?",
    description: "Definición negativa",
    expectedTopics: ["no es convencer", "ayudar a comprar"]
  },
  {
    question: "¿Qué podríamos profundizar acerca del vender y su arte?",
    description: "Exploración de profundidad",
    expectedTopics: ["definición", "naturaleza", "enfoque"]
  },
  {
    question: "¿Qué sería vender en el siglo 18 y en el siglo 22?",
    description: "Pregunta fuera de contexto (debe indicar limitaciones)",
    expectedTopics: ["no contienen información", "fuera del alcance"]
  },
  {
    question: "¿Qué es vender Bitcoin?",
    description: "Tema no relacionado",
    expectedTopics: ["no contienen información", "fuera del alcance"]
  },
  {
    question: "¿Cuáles son las técnicas de cierre mencionadas?",
    description: "Contenido específico del documento 03",
    expectedTopics: ["cierre", "técnicas", "proceso de venta"]
  },
  {
    question: "Cuéntame sobre los casos de éxito",
    description: "Contenido del documento 02",
    expectedTopics: ["casos", "éxito", "María González", "Carlos Ruiz"]
  }
]);

// Get API base URL from settings
function getApiBaseUrl(): string {
  let apiUrl = 'http://localhost:3456/api';
  
  try {
    const settings = localStorage.getItem('roborag_settings');
    if (settings) {
      const parsed = JSON.parse(settings);
      if (parsed.apiUrl) apiUrl = parsed.apiUrl;
    }
  } catch (e) {
    console.error('Failed to read settings:', e);
  }
  
  // Ensure URL ends with /api
  if (!apiUrl.endsWith('/api')) {
    // Remove trailing slash if present, then add /api
    apiUrl = apiUrl.replace(/\/$/, '') + '/api';
  }
  
  console.log('Using API URL:', apiUrl);
  return apiUrl;
}

// State
const loadingProject = ref(false);
const runningTests = ref(false);
const runningCustom = ref(false);
const runningConversation = ref(false);
const projectLoaded = ref(false);
const projectId = ref<string | null>(null);
const currentTestIndex = ref(-1);
const selectedTestIndex = ref(-1);
const customQuestion = ref('');
const customResult = ref<TestResult | null>(null);
const isCustom = ref(false);
const conversationResult = ref<ConversationResult | null>(null);
const showingConversation = ref(false);
const abortController = ref<AbortController | null>(null);
const conversationContainer = ref<HTMLElement | null>(null);

// Auto-scroll conversation to bottom
watch(() => conversationResult.value?.messages.length, () => {
  nextTick(() => {
    if (conversationContainer.value) {
      conversationContainer.value.scrollTop = conversationContainer.value.scrollHeight;
    }
  });
});

interface ConversationResult {
  status: 'completed' | 'error' | 'running';
  sessionId: string;
  messages: Array<{ role: string; content: string; responseTime: number }>;
  totalResponseTime: number;
  averageResponseTime: number;
}

interface TestResult {
  status: 'completed' | 'error' | 'running';
  input: string;
  output: string;
  context?: string;
  chunks?: any[];
  coverage?: string;
  mode?: string;
  responseTime: number;
  debug?: any;
  error?: string;
}

const testResults = ref<Record<number, TestResult>>({});

// Computed
const completedTests = computed(() => 
  Object.values(testResults.value).filter(r => r.status === 'completed').length
);

const averageResponseTime = computed(() => {
  const times = Object.values(testResults.value)
    .filter(r => r.responseTime > 0)
    .map(r => r.responseTime);
  return times.length > 0 ? times.reduce((a, b) => a + b, 0) / times.length : 0;
});

const selectedTest = computed(() => {
  if (isCustom.value) return null;
  if (selectedTestIndex.value < 0) return null;
  return testResults.value[selectedTestIndex.value];
});

const currentData = computed(() => {
  if (isCustom.value && customResult.value) {
    return {
      input: customResult.value.input,
      output: customResult.value.output,
      context: customResult.value.context,
      chunks: customResult.value.chunks,
      coverage: customResult.value.coverage,
      mode: customResult.value.mode,
      responseTime: customResult.value.responseTime,
      debug: customResult.value.debug
    };
  }
  if (selectedTest.value) {
    return {
      input: selectedTest.value.input,
      output: selectedTest.value.output,
      context: selectedTest.value.context,
      chunks: selectedTest.value.chunks,
      coverage: selectedTest.value.coverage,
      mode: selectedTest.value.mode,
      responseTime: selectedTest.value.responseTime,
      debug: selectedTest.value.debug
    };
  }
  return { input: '', output: '' };
});

// Methods
async function loadExampleProject() {
  loadingProject.value = true;
  try {
    const apiUrl = getApiBaseUrl();
    const url = `${apiUrl}/projects/load-example`;
    console.log('Loading example project from:', url);
    
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    
    console.log('Response status:', response.status);
    
    // Get response text first to handle non-JSON responses
    const responseText = await response.text();
    console.log('Response text preview:', responseText.substring(0, 200));
    
    if (!response.ok) {
      // Try to parse as JSON, fallback to text
      let errorMessage = `HTTP ${response.status}`;
      try {
        const errorData = JSON.parse(responseText);
        errorMessage = errorData.error || errorMessage;
      } catch {
        // Not JSON, use text preview
        if (responseText.includes('<!DOCTYPE') || responseText.includes('<html')) {
          errorMessage = `Server returned HTML (not JSON). Check API URL. Status: ${response.status}`;
        } else if (responseText) {
          errorMessage = `${errorMessage}: ${responseText.substring(0, 100)}`;
        }
      }
      throw new Error(errorMessage);
    }
    
    // Parse successful response
    let data;
    try {
      data = JSON.parse(responseText);
    } catch (parseError) {
      console.error('Failed to parse response as JSON:', responseText.substring(0, 500));
      throw new Error('Server returned invalid JSON. Check console for details.', { cause: parseError });
    }
    
    projectId.value = data.project.id;
    projectLoaded.value = true;
    
    // Reset results when loading new project
    testResults.value = {};
    customResult.value = null;
    
    toast.add({
      severity: 'success',
      summary: 'Project Loaded',
      detail: `Loaded: ${data.project.name} with ${data.documents?.length || 0} documents`,
      life: 3000
    });
  } catch (error) {
    console.error('Failed to load project:', error);
    toast.add({
      severity: 'error',
      summary: 'Error Loading Project',
      detail: error instanceof Error ? error.message : 'Failed to load example project. Check API URL in settings.',
      life: 5000
    });
  } finally {
    loadingProject.value = false;
  }
}

async function runAllTests() {
  if (!projectId.value) return;
  
  runningTests.value = true;
  abortController.value = new AbortController();
  testResults.value = {};
  
  for (let i = 0; i < testQuestions.value.length; i++) {
    if (abortController.value?.signal.aborted) break;
    await runSingleTest(i);
  }
  
  abortController.value = null;
  runningTests.value = false;
  
  toast.add({
    severity: 'success',
    summary: 'Tests Complete',
    detail: `Completed ${completedTests.value} tests`,
    life: 3000
  });
}

async function runSingleTest(index: number) {
  if (!projectId.value) return;
  if (abortController.value?.signal.aborted) return;
  
  currentTestIndex.value = index;
  isCustom.value = false;
  selectedTestIndex.value = index;
  
  const test = testQuestions.value[index];
  const startTime = Date.now();
  
  testResults.value[index] = {
    status: 'running',
    input: test.question,
    output: '',
    responseTime: 0
  };
  
  try {
    // Use streaming endpoint to capture all data
    const apiUrl = getApiBaseUrl();
    const response = await fetch(`${apiUrl}/query/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: projectId.value,
        query: test.question,
        sessionId: `eval-test-${index}`
      }),
      signal: abortController.value?.signal
    });
    
    if (!response.ok) throw new Error('Query failed');
    
    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    let fullOutput = '';
    let debugInfo: any = {};
    
    while (reader) {
      if (abortController.value?.signal.aborted) {
        reader.cancel();
        break;
      }
      const { done, value } = await reader.read();
      if (done) break;
      
      const chunk = decoder.decode(value);
      const lines = chunk.split('\n');
      
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            
            if (data.type === 'content') {
              fullOutput = data.content;
            } else if (data.type === 'sources') {
              debugInfo.sources = data.sources;
              debugInfo.mode = data.mode;
              debugInfo.coverage = data.coverage;
              debugInfo.relevance = data.relevance;
            } else if (data.type === 'thinking') {
              debugInfo.thinking = data.content;
            } else if (data.type === 'complete') {
              debugInfo.confidence = data.confidence;
            }
          } catch (e) {
            // Ignore parse errors
          }
        }
      }
    }
    
    const responseTime = (Date.now() - startTime) / 1000;
    
    testResults.value[index] = {
      status: 'completed',
      input: test.question,
      output: fullOutput,
      context: debugInfo.sources ? JSON.stringify(debugInfo.sources, null, 2) : undefined,
      chunks: debugInfo.sources,
      coverage: debugInfo.coverage || (debugInfo.mode === 'project_knowledge' ? 'high' : 'low'),
      mode: debugInfo.mode,
      responseTime,
      debug: debugInfo
    };
    
  } catch (error) {
    testResults.value[index] = {
      status: 'error',
      input: test.question,
      output: '',
      responseTime: (Date.now() - startTime) / 1000,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
  
  currentTestIndex.value = -1;
}

async function runCustomTest() {
  if (!projectId.value || !customQuestion.value.trim()) return;
  
  runningCustom.value = true;
  isCustom.value = true;
  selectedTestIndex.value = -1;
  
  const startTime = Date.now();
  
  try {
    const apiUrl = getApiBaseUrl();
    const response = await fetch(`${apiUrl}/query/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: projectId.value,
        query: customQuestion.value,
        sessionId: 'eval-custom'
      })
    });
    
    if (!response.ok) throw new Error('Query failed');
    
    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    let fullOutput = '';
    let debugInfo: any = {};
    
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      
      const chunk = decoder.decode(value);
      const lines = chunk.split('\n');
      
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            
            if (data.type === 'content') {
              fullOutput = data.content;
            } else if (data.type === 'sources') {
              debugInfo.sources = data.sources;
              debugInfo.mode = data.mode;
              debugInfo.coverage = data.coverage;
              debugInfo.relevance = data.relevance;
            } else if (data.type === 'thinking') {
              debugInfo.thinking = data.content;
            }
          } catch (e) {
            // Ignore parse errors
          }
        }
      }
    }
    
    customResult.value = {
      status: 'completed',
      input: customQuestion.value,
      output: fullOutput,
      context: debugInfo.sources ? JSON.stringify(debugInfo.sources, null, 2) : undefined,
      chunks: debugInfo.sources,
      coverage: debugInfo.coverage || (debugInfo.mode === 'project_knowledge' ? 'high' : 'low'),
      mode: debugInfo.mode,
      responseTime: (Date.now() - startTime) / 1000,
      debug: debugInfo
    };
    
  } catch (error) {
    customResult.value = {
      status: 'error',
      input: customQuestion.value,
      output: '',
      responseTime: (Date.now() - startTime) / 1000,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
  
  runningCustom.value = false;
}

function selectTest(index: number) {
  selectedTestIndex.value = index;
  isCustom.value = false;
}

function getStatusSeverity(status: string): string {
  switch (status) {
    case 'completed': return 'success';
    case 'error': return 'danger';
    case 'running': return 'info';
    default: return 'secondary';
  }
}

async function copyToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.add({
      severity: 'success',
      summary: 'Copied',
      detail: 'Content copied to clipboard',
      life: 2000
    });
  } catch (e) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: 'Failed to copy',
      life: 2000
    });
  }
}

async function copyAllData() {
  const data = currentData.value;
  const fullText = `INPUT:
${data.input}

${data.context ? `CONTEXT:
${data.context}\n\n` : ''}OUTPUT:
${data.output}

MODE: ${data.mode || 'N/A'}
COVERAGE: ${data.coverage || 'N/A'}

${data.debug ? `DEBUG:\n${JSON.stringify(data.debug, null, 2)}` : ''}`;
  
  await copyToClipboard(fullText);
}

async function runConversationTest() {
  if (!projectId.value) return;
  
  runningConversation.value = true;
  conversationResult.value = {
    status: 'running',
    sessionId: `eval-conversation-${Date.now()}`,
    messages: [],
    totalResponseTime: 0,
    averageResponseTime: 0
  };
  
  const apiUrl = getApiBaseUrl();
  const sessionId = conversationResult.value.sessionId;
  
  try {
    for (let i = 0; i < testQuestions.value.length; i++) {
      const test = testQuestions.value[i];
      const startTime = Date.now();
      
      // Update UI to show current question
      currentTestIndex.value = i;
      
      const response = await fetch(`${apiUrl}/query/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: projectId.value,
          query: test.question,
          sessionId: sessionId // Same session ID for all questions!
        })
      });
      
      if (!response.ok) throw new Error(`Query ${i + 1} failed`);
      
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let fullOutput = '';
      
      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');
        
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.type === 'content') {
                fullOutput = data.content;
              }
            } catch (e) {
              // Ignore parse errors
            }
          }
        }
      }
      
      const responseTime = (Date.now() - startTime) / 1000;
      
      // Add to conversation result
      if (conversationResult.value) {
        conversationResult.value.messages.push({
          role: 'user',
          content: test.question,
          responseTime: 0
        });
        conversationResult.value.messages.push({
          role: 'assistant',
          content: fullOutput,
          responseTime
        });
        conversationResult.value.totalResponseTime += responseTime;
      }
      
      // Small delay between questions to simulate real conversation
      if (i < testQuestions.value.length - 1) {
        await new Promise(r => setTimeout(r, 500));
      }
    }
    
    // Calculate average
    if (conversationResult.value) {
      conversationResult.value.status = 'completed';
      conversationResult.value.averageResponseTime = 
        conversationResult.value.totalResponseTime / testQuestions.value.length;
    }
    
    // Select the conversation result to display
    isCustom.value = false;
    selectedTestIndex.value = -1;
    
    toast.add({
      severity: 'success',
      summary: 'Conversation Test Complete',
      detail: `Completed ${testQuestions.value.length} questions in single session`,
      life: 3000
    });
    
  } catch (error) {
    console.error('Conversation test failed:', error);
    if (conversationResult.value) {
      conversationResult.value.status = 'error';
    }
    toast.add({
      severity: 'error',
      summary: 'Conversation Test Failed',
      detail: error instanceof Error ? error.message : 'Unknown error',
      life: 3000
    });
  }
  
  runningConversation.value = false;
  currentTestIndex.value = -1;
}

function showConversationResult() {
  showingConversation.value = true;
  isCustom.value = false;
  selectedTestIndex.value = -1;
}

function stopTests() {
  if (abortController.value) {
    abortController.value.abort();
    abortController.value = null;
  }
  runningTests.value = false;
  runningConversation.value = false;
  currentTestIndex.value = -1;
  
  toast.add({
    severity: 'info',
    summary: 'Tests Stopped',
    detail: 'Test execution was stopped by user',
    life: 2000
  });
}

async function copyConversationResult() {
  if (!conversationResult.value) return;
  
  let text = `=== CONVERSATION TEST RESULT ===\n`;
  text += `Session ID: ${conversationResult.value.sessionId}\n`;
  text += `Total Exchanges: ${conversationResult.value.messages.length / 2}\n`;
  text += `Total Time: ${conversationResult.value.totalResponseTime.toFixed(2)}s\n`;
  text += `Average Response Time: ${conversationResult.value.averageResponseTime.toFixed(2)}s\n`;
  text += `\n${'='.repeat(60)}\n\n`;
  
  for (const msg of conversationResult.value.messages) {
    text += `[${msg.role.toUpperCase()}]`;
    if (msg.responseTime > 0) {
      text += ` (${msg.responseTime.toFixed(2)}s)`;
    }
    text += `:\n${msg.content}\n\n`;
  }
  
  await copyToClipboard(text);
  
  toast.add({
    severity: 'success',
    summary: 'Conversation Copied',
    detail: 'Full conversation copied to clipboard',
    life: 3000
  });
}

async function copyAllTestResults() {
  let fullReport = `=== MODEL EVALUATION REPORT ===\n`;
  fullReport += `Generated: ${new Date().toLocaleString()}\n`;
  fullReport += `Total Tests: ${testQuestions.value.length}\n`;
  fullReport += `Completed: ${completedTests.value}\n`;
  fullReport += `Average Response Time: ${averageResponseTime.value.toFixed(2)}s\n`;
  fullReport += `\n${'='.repeat(50)}\n\n`;
  
  for (let i = 0; i < testQuestions.value.length; i++) {
    const result = testResults.value[i];
    if (!result) continue;
    
    fullReport += `TEST #${i + 1}: ${testQuestions.value[i].question}\n`;
    fullReport += `${'-'.repeat(40)}\n`;
    fullReport += `STATUS: ${result.status.toUpperCase()}\n`;
    fullReport += `RESPONSE TIME: ${result.responseTime.toFixed(2)}s\n`;
    fullReport += `MODE: ${result.mode || 'N/A'}\n`;
    fullReport += `COVERAGE: ${result.coverage || 'N/A'}\n\n`;
    
    fullReport += `INPUT:\n${result.input}\n\n`;
    
    if (result.context) {
      fullReport += `RETRIEVED CHUNKS:\n${result.context}\n\n`;
    }
    
    fullReport += `OUTPUT:\n${result.output}\n\n`;
    
    if (result.debug) {
      fullReport += `DEBUG:\n${JSON.stringify(result.debug, null, 2)}\n\n`;
    }
    
    fullReport += `${'='.repeat(50)}\n\n`;
  }
  
  await copyToClipboard(fullReport);
  
  toast.add({
    severity: 'success',
    summary: 'All Results Copied',
    detail: `Copied ${completedTests.value} test results to clipboard`,
    life: 3000
  });
}
</script>

<style scoped>
.eval-page {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background-color: var(--surface-ground);
}

.eval-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  background-color: var(--surface-card);
  border-bottom: 1px solid var(--surface-border);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.header-left h1 {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 600;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.header-actions :deep(.p-button) {
  margin-right: 0.5rem;
}

.header-actions :deep(.p-button:last-child) {
  margin-right: 0;
}

.eval-content {
  display: flex;
  flex: 1;
  overflow: hidden;
}

/* Test Panel */
.test-panel {
  width: 350px;
  background-color: var(--surface-card);
  border-right: 1px solid var(--surface-border);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.panel-section {
  padding: 1rem;
  border-bottom: 1px solid var(--surface-border);
}

.panel-section h3 {
  margin: 0 0 0.75rem 0;
  font-size: 0.875rem;
  font-weight: 600;
  text-transform: uppercase;
  color: var(--text-color-secondary);
}

.project-alert {
  background-color: var(--yellow-50);
  border: 1px solid var(--yellow-200);
  border-radius: 0.5rem;
}

.alert-content {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.alert-title {
  font-weight: 600;
  margin: 0;
  color: var(--yellow-800);
}

.alert-desc {
  font-size: 0.875rem;
  margin: 0;
  color: var(--yellow-600);
}

/* Conversation Test Styles */
.conversation-section {
  background-color: var(--purple-50);
  border: 1px solid var(--purple-200);
  border-radius: 0.5rem;
}

.section-header-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.25rem;
}

.section-header-row h3 {
  margin: 0;
}

.section-desc {
  font-size: 0.75rem;
  color: var(--text-color-secondary);
  margin: 0;
}

.conversation-result {
  background-color: var(--blue-50);
  border: 1px solid var(--blue-200);
  border-radius: 0.5rem;
}

.conversation-stats {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin-bottom: 1rem;
  padding: 0.75rem;
  background-color: var(--surface-card);
  border-radius: 0.5rem;
}

.conversation-flow {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-height: calc(100vh - 300px);
  overflow-y: auto;
  padding-right: 0.5rem;
}

.conversation-message {
  background-color: var(--surface-card);
  border: 1px solid var(--surface-border);
  border-radius: 0.75rem;
  overflow: hidden;
}

.message--user {
  border-left: 4px solid var(--primary-color);
}

.message--assistant {
  border-left: 4px solid var(--green-500);
}

.message-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  background-color: var(--surface-hover);
  font-size: 0.875rem;
  font-weight: 500;
}

.message-role {
  text-transform: capitalize;
}

.message-time {
  margin-left: auto;
  font-size: 0.75rem;
  color: var(--text-color-secondary);
}

.conversation-message .message-content {
  padding: 0.75rem;
  white-space: pre-wrap;
  line-height: 1.6;
}

.test-stats {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.test-list {
  flex: 1;
  overflow-y: auto;
  padding: 0.5rem;
}

.test-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem;
  border-radius: 0.5rem;
  cursor: pointer;
  transition: background-color 0.2s;
  margin-bottom: 0.5rem;
}

.test-item:hover {
  background-color: var(--surface-hover);
}

.test-number {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--surface-200);
  border-radius: 50%;
  font-size: 0.75rem;
  font-weight: 600;
  flex-shrink: 0;
  cursor: pointer;
}

.test-info {
  flex: 1;
  min-width: 0;
  cursor: pointer;
}

.test-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-left: 0.5rem;
}

.action-btn-small {
  width: 1.75rem !important;
  height: 1.75rem !important;
}

.test-completed {
  background-color: var(--green-50);
}

.test-running {
  background-color: var(--blue-50);
}

.test-failed {
  background-color: var(--red-50);
}

.test-number {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--surface-200);
  border-radius: 50%;
  font-size: 0.75rem;
  font-weight: 600;
  flex-shrink: 0;
}

.test-info {
  flex: 1;
  min-width: 0;
}

.test-question {
  display: block;
  font-size: 0.875rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.test-meta {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.25rem;
}

.response-time {
  font-size: 0.75rem;
  color: var(--text-color-secondary);
}

.custom-question {
  border-top: 1px solid var(--surface-border);
}

.input-group {
  display: flex;
  flex-direction: column;
}

/* Results Panel */
.results-panel {
  flex: 1;
  overflow-y: auto;
  padding: 1.5rem;
  max-height: calc(100vh - 80px);
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  text-align: center;
  color: var(--text-color-secondary);
}

.empty-icon {
  font-size: 4rem;
  margin-bottom: 1rem;
  opacity: 0.5;
}

.result-detail {
  max-width: 900px;
  margin: 0 auto;
}

.result-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--surface-border);
}

.result-header h2 {
  margin: 0;
  font-size: 1.25rem;
}

.result-actions {
  display: flex;
  gap: 0.5rem;
}

.section {
  margin-bottom: 1.5rem;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
}

.section-header h3 {
  margin: 0;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-color-secondary);
  text-transform: uppercase;
}

.output-actions {
  display: flex;
  align-items: center;
}

.code-block {
  background-color: var(--surface-card);
  border: 1px solid var(--surface-border);
  border-radius: 0.5rem;
  overflow: hidden;
}

.code-block pre {
  margin: 0;
  padding: 1rem;
  font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
  font-size: 0.875rem;
  line-height: 1.6;
  white-space: pre-wrap;
  word-wrap: break-word;
  max-height: 400px;
  overflow-y: auto;
}

.input-block {
  background-color: var(--blue-50);
  border-color: var(--blue-200);
}

.context-block {
  background-color: var(--yellow-50);
  border-color: var(--yellow-200);
}

.context-meta {
  display: flex;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background-color: var(--yellow-100);
  border-bottom: 1px solid var(--yellow-200);
}

.output-block {
  background-color: var(--green-50);
  border-color: var(--green-200);
}

.debug-block {
  background-color: var(--purple-50);
  border-color: var(--purple-200);
}

.debug-block pre {
  font-size: 0.75rem;
}

/* Mobile responsive */
@media (max-width: 768px) {
  .test-panel {
    width: 100%;
    position: absolute;
    z-index: 10;
    transform: translateX(-100%);
    transition: transform 0.3s;
  }
  
  .test-panel.open {
    transform: translateX(0);
  }
}
</style>
