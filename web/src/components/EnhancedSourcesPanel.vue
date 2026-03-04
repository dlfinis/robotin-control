<template>
  <div class="enhanced-sources-panel">
    <!-- Header -->
    <div class="panel-header" @click="toggleExpanded">
      <div class="header-main">
        <i class="pi pi-bookmark"></i>
        <span class="header-title">Sources</span>
        <Tag :value="totalSourcesCount.toString()" severity="info" class="count-tag" />
        
        <!-- Source Type Indicators -->
        <div class="source-indicators">
          <span v-if="directSourcesList.length > 0" class="indicator direct" v-tooltip="`${directSourcesList.length} direct sources`">
            <i class="pi pi-file"></i>
            {{ directSourcesList.length }}
          </span>
          <span v-if="inferredSourcesList.length > 0" class="indicator inferred" v-tooltip="`${inferredSourcesList.length} inferred connections`">
            <i class="pi pi-share-alt"></i>
            {{ inferredSourcesList.length }}
          </span>
          <span v-if="knowledgeSourcesList.length > 0" class="indicator knowledge" v-tooltip="`${knowledgeSourcesList.length} knowledge graph`">
            <i class="pi pi-sitemap"></i>
            {{ knowledgeSourcesList.length }}
          </span>
        </div>
      </div>
      
      <div class="header-meta">
        <Tag 
          v-if="averageRelevance > 0"
          :value="`${Math.round(averageRelevance * 100)}% avg relevance`" 
          :severity="getRelevanceSeverity(averageRelevance)"
          class="relevance-tag"
        />
        <i :class="isExpanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="expand-icon"></i>
      </div>
    </div>

    <!-- Expanded Content -->
    <div v-show="isExpanded" class="panel-content">
      <!-- Tabs -->
      <div class="sources-tabs">
        <button
          v-for="tab in availableTabs"
          :key="tab.id"
          class="tab-button"
          :class="{ active: activeTab === tab.id }"
          @click="activeTab = tab.id"
        >
          <i :class="tab.icon"></i>
          <span>{{ tab.label }}</span>
          <Tag :value="tab.count.toString()" severity="secondary" class="tab-count" />
        </button>
      </div>

      <!-- Direct Sources Tab -->
      <div v-if="activeTab === 'direct'" class="tab-content">
        <div v-if="directSourcesList.length === 0" class="empty-tab">
          <i class="pi pi-inbox"></i>
          <p>No direct sources found</p>
        </div>
        <div v-else class="sources-list">
          <div
            v-for="(source, index) in directSourcesList"
            :key="source.id || index"
            class="source-item direct-source"
            :class="{ expanded: isSourceExpanded(source.id || index) }"
          >
            <div class="source-header" @click="toggleSource(source.id || index)">
              <div class="source-rank">{{ index + 1 }}</div>
              <div class="source-info">
                <span class="source-name">{{ source.name || source.documentName || 'Unknown' }}</span>
                <div class="source-meta">
                  <Tag :value="`${Math.round((source.relevance || 0) * 100)}%`" :severity="getRelevanceSeverity(source.relevance || 0)" />
                  <span v-if="source.chunkIndex !== undefined" class="meta-item">Chunk {{ source.chunkIndex + 1 }}</span>
                </div>
              </div>
              <Button
                :icon="isSourceExpanded(source.id || index) ? 'pi pi-chevron-up' : 'pi pi-chevron-down'"
                text
                rounded
                size="small"
              />
            </div>
            <div v-show="isSourceExpanded(source.id || index)" class="source-content">
              <p class="content-text">{{ source.content }}</p>
              <div v-if="source.metadata" class="source-metadata">
                <div v-for="(value, key) in source.metadata" :key="key" class="meta-tag">
                  <span class="meta-key">{{ key }}:</span>
                  <span class="meta-value">{{ value }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Inferred Sources Tab -->
      <div v-if="activeTab === 'inferred'" class="tab-content">
        <div v-if="inferredSourcesList.length === 0" class="empty-tab">
          <i class="pi pi-share-alt"></i>
          <p>No inferred connections</p>
          <span class="empty-hint">Knowledge inference will suggest related content</span>
        </div>
        <div v-else class="sources-list">
          <div
            v-for="(source, index) in inferredSourcesList"
            :key="source.id || index"
            class="source-item inferred-source"
            :class="{ 
              expanded: isSourceExpanded(`inferred-${index}`),
              'high-confidence': source.confidence >= 0.8,
              'medium-confidence': source.confidence >= 0.5 && source.confidence < 0.8
            }"
          >
            <div class="source-header" @click="toggleSource(`inferred-${index}`)">
              <div class="source-badge inferred">
                <i class="pi pi-share-alt"></i>
              </div>
              <div class="source-info">
                <span class="source-name">{{ source.name || source.documentName || 'Inferred Connection' }}</span>
                <div class="source-meta">
                  <Tag :value="`${Math.round((source.confidence || 0) * 100)}% confidence`" :severity="getConfidenceSeverity(source.confidence || 0)" />
                  <Tag v-if="source.inferenceType" :value="source.inferenceType" severity="secondary" class="inference-type" />
                </div>
              </div>
              <Button
                :icon="isSourceExpanded(`inferred-${index}`) ? 'pi pi-chevron-up' : 'pi pi-chevron-down'"
                text
                rounded
                size="small"
              />
            </div>
            <div v-show="isSourceExpanded(`inferred-${index}`)" class="source-content">
              <div v-if="source.connectionPath" class="connection-path">
                <div class="path-header">
                  <i class="pi pi-arrow-right"></i>
                  <span>Connection Path</span>
                </div>
                <div class="path-steps">
                  <div
                    v-for="(step, stepIndex) in source.connectionPath"
                    :key="stepIndex"
                    class="path-step"
                  >
                    <div v-if="stepIndex > 0" class="step-connector">→</div>
                    <div class="step-content">
                      <i :class="getStepIcon(step.type)"></i>
                      <span>{{ step.name || step.label || step.id }}</span>
                    </div>
                  </div>
                </div>
              </div>
              <p class="content-text">{{ source.content }}</p>
              <div v-if="source.explanation" class="inference-explanation">
                <i class="pi pi-info-circle"></i>
                <span>{{ source.explanation }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Knowledge Graph Tab -->
      <div v-if="activeTab === 'knowledge'" class="tab-content">
        <div v-if="knowledgeSourcesList.length === 0" class="empty-tab">
          <i class="pi pi-sitemap"></i>
          <p>No knowledge graph connections</p>
          <span class="empty-hint">Build your knowledge graph by adding more documents</span>
        </div>
        <div v-else class="sources-list">
          <div
            v-for="(source, index) in knowledgeSourcesList"
            :key="source.id || index"
            class="source-item knowledge-source"
            :class="{ expanded: isSourceExpanded(`knowledge-${index}`) }"
          >
            <div class="source-header" @click="toggleSource(`knowledge-${index}`)">
              <div class="source-badge knowledge">
                <i class="pi pi-sitemap"></i>
              </div>
              <div class="source-info">
                <span class="source-name">{{ source.name || source.entityName || 'Knowledge Entity' }}</span>
                <div class="source-meta">
                  <Tag :value="source.entityType || 'entity'" severity="info" />
                  <Tag v-if="source.relationType" :value="source.relationType" severity="secondary" />
                </div>
              </div>
              <Button
                :icon="isSourceExpanded(`knowledge-${index}`) ? 'pi pi-chevron-up' : 'pi pi-chevron-down'"
                text
                rounded
                size="small"
              />
            </div>
            <div v-show="isSourceExpanded(`knowledge-${index}`)" class="source-content">
              <div v-if="source.relatedEntities" class="related-entities">
                <div class="section-title">Related Entities</div>
                <div class="entities-list">
                  <div
                    v-for="(entity, entityIndex) in source.relatedEntities"
                    :key="entityIndex"
                    class="entity-item"
                  >
                    <i :class="getEntityIcon(entity.type)"></i>
                    <span class="entity-name">{{ entity.name }}</span>
                    <Tag v-if="entity.relation" :value="entity.relation" severity="secondary" class="entity-relation" />
                  </div>
                </div>
              </div>
              <p class="content-text">{{ source.content }}</p>
            </div>
          </div>
        </div>
      </div>

      <!-- Reasoning Paths Section -->
      <div v-if="reasoningPathsList.length > 0" class="reasoning-section">
        <div class="section-header" @click="showReasoning = !showReasoning">
          <i class="pi pi-sitemap"></i>
          <span>Reasoning Paths</span>
          <Tag :value="reasoningPathsList.length.toString()" severity="info" class="section-count" />
          <i :class="showReasoning ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" class="expand-icon"></i>
        </div>
        <div v-show="showReasoning" class="reasoning-content">
          <ReasoningPathsComponent
            :paths="reasoningPathsList as any"
            :inference-id="inferenceId"
            :show-feedback-button="true"
            @feedback="onReasoningFeedback"
          />
        </div>
      </div>

      <!-- Footer Actions -->
      <div class="panel-footer">
        <Button
          v-if="inferredSourcesList.length > 0"
          icon="pi pi-thumbs-up"
          label="Helpful"
          text
          size="small"
          @click="submitFeedback('positive')"
        />
        <Button
          v-if="inferredSourcesList.length > 0"
          icon="pi pi-thumbs-down"
          label="Not Helpful"
          text
          size="small"
          @click="submitFeedback('negative')"
        />
        <Button
          icon="pi pi-external-link"
          label="View in Knowledge Graph"
          text
          size="small"
          class="ml-auto"
          @click="openKnowledgeGraph"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useRouter } from 'vue-router';
import Button from 'primevue/button';
import Tag from 'primevue/tag';
import { useToast } from 'primevue/usetoast';
import ReasoningPathsComponent from './ReasoningPaths.vue';
import { knowledgeApi } from '@/services/direct-api';

interface Source {
  id?: string;
  name?: string;
  documentName?: string;
  content: string;
  relevance?: number;
  confidence?: number;
  chunkIndex?: number;
  metadata?: Record<string, any>;
  // Inferred properties
  inferenceType?: string;
  connectionPath?: Array<{ id: string; name?: string; label?: string; type: string }>;
  explanation?: string;
  // Knowledge graph properties
  entityType?: string;
  entityName?: string;
  relationType?: string;
  relatedEntities?: Array<{ name: string; type: string; relation?: string }>;
}

interface ReasoningPath {
  id: string;
  type: string;
  confidence: number;
  nodes: Array<{ id: string; name?: string; label?: string; type: string; confidence?: number }>;
  explanation?: string;
}

// Vue 3.5+ defineProps destructuring with defaults
const {
  sources = [],
  inferredSources = [],
  knowledgeSources = [],
  reasoningPaths = [],
  inferenceId = undefined,
  projectId = undefined,
  initiallyExpanded = false,
} = defineProps<{
  sources: Source[];
  inferredSources?: Source[];
  knowledgeSources?: Source[];
  reasoningPaths?: ReasoningPath[];
  inferenceId?: string;
  projectId?: string;
  initiallyExpanded?: boolean;
}>();

const emit = defineEmits<{
  (e: 'feedback', type: 'positive' | 'negative'): void;
}>();

const router = useRouter();
const toast = useToast();

// State
const isExpanded = ref(initiallyExpanded);
const activeTab = ref('direct');
const expandedSources = ref<Set<string>>(new Set());
const showReasoning = ref(false);

// Tabs configuration
const tabs = [
  { id: 'direct', label: 'Direct', icon: 'pi pi-file', count: 0 },
  { id: 'inferred', label: 'Inferred', icon: 'pi pi-share-alt', count: 0 },
  { id: 'knowledge', label: 'Knowledge', icon: 'pi pi-sitemap', count: 0 },
];

// Computed
const directSourcesList = computed(() => sources);
const inferredSourcesList = computed(() => inferredSources.map(s => ({
  ...s,
  confidence: s.confidence ?? 0,
})));
const knowledgeSourcesList = computed(() => knowledgeSources);
const reasoningPathsList = computed(() => reasoningPaths);

const availableTabs = computed(() => {
  return tabs
    .map(tab => ({
      ...tab,
      count: tab.id === 'direct' ? directSourcesList.value.length :
             tab.id === 'inferred' ? inferredSourcesList.value.length :
             knowledgeSourcesList.value.length,
    }))
    .filter(tab => tab.count > 0);
});

const totalSourcesCount = computed(() => {
  return directSourcesList.value.length + inferredSourcesList.value.length + knowledgeSourcesList.value.length;
});

const averageRelevance = computed(() => {
  const allSources = [...directSourcesList.value, ...inferredSourcesList.value];
  if (allSources.length === 0) return 0;
  const total = allSources.reduce((sum, s) => sum + (s.relevance || s.confidence || 0), 0);
  return total / allSources.length;
});

// Watch for tab availability
watch(availableTabs, (newTabs) => {
  if (newTabs.length > 0 && !newTabs.find(t => t.id === activeTab.value)) {
    activeTab.value = newTabs[0].id;
  }
}, { immediate: true });

// Methods
function toggleExpanded(): void {
  isExpanded.value = !isExpanded.value;
}

function isSourceExpanded(id: string | number): boolean {
  return expandedSources.value.has(String(id));
}

function toggleSource(id: string | number): void {
  const key = String(id);
  if (expandedSources.value.has(key)) {
    expandedSources.value.delete(key);
  } else {
    expandedSources.value.add(key);
  }
}

function getRelevanceSeverity(relevance: number): string {
  if (relevance >= 0.8) return 'success';
  if (relevance >= 0.5) return 'warning';
  return 'secondary';
}

function getConfidenceSeverity(confidence: number): string {
  if (confidence >= 0.8) return 'success';
  if (confidence >= 0.5) return 'warning';
  return 'danger';
}

function getStepIcon(type: string): string {
  const icons: Record<string, string> = {
    'document': 'pi pi-file',
    'chunk': 'pi pi-th-large',
    'entity': 'pi pi-tag',
    'topic': 'pi pi-folder',
    'concept': 'pi pi-lightbulb',
  };
  return icons[type] || 'pi pi-circle';
}

function getEntityIcon(type: string): string {
  const icons: Record<string, string> = {
    'person': 'pi pi-user',
    'organization': 'pi pi-building',
    'location': 'pi pi-map-marker',
    'concept': 'pi pi-lightbulb',
    'topic': 'pi pi-folder',
  };
  return icons[type] || 'pi pi-tag';
}

async function submitFeedback(type: 'positive' | 'negative'): Promise<void> {
  if (!inferenceId) {
    emit('feedback', type);
    return;
  }
  
  try {
    await knowledgeApi.submitFeedback({
      inferenceId: inferenceId,
      userId: 'current-user', // TODO: Get from auth
      type,
    });
    
    emit('feedback', type);
    
    toast.add({
      severity: 'success',
      summary: 'Feedback submitted',
      detail: `Thank you for your ${type} feedback!`,
      life: 2000,
    });
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: 'Failed to submit feedback',
      life: 3000,
    });
  }
}

function onReasoningFeedback(feedback: { inferenceId: string; type: string }): void {
  // Re-emit reasoning feedback
  console.log('Reasoning feedback:', feedback);
}

function openKnowledgeGraph(): void {
  if (projectId) {
    router.push(`/knowledge?project=${projectId}`);
  } else {
    router.push('/knowledge');
  }
}
</script>

<style scoped>
.enhanced-sources-panel {
  background-color: var(--surface-card);
  border: 1px solid var(--surface-border);
  border-radius: 0.75rem;
  overflow: hidden;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  background-color: var(--surface-ground);
  cursor: pointer;
  user-select: none;
  transition: background-color 0.2s;
}

.panel-header:hover {
  background-color: var(--surface-hover);
}

.header-main {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.header-main > i {
  color: var(--primary-color);
}

.header-title {
  font-weight: 600;
  color: var(--text-color);
}

.count-tag {
  font-size: 0.7rem;
}

.source-indicators {
  display: flex;
  gap: 0.5rem;
  margin-left: 0.5rem;
}

.indicator {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
  padding: 0.125rem 0.375rem;
  border-radius: 0.25rem;
  background-color: var(--surface-card);
}

.indicator.direct {
  color: var(--blue-500);
}

.indicator.inferred {
  color: var(--orange-500);
}

.indicator.knowledge {
  color: var(--purple-500);
}

.header-meta {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.relevance-tag {
  font-size: 0.7rem;
}

.expand-icon {
  transition: transform 0.2s;
  color: var(--text-color-secondary);
}

.panel-content {
  border-top: 1px solid var(--surface-border);
}

.sources-tabs {
  display: flex;
  gap: 0.25rem;
  padding: 0.5rem;
  background-color: var(--surface-ground);
  border-bottom: 1px solid var(--surface-border);
  overflow-x: auto;
}

.tab-button {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.5rem 0.75rem;
  border: none;
  background: transparent;
  color: var(--text-color-secondary);
  font-size: 0.875rem;
  cursor: pointer;
  border-radius: 0.375rem;
  transition: all 0.2s;
  white-space: nowrap;
}

.tab-button:hover {
  background-color: var(--surface-hover);
  color: var(--text-color);
}

.tab-button.active {
  background-color: var(--primary-color);
  color: var(--primary-color-text);
}

.tab-count {
  font-size: 0.65rem;
}

.tab-content {
  max-height: 400px;
  overflow-y: auto;
}

.empty-tab {
  padding: 2rem;
  text-align: center;
  color: var(--text-color-secondary);
}

.empty-tab i {
  font-size: 2rem;
  margin-bottom: 0.5rem;
  opacity: 0.5;
}

.empty-hint {
  font-size: 0.875rem;
  opacity: 0.7;
}

.sources-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.75rem;
}

.source-item {
  border: 1px solid var(--surface-border);
  border-radius: 0.5rem;
  overflow: hidden;
  transition: border-color 0.2s;
}

.source-item:hover {
  border-color: var(--surface-400);
}

.source-item.inferred-source.high-confidence {
  border-color: var(--green-300);
  background-color: var(--green-50);
}

.source-item.inferred-source.medium-confidence {
  border-color: var(--yellow-300);
  background-color: var(--yellow-50);
}

.source-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem;
  cursor: pointer;
  background-color: var(--surface-card);
}

.source-rank {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--primary-color);
  color: var(--primary-color-text);
  border-radius: 50%;
  font-size: 0.75rem;
  font-weight: 600;
  flex-shrink: 0;
}

.source-badge {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 0.375rem;
  flex-shrink: 0;
}

.source-badge.inferred {
  background-color: var(--orange-100);
  color: var(--orange-600);
}

.source-badge.knowledge {
  background-color: var(--purple-100);
  color: var(--purple-600);
}

.source-info {
  flex: 1;
  min-width: 0;
}

.source-name {
  display: block;
  font-weight: 500;
  font-size: 0.875rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-bottom: 0.25rem;
}

.source-meta {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.meta-item {
  font-size: 0.75rem;
  color: var(--text-color-secondary);
}

.inference-type {
  font-size: 0.65rem;
}

.source-content {
  padding: 0.75rem;
  background-color: var(--surface-ground);
  border-top: 1px solid var(--surface-border);
}

.content-text {
  margin: 0 0 0.75rem;
  font-size: 0.875rem;
  line-height: 1.5;
  color: var(--text-color);
}

.source-metadata {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.meta-tag {
  font-size: 0.75rem;
  padding: 0.25rem 0.5rem;
  background-color: var(--surface-card);
  border-radius: 0.25rem;
}

.meta-key {
  color: var(--text-color-secondary);
}

.meta-value {
  color: var(--text-color);
  font-weight: 500;
}

.connection-path {
  background-color: var(--blue-50);
  border: 1px solid var(--blue-200);
  border-radius: 0.375rem;
  padding: 0.75rem;
  margin-bottom: 0.75rem;
}

.path-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--blue-700);
  margin-bottom: 0.5rem;
}

.path-steps {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
}

.path-step {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.step-connector {
  color: var(--blue-400);
  font-weight: 600;
}

.step-content {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.875rem;
  color: var(--blue-800);
}

.step-content i {
  font-size: 0.75rem;
  color: var(--blue-500);
}

.inference-explanation {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  padding: 0.5rem;
  background-color: var(--yellow-50);
  border-radius: 0.375rem;
  font-size: 0.875rem;
  color: var(--yellow-800);
}

.inference-explanation i {
  color: var(--yellow-600);
  margin-top: 0.125rem;
}

.related-entities {
  margin-bottom: 0.75rem;
}

.section-title {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-color-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin-bottom: 0.5rem;
}

.entities-list {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.entity-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.375rem 0.5rem;
  background-color: var(--surface-card);
  border-radius: 0.375rem;
  font-size: 0.875rem;
}

.entity-item i {
  color: var(--primary-color);
  font-size: 0.75rem;
}

.entity-name {
  flex: 1;
}

.entity-relation {
  font-size: 0.65rem;
}

.reasoning-section {
  border-top: 1px solid var(--surface-border);
}

.section-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  background-color: var(--surface-ground);
  cursor: pointer;
  font-weight: 500;
  color: var(--text-color);
}

.section-header:hover {
  background-color: var(--surface-hover);
}

.section-count {
  font-size: 0.7rem;
}

.reasoning-content {
  padding: 0.75rem;
  background-color: var(--surface-card);
}

.panel-footer {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem;
  border-top: 1px solid var(--surface-border);
  background-color: var(--surface-ground);
}

.ml-auto {
  margin-left: auto;
}

/* Scrollbar styling */
.tab-content::-webkit-scrollbar,
.sources-list::-webkit-scrollbar {
  width: 6px;
}

.tab-content::-webkit-scrollbar-track,
.sources-list::-webkit-scrollbar-track {
  background: var(--surface-ground);
}

.tab-content::-webkit-scrollbar-thumb,
.sources-list::-webkit-scrollbar-thumb {
  background: var(--surface-border);
  border-radius: 3px;
}

.tab-content::-webkit-scrollbar-thumb:hover,
.sources-list::-webkit-scrollbar-thumb:hover {
  background: var(--surface-400);
}
</style>
