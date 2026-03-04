<template>
  <div class="reasoning-paths">
    <!-- Header -->
    <div class="paths-header">
      <div class="header-title">
        <i class="pi pi-sitemap"></i>
        <span>Reasoning Paths</span>
        <Tag 
          v-if="paths.length > 0" 
          :value="`${paths.length} path${paths?.length > 1 ? 's' : ''}`" 
          severity="info"
          class="path-count"
        />
      </div>
      <div class="header-actions">
        <Button
          v-if="paths.length > 0"
          icon="pi pi-expand"
          text
          rounded
          size="small"
          v-tooltip="expandedPaths.length === paths.length ? 'Collapse all' : 'Expand all'"
          @click="toggleAllPaths"
        />
        <Button
          v-if="showFeedbackButton"
          icon="pi pi-thumbs-up"
          text
          rounded
          size="small"
          v-tooltip="'Provide feedback'"
          @click="showFeedbackDialog = true"
        />
      </div>
    </div>

    <!-- Empty State -->
    <div v-if="paths?.length === 0" class="paths-empty">
      <i class="pi pi-share-alt empty-icon"></i>
      <p>No reasoning paths available</p>
      <span class="empty-hint">Knowledge inference will generate connections between concepts</span>
    </div>

    <!-- Paths List -->
    <div v-else class="paths-list">
      <div
        v-for="(path, index) in paths"
        :key="path.id || index"
        class="path-item"
        :class="{ expanded: isExpanded(index), 'high-confidence': path.confidence >= 0.8 }"
      >
        <!-- Path Header -->
        <div class="path-header" @click="togglePath(index)">
          <div class="path-confidence">
            <Knob
              :value="Math.round(path.confidence * 100)"
              :size="40"
              :strokeWidth="8"
              :valueColor="getConfidenceColor(path.confidence)"
              readonly
            />
          </div>
          <div class="path-info">
            <div class="path-type">
              <Tag :value="path.type" :severity="getPathTypeSeverity(path.type)" class="type-tag" />
              <span v-if="path.inferenceType" class="inference-type">{{ path.inferenceType }}</span>
            </div>
            <div class="path-nodes-preview">
              <span class="nodes-count">{{ path.nodes?.length || 0 }} nodes</span>
              <span class="path-arrow">→</span>
              <span class="path-preview">{{ getPathPreview(path) }}</span>
            </div>
          </div>
          <div class="path-actions">
            <Button
              :icon="isExpanded(index) ? 'pi pi-chevron-down' : 'pi pi-chevron-right'"
              text
              rounded
              size="small"
            />
          </div>
        </div>

        <!-- Expanded Path Details -->
        <div v-show="isExpanded(index)" class="path-details">
          <!-- Nodes Chain -->
          <div class="nodes-chain">
            <div
              v-for="(node, nodeIndex) in path.nodes"
              :key="nodeIndex"
              class="chain-node"
              :class="{ 'is-entity': node.type === 'entity', 'is-document': node.type === 'document', 'is-topic': node.type === 'topic' }"
            >
              <div class="node-connector" v-if="nodeIndex > 0">
                <div class="connector-line"></div>
                <div class="connector-arrow">→</div>
              </div>
              <div class="node-content">
                <div class="node-icon">
                  <i :class="getNodeIcon(node)"></i>
                </div>
                <div class="node-info">
                  <span class="node-name">{{ node.name || node.label || node.id }}</span>
                  <Tag v-if="node.type" :value="node.type" severity="secondary" class="node-type" />
                </div>
                <div v-if="node.confidence" class="node-confidence">
                  <span :style="{ color: getConfidenceColor(node.confidence) }">
                    {{ Math.round(node.confidence * 100) }}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          <!-- Path Explanation -->
          <div v-if="path.explanation" class="path-explanation">
            <div class="explanation-header">
              <i class="pi pi-info-circle"></i>
              <span>Explanation</span>
            </div>
            <p class="explanation-text">{{ path.explanation }}</p>
          </div>

          <!-- Path Metadata -->
          <div class="path-metadata">
            <div class="meta-item" v-if="path.sourceDocument">
              <i class="pi pi-file"></i>
              <span>Source: {{ path.sourceDocument.name || path.sourceDocument.id }}</span>
            </div>
            <div class="meta-item" v-if="path.timestamp">
              <i class="pi pi-clock"></i>
              <span>{{ formatTime(path.timestamp) }}</span>
            </div>
          </div>

          <!-- Individual Path Feedback -->
          <div v-if="showFeedbackButton" class="path-feedback">
            <span class="feedback-label">Was this path helpful?</span>
            <div class="feedback-actions">
              <Button
                icon="pi pi-thumbs-up"
                text
                rounded
                size="small"
                :class="{ 'active-feedback': path.userFeedback === 'positive' }"
                @click="submitPathFeedback(path, 'positive')"
              />
              <Button
                icon="pi pi-thumbs-down"
                text
                rounded
                size="small"
                :class="{ 'active-feedback': path.userFeedback === 'negative' }"
                @click="submitPathFeedback(path, 'negative')"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Feedback Dialog -->
    <Dialog
      v-model:visible="showFeedbackDialog"
      header="Provide Feedback"
      modal
      :style="{ width: '450px' }"
    >
      <div class="feedback-form">
        <div class="feedback-rating">
          <label>How helpful were these reasoning paths?</label>
          <Rating v-model="feedbackRating" :stars="5" />
        </div>
        <div class="feedback-comment">
          <label>Additional comments (optional)</label>
          <Textarea
            v-model="feedbackComment"
            rows="3"
            placeholder="Tell us more about your experience..."
          />
        </div>
      </div>
      <template #footer>
        <Button label="Cancel" text @click="showFeedbackDialog = false" />
        <Button label="Submit Feedback" @click="submitGeneralFeedback" :loading="isSubmittingFeedback" />
      </template>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import Button from 'primevue/button';
import Tag from 'primevue/tag';
import Knob from 'primevue/knob';
import Dialog from 'primevue/dialog';
import Rating from 'primevue/rating';
import Textarea from 'primevue/textarea';
import { useToast } from 'primevue/usetoast';
import { knowledgeApi } from '@/services/direct-api';

interface ReasoningNode {
  id: string;
  name?: string;
  label?: string;
  type: 'entity' | 'document' | 'topic' | 'concept' | 'chunk';
  confidence?: number;
  metadata?: Record<string, any>;
}

interface ReasoningPath {
  id: string;
  type: string;
  inferenceType?: string;
  confidence: number;
  nodes: ReasoningNode[];
  explanation?: string;
  sourceDocument?: { id: string; name?: string };
  timestamp?: string;
  userFeedback?: 'positive' | 'negative' | 'neutral';
  metadata?: Record<string, any>;
}

// Vue 3.5+ defineProps destructuring with defaults
const { 
  paths, 
  inferenceId = undefined, 
  showFeedbackButton = false 
} = defineProps<{
  paths: ReasoningPath[];
  inferenceId?: string;
  showFeedbackButton?: boolean;
}>();

const emit = defineEmits<{
  (e: 'feedback', feedback: { inferenceId: string; type: string; rating?: number; comment?: string }): void;
}>();

const toast = useToast();

// State
const expandedPaths = ref<number[]>([]);
const showFeedbackDialog = ref(false);
const feedbackRating = ref(0);
const feedbackComment = ref('');
const isSubmittingFeedback = ref(false);

// Computed - Note: destructured props lose reactivity, use getter for paths
const allExpanded = computed(() => {
  return expandedPaths.value.length === paths.length && paths.length > 0;
});

// Methods
function isExpanded(index: number): boolean {
  return expandedPaths.value.includes(index);
}

function togglePath(index: number): void {
  const pos = expandedPaths.value.indexOf(index);
  if (pos === -1) {
    expandedPaths.value.push(index);
  } else {
    expandedPaths.value.splice(pos, 1);
  }
}

function toggleAllPaths(): void {
  if (allExpanded.value) {
    expandedPaths.value = [];
  } else {
    expandedPaths.value = paths.map((_p: ReasoningPath, i: number) => i);
  }
}

function getConfidenceColor(confidence: number): string {
  if (confidence >= 0.8) return '#22c55e'; // green-500
  if (confidence >= 0.6) return '#3b82f6'; // blue-500
  if (confidence >= 0.4) return '#f59e0b'; // amber-500
  return '#ef4444'; // red-500
}

function getPathTypeSeverity(type: string): string {
  const severities: Record<string, string> = {
    'direct': 'success',
    'inferred': 'info',
    'semantic': 'warning',
    'hierarchical': 'secondary',
    'temporal': 'contrast',
  };
  return severities[type] || 'secondary';
}

function getNodeIcon(node: ReasoningNode): string {
  const icons: Record<string, string> = {
    'entity': 'pi pi-tag',
    'document': 'pi pi-file',
    'topic': 'pi pi-folder',
    'concept': 'pi pi-lightbulb',
    'chunk': 'pi pi-th-large',
  };
  return icons[node.type] || 'pi pi-circle';
}

function getPathPreview(path: ReasoningPath): string {
  if (!path.nodes || path.nodes.length === 0) return 'Empty path';
  const first = path.nodes[0]?.name || path.nodes[0]?.label || path.nodes[0]?.id;
  const last = path.nodes[path.nodes.length - 1]?.name || path.nodes[path.nodes.length - 1]?.label || path.nodes[path.nodes.length - 1]?.id;
  return `${first} → ... → ${last}`;
}

function formatTime(timestamp: string | Date): string {
  const date = typeof timestamp === 'string' ? new Date(timestamp) : timestamp;
  return date.toLocaleString();
}

async function submitPathFeedback(path: ReasoningPath, type: 'positive' | 'negative'): Promise<void> {
  if (!inferenceId) return;
  
  try {
    await knowledgeApi.submitFeedback({
      inferenceId: inferenceId,
      userId: 'current-user', // TODO: Get from auth
      type,
    });
    
    path.userFeedback = type;
    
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

async function submitGeneralFeedback(): Promise<void> {
  if (!inferenceId) {
    showFeedbackDialog.value = false;
    return;
  }
  
  isSubmittingFeedback.value = true;
  
  try {
    const type = feedbackRating.value >= 3 ? 'positive' : feedbackRating.value > 0 ? 'negative' : 'neutral';
    
    await knowledgeApi.submitFeedback({
      inferenceId: inferenceId,
      userId: 'current-user', // TODO: Get from auth
      type,
      rating: feedbackRating.value,
      comment: feedbackComment.value || undefined,
    });
    
    emit('feedback', {
      inferenceId: inferenceId,
      type,
      rating: feedbackRating.value,
      comment: feedbackComment.value,
    });
    
    showFeedbackDialog.value = false;
    feedbackRating.value = 0;
    feedbackComment.value = '';
    
    toast.add({
      severity: 'success',
      summary: 'Feedback submitted',
      detail: 'Thank you for your feedback!',
      life: 2000,
    });
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: 'Failed to submit feedback',
      life: 3000,
    });
  } finally {
    isSubmittingFeedback.value = false;
  }
}
</script>

<style scoped>
.reasoning-paths {
  background-color: var(--surface-card);
  border: 1px solid var(--surface-border);
  border-radius: 0.75rem;
  overflow: hidden;
}

.paths-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  background-color: var(--surface-ground);
  border-bottom: 1px solid var(--surface-border);
}

.header-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 600;
  color: var(--text-color);
}

.header-title i {
  color: var(--primary-color);
}

.path-count {
  font-size: 0.7rem;
}

.header-actions {
  display: flex;
  gap: 0.25rem;
}

.paths-empty {
  padding: 2rem;
  text-align: center;
  color: var(--text-color-secondary);
}

.empty-icon {
  font-size: 2rem;
  margin-bottom: 0.5rem;
  opacity: 0.5;
}

.empty-hint {
  font-size: 0.875rem;
  opacity: 0.7;
}

.paths-list {
  max-height: 500px;
  overflow-y: auto;
}

.path-item {
  border-bottom: 1px solid var(--surface-border);
}

.path-item:last-child {
  border-bottom: none;
}

.path-item.high-confidence {
  background-color: var(--green-50);
}

.path-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  cursor: pointer;
  transition: background-color 0.2s;
}

.path-header:hover {
  background-color: var(--surface-hover);
}

.path-confidence {
  flex-shrink: 0;
}

.path-info {
  flex: 1;
  min-width: 0;
}

.path-type {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.25rem;
}

.type-tag {
  font-size: 0.7rem;
}

.inference-type {
  font-size: 0.75rem;
  color: var(--text-color-secondary);
}

.path-nodes-preview {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
  color: var(--text-color-secondary);
}

.nodes-count {
  font-size: 0.75rem;
}

.path-arrow {
  color: var(--primary-color);
}

.path-preview {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
}

.path-actions {
  flex-shrink: 0;
}

.path-details {
  padding: 1rem;
  background-color: var(--surface-ground);
  border-top: 1px solid var(--surface-border);
}

.nodes-chain {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.chain-node {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.node-connector {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 24px;
  flex-shrink: 0;
}

.connector-line {
  width: 2px;
  height: 12px;
  background-color: var(--surface-border);
}

.connector-arrow {
  font-size: 0.75rem;
  color: var(--primary-color);
  line-height: 1;
}

.node-content {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  background-color: var(--surface-card);
  border: 1px solid var(--surface-border);
  border-radius: 0.5rem;
}

.node-icon {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--surface-ground);
  border-radius: 0.375rem;
  color: var(--primary-color);
}

.node-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.node-name {
  font-weight: 500;
  font-size: 0.875rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.node-type {
  font-size: 0.65rem;
  width: fit-content;
}

.node-confidence {
  font-size: 0.75rem;
  font-weight: 600;
}

.chain-node.is-entity .node-icon {
  color: var(--blue-500);
}

.chain-node.is-document .node-icon {
  color: var(--green-500);
}

.chain-node.is-topic .node-icon {
  color: var(--orange-500);
}

.path-explanation {
  background-color: var(--blue-50);
  border: 1px solid var(--blue-200);
  border-radius: 0.5rem;
  padding: 0.75rem;
  margin-bottom: 1rem;
}

.explanation-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 500;
  color: var(--blue-700);
  margin-bottom: 0.5rem;
}

.explanation-text {
  margin: 0;
  font-size: 0.875rem;
  color: var(--blue-800);
  line-height: 1.5;
}

.path-metadata {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  margin-bottom: 1rem;
}

.meta-item {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.75rem;
  color: var(--text-color-secondary);
}

.path-feedback {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 0.75rem;
  border-top: 1px solid var(--surface-border);
}

.feedback-label {
  font-size: 0.875rem;
  color: var(--text-color-secondary);
}

.feedback-actions {
  display: flex;
  gap: 0.5rem;
}

.active-feedback {
  background-color: var(--primary-color) !important;
  color: var(--primary-color-text) !important;
}

.feedback-form {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.feedback-rating,
.feedback-comment {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.feedback-rating label,
.feedback-comment label {
  font-weight: 500;
  color: var(--text-color);
}

/* Scrollbar styling */
.paths-list::-webkit-scrollbar {
  width: 6px;
}

.paths-list::-webkit-scrollbar-track {
  background: var(--surface-ground);
}

.paths-list::-webkit-scrollbar-thumb {
  background: var(--surface-border);
  border-radius: 3px;
}

.paths-list::-webkit-scrollbar-thumb:hover {
  background: var(--surface-400);
}
</style>
