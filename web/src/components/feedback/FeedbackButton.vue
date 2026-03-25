<template>
  <div class="feedback-button">
    <button
      v-if="!showDetails"
      class="feedback-trigger"
      :class="{ active: hasFeedback }"
      @click="showDetails = true"
    >
      <ThumbsUpIcon v-if="currentFeedback?.rating === 'positive'" class="icon positive" />
      <ThumbsDownIcon v-else-if="currentFeedback?.rating === 'negative'" class="icon negative" />
      <HelpCircleIcon v-else class="icon" />
      <span v-if="!hasFeedback">Was this helpful?</span>
    </button>

    <div v-else class="feedback-panel">
      <div class="feedback-header">
        <span>How was this response?</span>
        <button class="close-btn" @click="closePanel">
          <XIcon />
        </button>
      </div>

      <div class="rating-buttons">
        <button
          :class="['rating-btn', { selected: selectedRating === 'positive' }]"
          @click="selectRating('positive')"
        >
          <ThumbsUpIcon />
          <span>Helpful</span>
        </button>
        <button
          :class="['rating-btn', { selected: selectedRating === 'negative' }]"
          @click="selectRating('negative')"
        >
          <ThumbsDownIcon />
          <span>Not helpful</span>
        </button>
      </div>

      <div v-if="selectedRating === 'negative'" class="issues-section">
        <p>What was the problem?</p>
        <div class="issues-list">
          <label
            v-for="issue in feedbackIssues"
            :key="issue.value"
            class="issue-checkbox"
          >
            <input
              type="checkbox"
              :value="issue.value"
              v-model="selectedIssues"
            />
            <span class="checkmark" />
            <span class="issue-label">{{ issue.label }}</span>
          </label>
        </div>
      </div>

      <div class="comment-section">
        <textarea
          v-model="comment"
          placeholder="Additional comments (optional)..."
          rows="2"
        />
      </div>

      <div class="feedback-actions">
        <button class="btn-secondary" @click="closePanel">Cancel</button>
        <button
          class="btn-primary"
          :disabled="!canSubmit || isSubmitting"
          @click="submit"
        >
          <Loader2Icon v-if="isSubmitting" class="spinner" />
          <span v-else>Submit Feedback</span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from "vue";
import {
  ThumbsUpIcon,
  ThumbsDownIcon,
  HelpCircleIcon,
  XIcon,
  Loader2Icon,
} from "lucide-vue-next";
import { useFeedbackStore } from "@/stores/feedback";
import { FEEDBACK_ISSUES } from "@/types/feedback";
import type { FeedbackRating, FeedbackIssue } from "@/types/feedback";

interface Props {
  queryId: string;
  query: string;
  response: string;
  projectId?: string;
}

const props = defineProps<Props>();
const feedbackStore = useFeedbackStore();

// State
const showDetails = ref(false);
const selectedRating = ref<FeedbackRating | null>(null);
const selectedIssues = ref<FeedbackIssue[]>([]);
const comment = ref("");
const currentFeedback = ref<{ rating: FeedbackRating } | null>(null);

// Computed
const hasFeedback = computed(() => currentFeedback.value !== null);
const isSubmitting = computed(() => feedbackStore.isSubmitting);
const canSubmit = computed(() => selectedRating.value !== null);
const feedbackIssues = FEEDBACK_ISSUES;

// Methods
function selectRating(rating: FeedbackRating) {
  selectedRating.value = rating;
  if (rating === "positive") {
    selectedIssues.value = [];
  }
}

function closePanel() {
  showDetails.value = false;
  // Reset if not submitted
  if (!hasFeedback.value) {
    selectedRating.value = null;
    selectedIssues.value = [];
    comment.value = "";
  }
}

async function submit() {
  if (!selectedRating.value) return;

  const success = await feedbackStore.submitFeedback({
    queryId: props.queryId,
    projectId: props.projectId,
    query: props.query,
    response: props.response,
    rating: selectedRating.value,
    issues: selectedIssues.value.length > 0 ? selectedIssues.value : undefined,
    comment: comment.value || undefined,
  });

  if (success) {
    currentFeedback.value = { rating: selectedRating.value };
    showDetails.value = false;
  }
}
</script>

<style scoped>
.feedback-button {
  display: inline-flex;
}

.feedback-trigger {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.875rem;
  border: 1px solid var(--border-color);
  background: var(--surface-color);
  color: var(--text-muted);
  border-radius: 8px;
  cursor: pointer;
  font-size: 0.875rem;
  transition: all 0.2s;
}

.feedback-trigger:hover {
  border-color: var(--primary-color);
  color: var(--text-color);
}

.feedback-trigger.active {
  border-color: var(--primary-color);
  background: var(--primary-color-light);
}

.feedback-trigger .icon {
  width: 16px;
  height: 16px;
}

.feedback-trigger .icon.positive {
  color: var(--success-color);
}

.feedback-trigger .icon.negative {
  color: var(--error-color);
}

.feedback-panel {
  position: relative;
  width: 320px;
  padding: 1rem;
  background: var(--surface-color);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.feedback-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
  font-weight: 500;
}

.close-btn {
  padding: 0.25rem;
  border: none;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  border-radius: 4px;
}

.close-btn:hover {
  background: var(--surface-hover);
  color: var(--text-color);
}

.rating-buttons {
  display: flex;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.rating-btn {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 0.875rem;
  border: 2px solid var(--border-color);
  background: var(--surface-color);
  color: var(--text-muted);
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.2s;
}

.rating-btn:hover {
  border-color: var(--primary-color);
  color: var(--text-color);
}

.rating-btn.selected {
  border-color: var(--primary-color);
  background: var(--primary-color-light);
  color: var(--primary-color);
}

.rating-btn svg {
  width: 24px;
  height: 24px;
}

.issues-section {
  margin-bottom: 1rem;
}

.issues-section p {
  margin: 0 0 0.75rem;
  font-size: 0.875rem;
  color: var(--text-muted);
}

.issues-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.issue-checkbox {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  cursor: pointer;
  font-size: 0.875rem;
}

.issue-checkbox input {
  display: none;
}

.checkmark {
  width: 18px;
  height: 18px;
  border: 2px solid var(--border-color);
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.checkmark::after {
  content: "";
  width: 10px;
  height: 10px;
  background: var(--primary-color);
  border-radius: 2px;
  opacity: 0;
  transition: opacity 0.2s;
}

.issue-checkbox input:checked + .checkmark {
  border-color: var(--primary-color);
}

.issue-checkbox input:checked + .checkmark::after {
  opacity: 1;
}

.issue-label {
  color: var(--text-color);
}

.comment-section {
  margin-bottom: 1rem;
}

.comment-section textarea {
  width: 100%;
  padding: 0.625rem;
  border: 1px solid var(--border-color);
  background: var(--surface-hover);
  color: var(--text-color);
  border-radius: 8px;
  font-family: inherit;
  font-size: 0.875rem;
  resize: vertical;
}

.comment-section textarea:focus {
  outline: none;
  border-color: var(--primary-color);
}

.feedback-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
}

.btn-secondary {
  padding: 0.5rem 1rem;
  border: 1px solid var(--border-color);
  background: transparent;
  color: var(--text-color);
  border-radius: 6px;
  cursor: pointer;
  font-size: 0.875rem;
}

.btn-secondary:hover {
  background: var(--surface-hover);
}

.btn-primary {
  padding: 0.5rem 1rem;
  border: none;
  background: var(--primary-color);
  color: white;
  border-radius: 6px;
  cursor: pointer;
  font-size: 0.875rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.btn-primary:hover:not(:disabled) {
  background: var(--primary-color-dark);
}

.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
</style>
