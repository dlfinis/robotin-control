/**
 * Feedback Store - Pinia
 *
 * State management for user feedback system
 */

import { defineStore } from "pinia";
import { ref, computed } from "vue";
import type {
  FeedbackEntry,
  FeedbackRating,
  FeedbackIssue,
  FeedbackStats,
  OptimizationSuggestion,
  FeedbackFilter,
} from "@/types/feedback";

const API_BASE = "/api/feedback";

export const useFeedbackStore = defineStore("feedback", () => {
  // State
  const entries = ref<FeedbackEntry[]>([]);
  const stats = ref<FeedbackStats | null>(null);
  const suggestions = ref<OptimizationSuggestion[]>([]);
  const isSubmitting = ref(false);
  const isLoading = ref(false);
  const error = ref<string | null>(null);
  const currentFilter = ref<FeedbackFilter>({});

  // Getters
  const hasEntries = computed(() => entries.value.length > 0);
  const totalEntries = computed(() => stats.value?.totalEntries || 0);
  const satisfactionScore = computed(() => stats.value?.satisfactionScore || 0);
  const positiveRate = computed(() => {
    if (!stats.value || stats.value.totalEntries === 0) return 0;
    return (stats.value.positiveCount / stats.value.totalEntries) * 100;
  });
  const negativeRate = computed(() => {
    if (!stats.value || stats.value.totalEntries === 0) return 0;
    return (stats.value.negativeCount / stats.value.totalEntries) * 100;
  });

  const topIssues = computed(() => {
    if (!stats.value) return [];
    return Object.entries(stats.value.issueFrequency)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([issue, count]) => ({ issue: issue as FeedbackIssue, count }));
  });

  // Actions
  async function submitFeedback(params: {
    queryId: string;
    projectId?: string;
    query: string;
    response: string;
    rating: FeedbackRating;
    issues?: FeedbackIssue[];
    comment?: string;
  }): Promise<boolean> {
    isSubmitting.value = true;
    error.value = null;

    try {
      const response = await fetch(API_BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });

      if (!response.ok) {
        throw new Error(`Failed to submit feedback: ${response.statusText}`);
      }

      const entry: FeedbackEntry = await response.json();
      entries.value.unshift(entry);
      return true;
    } catch (err) {
      error.value = err instanceof Error ? err.message : "Unknown error";
      return false;
    } finally {
      isSubmitting.value = false;
    }
  }

  async function loadEntries(filter?: FeedbackFilter): Promise<FeedbackEntry[]> {
    isLoading.value = true;
    error.value = null;

    try {
      const params = new URLSearchParams();
      const f = filter || currentFilter.value;

      if (f.projectId) params.append("projectId", f.projectId);
      if (f.rating) params.append("rating", f.rating);
      if (f.limit) params.append("limit", String(f.limit));

      const response = await fetch(`${API_BASE}?${params.toString()}`);

      if (!response.ok) {
        throw new Error(`Failed to load entries: ${response.statusText}`);
      }

      const data: FeedbackEntry[] = await response.json();
      entries.value = data;
      return data;
    } catch (err) {
      error.value = err instanceof Error ? err.message : "Unknown error";
      return [];
    } finally {
      isLoading.value = false;
    }
  }

  async function loadStats(projectId?: string): Promise<FeedbackStats | null> {
    try {
      const params = new URLSearchParams();
      if (projectId) params.append("projectId", projectId);
      params.append("days", "30");

      const response = await fetch(`${API_BASE}/stats?${params.toString()}`);

      if (!response.ok) return null;

      const data: FeedbackStats = await response.json();
      stats.value = data;
      return data;
    } catch (err) {
      console.error("Failed to load stats:", err);
      return null;
    }
  }

  async function loadSuggestions(projectId?: string): Promise<OptimizationSuggestion[]> {
    try {
      const params = new URLSearchParams();
      if (projectId) params.append("projectId", projectId);

      const response = await fetch(`${API_BASE}/suggestions?${params.toString()}`);

      if (!response.ok) return [];

      const data: OptimizationSuggestion[] = await response.json();
      suggestions.value = data;
      return data;
    } catch (err) {
      console.error("Failed to load suggestions:", err);
      return [];
    }
  }

  async function exportFeedback(format: "json" | "csv" | "markdown"): Promise<string | null> {
    try {
      const params = new URLSearchParams();
      params.append("format", format);

      const response = await fetch(`${API_BASE}/export?${params.toString()}`);

      if (!response.ok) return null;

      const blob = await response.blob();
      return URL.createObjectURL(blob);
    } catch (err) {
      console.error("Failed to export feedback:", err);
      return null;
    }
  }

  function updateFilter(filter: FeedbackFilter) {
    currentFilter.value = { ...currentFilter.value, ...filter };
  }

  function clearError() {
    error.value = null;
  }

  return {
    // State
    entries,
    stats,
    suggestions,
    isSubmitting,
    isLoading,
    error,
    currentFilter,
    // Getters
    hasEntries,
    totalEntries,
    satisfactionScore,
    positiveRate,
    negativeRate,
    topIssues,
    // Actions
    submitFeedback,
    loadEntries,
    loadStats,
    loadSuggestions,
    exportFeedback,
    updateFilter,
    clearError,
  };
});
