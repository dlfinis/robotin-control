<template>
  <div class="reasoning-visualizer">
    <!-- Header with overall confidence -->
    <div class="visualizer-header">
      <div class="header-main">
        <i class="pi pi-brain header-icon"></i>
        <span class="header-title">Reasoning Process</span>
        <Badge v-if="steps.length > 0" :value="steps.length.toString()" severity="info" class="step-count" />
      </div>
      <div v-if="totalConfidence > 0" class="confidence-badge">
        <span class="confidence-label">Overall Confidence</span>
        <div class="confidence-value" :class="getConfidenceClass(totalConfidence)">
          {{ Math.round(totalConfidence * 100) }}%
        </div>
      </div>
    </div>

    <!-- Streaming indicator -->
    <div v-if="isStreaming" class="streaming-indicator">
      <i class="pi pi-spin pi-spinner"></i>
      <span>Processing...</span>
    </div>

    <!-- Steps Timeline -->
    <div class="steps-container">
      <div v-if="steps.length === 0" class="empty-state">
        <i class="pi pi-lightbulb empty-icon"></i>
        <p>No reasoning steps yet</p>
        <span class="empty-hint">Reasoning steps will appear as the AI processes your query</span>
      </div>

      <div v-else class="steps-list">
        <div
          v-for="(step, index) in processedSteps"
          :key="index"
          class="step-item"
          :class="{
            'is-active': step.isActive,
            'is-completed': step.isCompleted,
            'is-pending': step.isPending,
          }"
          :style="{ '--step-color': step.color }"
        >
          <!-- Step Connector -->
          <div v-if="index > 0" class="step-connector">
            <div class="connector-line"></div>
          </div>

          <!-- Step Card -->
          <div class="step-card">
            <!-- Step Header -->
            <div class="step-header" @click="toggleStep(index)">
              <div class="step-icon-wrapper" :class="`action-${step.action}`">
                <i :class="step.icon"></i>
              </div>
              <div class="step-info">
                <div class="step-title-row">
                  <span class="step-number">Step {{ step.stepNumber }}</span>
                  <span class="step-action">{{ formatAction(step.action) }}</span>
                </div>
                <div class="step-meta">
                  <ProgressBar
                    :value="Math.round(step.confidence * 100)"
                    :class="getConfidenceClass(step.confidence)"
                    class="confidence-bar"
                  />
                  <span class="confidence-text">{{ Math.round(step.confidence * 100) }}%</span>
                  <Badge v-if="step.sources.length > 0" :value="step.sources.length.toString()" severity="secondary" class="sources-badge">
                    <template #default>
                      <i class="pi pi-bookmark"></i>
                      {{ step.sources.length }}
                    </template>
                  </Badge>
                </div>
              </div>
              <div class="step-toggle">
                <i :class="isExpanded(index) ? 'pi pi-chevron-up' : 'pi pi-chevron-down'"></i>
              </div>
            </div>

            <!-- Step Details (Expandable) -->
            <div v-show="isExpanded(index)" class="step-details">
              <div class="thought-section">
                <div class="section-label">
                  <i class="pi pi-comment"></i>
                  Thought Process
                </div>
                <p class="thought-text">{{ step.thought }}</p>
              </div>

              <div v-if="step.sources.length > 0" class="sources-section">
                <div class="section-label">
                  <i class="pi pi-bookmark"></i>
                  Sources ({{ step.sources.length }})
                </div>
                <div class="sources-list">
                  <div
                    v-for="(source, sourceIndex) in step.sources"
                    :key="sourceIndex"
                    class="source-item"
                  >
                    <i class="pi pi-file source-icon"></i>
                    <span class="source-name">{{ source.name || source.documentName || `Source ${sourceIndex + 1}` }}</span>
                    <Tag v-if="source.relevance" :value="`${Math.round(source.relevance * 100)}%`" :severity="getRelevanceSeverity(source.relevance)" class="source-relevance" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Footer -->
    <div v-if="steps.length > 0" class="visualizer-footer">
      <Button
        :icon="allExpanded ? 'pi pi-compress' : 'pi pi-expand'"
        :label="allExpanded ? 'Collapse All' : 'Expand All'"
        text
        size="small"
        @click="toggleAllSteps"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import Button from 'primevue/button';
import Badge from 'primevue/badge';
import Tag from 'primevue/tag';
import ProgressBar from 'primevue/progressbar';

interface Source {
  id?: string;
  name?: string;
  documentName?: string;
  content?: string;
  relevance?: number;
  chunkIndex?: number;
}

interface ReasoningStep {
  stepNumber: number;
  action: 'retrieve' | 'analyze' | 'synthesize' | 'verify' | string;
  thought: string;
  confidence: number;
  sources: Source[];
}

// Props definition
const {
  steps = [],
  totalConfidence = 0,
  isStreaming = false,
  currentStep = undefined,
} = defineProps<{
  steps: ReasoningStep[];
  totalConfidence: number;
  isStreaming: boolean;
  currentStep?: number;
}>();

// State
const expandedSteps = ref<Set<number>>(new Set());

// Action configuration
const actionConfig: Record<string, { icon: string; color: string; label: string }> = {
  retrieve: { icon: 'pi pi-search', color: '#3b82f6', label: 'Retrieve' }, // blue
  analyze: { icon: 'pi pi-chart-bar', color: '#f59e0b', label: 'Analyze' }, // yellow/amber
  synthesize: { icon: 'pi pi-magic', color: '#a855f7', label: 'Synthesize' }, // purple
  verify: { icon: 'pi pi-check-circle', color: '#22c55e', label: 'Verify' }, // green
};

// Computed
const processedSteps = computed(() => {
  const current = currentStep ?? (isStreaming ? steps.length : steps.length);
  return steps.map((step, index) => {
    const config = actionConfig[step.action] || {
      icon: 'pi pi-circle',
      color: '#6b7280',
      label: step.action,
    };
    return {
      ...step,
      icon: config.icon,
      color: config.color,
      label: config.label,
      isActive: isStreaming && index === current - 1,
      isCompleted: index < current - 1 || (!isStreaming && index < steps.length),
      isPending: index >= current,
    };
  });
});

const allExpanded = computed(() => {
  return expandedSteps.value.size === steps.length && steps.length > 0;
});

// Methods
function isExpanded(index: number): boolean {
  return expandedSteps.value.has(index);
}

function toggleStep(index: number): void {
  if (expandedSteps.value.has(index)) {
    expandedSteps.value.delete(index);
  } else {
    expandedSteps.value.add(index);
  }
}

function toggleAllSteps(): void {
  if (allExpanded.value) {
    expandedSteps.value.clear();
  } else {
    expandedSteps.value = new Set(steps.map((_, i) => i));
  }
}

function formatAction(action: string): string {
  const config = actionConfig[action];
  return config?.label || action.charAt(0).toUpperCase() + action.slice(1);
}

function getConfidenceClass(confidence: number): string {
  if (confidence >= 0.8) return 'high-confidence';
  if (confidence >= 0.5) return 'medium-confidence';
  return 'low-confidence';
}

function getRelevanceSeverity(relevance: number): string {
  if (relevance >= 0.8) return 'success';
  if (relevance >= 0.5) return 'warning';
  return 'secondary';
}
</script>

<style scoped>
.reasoning-visualizer {
  background-color: var(--surface-card);
  border: 1px solid var(--surface-border);
  border-radius: 0.75rem;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

/* Header */
.visualizer-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  background-color: var(--surface-ground);
  border-bottom: 1px solid var(--surface-border);
}

.header-main {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.header-icon {
  color: var(--primary-color);
  font-size: 1rem;
}

.header-title {
  font-weight: 600;
  color: var(--text-color);
}

.step-count {
  font-size: 0.7rem;
}

.confidence-badge {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.confidence-label {
  font-size: 0.75rem;
  color: var(--text-color-secondary);
}

.confidence-value {
  font-size: 0.875rem;
  font-weight: 600;
  padding: 0.25rem 0.5rem;
  border-radius: 0.375rem;
}

.confidence-value.high-confidence {
  background-color: var(--green-100);
  color: var(--green-700);
}

.confidence-value.medium-confidence {
  background-color: var(--yellow-100);
  color: var(--yellow-700);
}

.confidence-value.low-confidence {
  background-color: var(--red-100);
  color: var(--red-700);
}

/* Streaming Indicator */
.streaming-indicator {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.5rem;
  background-color: var(--primary-color-soft, rgba(59, 130, 246, 0.1));
  color: var(--primary-color);
  font-size: 0.875rem;
  font-weight: 500;
  border-bottom: 1px solid var(--surface-border);
}

.streaming-indicator i {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

/* Steps Container */
.steps-container {
  flex: 1;
  overflow-y: auto;
  max-height: 500px;
}

.empty-state {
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

.steps-list {
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0;
}

/* Step Item */
.step-item {
  position: relative;
  display: flex;
  flex-direction: column;
}

.step-connector {
  display: flex;
  justify-content: center;
  padding: 0.25rem 0;
}

.connector-line {
  width: 2px;
  height: 1rem;
  background-color: var(--surface-border);
  transition: background-color 0.3s;
}

.step-item.is-completed .connector-line {
  background-color: var(--green-400);
}

.step-item.is-active .connector-line {
  background: linear-gradient(to bottom, var(--green-400), var(--step-color));
}

/* Step Card */
.step-card {
  border: 1px solid var(--surface-border);
  border-radius: 0.5rem;
  background-color: var(--surface-card);
  overflow: hidden;
  transition: all 0.3s ease;
}

.step-item.is-active .step-card {
  border-color: var(--step-color);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--step-color) 20%, transparent);
}

.step-item.is-completed .step-card {
  border-color: var(--green-200);
}

.step-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem;
  cursor: pointer;
  transition: background-color 0.2s;
}

.step-header:hover {
  background-color: var(--surface-hover);
}

/* Step Icon */
.step-icon-wrapper {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background-color: var(--surface-ground);
  color: var(--text-color-secondary);
  flex-shrink: 0;
  transition: all 0.3s;
}

.step-icon-wrapper.action-retrieve {
  background-color: var(--blue-100);
  color: var(--blue-600);
}

.step-icon-wrapper.action-analyze {
  background-color: var(--yellow-100);
  color: var(--yellow-600);
}

.step-icon-wrapper.action-synthesize {
  background-color: var(--purple-100);
  color: var(--purple-600);
}

.step-icon-wrapper.action-verify {
  background-color: var(--green-100);
  color: var(--green-600);
}

.step-item.is-active .step-icon-wrapper {
  animation: pulse 2s infinite;
}

@keyframes pulse {
  0%, 100% { 
    box-shadow: 0 0 0 0 color-mix(in srgb, var(--step-color) 40%, transparent);
  }
  50% { 
    box-shadow: 0 0 0 8px color-mix(in srgb, var(--step-color) 0%, transparent);
  }
}

/* Step Info */
.step-info {
  flex: 1;
  min-width: 0;
}

.step-title-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.375rem;
}

.step-number {
  font-size: 0.75rem;
  color: var(--text-color-secondary);
  font-weight: 500;
}

.step-action {
  font-weight: 600;
  color: var(--text-color);
  font-size: 0.875rem;
}

.step-meta {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.confidence-bar {
  width: 60px;
  height: 6px;
}

.confidence-bar :deep(.p-progressbar-value) {
  transition: width 0.5s ease;
}

.confidence-bar.high-confidence :deep(.p-progressbar-value) {
  background: var(--green-500);
}

.confidence-bar.medium-confidence :deep(.p-progressbar-value) {
  background: var(--yellow-500);
}

.confidence-bar.low-confidence :deep(.p-progressbar-value) {
  background: var(--red-500);
}

.confidence-text {
  font-size: 0.75rem;
  color: var(--text-color-secondary);
  min-width: 2rem;
}

.sources-badge {
  font-size: 0.65rem;
}

.sources-badge :deep(.p-badge-value) {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

/* Step Toggle */
.step-toggle {
  color: var(--text-color-secondary);
  transition: transform 0.2s;
}

.step-toggle i {
  font-size: 0.875rem;
}

/* Step Details */
.step-details {
  padding: 0.75rem;
  background-color: var(--surface-ground);
  border-top: 1px solid var(--surface-border);
  animation: slideDown 0.2s ease;
}

@keyframes slideDown {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.section-label {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-color-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin-bottom: 0.5rem;
}

.thought-section {
  margin-bottom: 1rem;
}

.thought-text {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.6;
  color: var(--text-color);
  padding: 0.75rem;
  background-color: var(--surface-card);
  border-radius: 0.375rem;
  border-left: 3px solid var(--step-color);
}

.sources-section {
  margin-top: 1rem;
}

.sources-list {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.source-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  background-color: var(--surface-card);
  border-radius: 0.375rem;
  font-size: 0.875rem;
}

.source-icon {
  color: var(--primary-color);
  font-size: 0.75rem;
}

.source-name {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.source-relevance {
  font-size: 0.65rem;
}

/* Footer */
.visualizer-footer {
  display: flex;
  justify-content: center;
  padding: 0.5rem;
  border-top: 1px solid var(--surface-border);
  background-color: var(--surface-ground);
}

/* Scrollbar styling */
.steps-container::-webkit-scrollbar {
  width: 6px;
}

.steps-container::-webkit-scrollbar-track {
  background: var(--surface-ground);
}

.steps-container::-webkit-scrollbar-thumb {
  background: var(--surface-border);
  border-radius: 3px;
}

.steps-container::-webkit-scrollbar-thumb:hover {
  background: var(--surface-400);
}

/* Dark mode adjustments */
@media (prefers-color-scheme: dark) {
  .confidence-value.high-confidence {
    background-color: rgba(34, 197, 94, 0.2);
    color: #86efac;
  }

  .confidence-value.medium-confidence {
    background-color: rgba(245, 158, 11, 0.2);
    color: #fcd34d;
  }

  .confidence-value.low-confidence {
    background-color: rgba(239, 68, 68, 0.2);
    color: #fca5a5;
  }

  .step-icon-wrapper.action-retrieve {
    background-color: rgba(59, 130, 246, 0.2);
    color: #60a5fa;
  }

  .step-icon-wrapper.action-analyze {
    background-color: rgba(245, 158, 11, 0.2);
    color: #fbbf24;
  }

  .step-icon-wrapper.action-synthesize {
    background-color: rgba(168, 85, 247, 0.2);
    color: #c084fc;
  }

  .step-icon-wrapper.action-verify {
    background-color: rgba(34, 197, 94, 0.2);
    color: #86efac;
  }
}

/* Responsive design */
@media (max-width: 640px) {
  .visualizer-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 0.5rem;
  }

  .step-meta {
    flex-wrap: wrap;
  }

  .confidence-bar {
    width: 50px;
  }
}
</style>
