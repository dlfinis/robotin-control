/**
 * Agent Store - Pinia
 *
 * State management for Agent Mode
 */

import { defineStore } from "pinia";
import { ref, computed } from "vue";
import type {
  AgentTask,
  AgentResult,
  AgentStep,
  AgentStreamChunk,
  AgentStatus,
  AgentTool,
} from "@/types/agent";
import { AGENT_TOOLS } from "@/types/agent";

const API_BASE = "/api/agent";

export const useAgentStore = defineStore("agent", () => {
  // State
  const isProcessing = ref(false);
  const currentTask = ref<AgentTask | null>(null);
  const currentResult = ref<AgentResult | null>(null);
  const currentSteps = ref<AgentStep[]>([]);
  const error = ref<string | null>(null);
  const availableTools = ref<AgentTool[]>(AGENT_TOOLS);

  // Getters
  const status = computed<AgentStatus>(() => ({
    isProcessing: isProcessing.value,
    currentStep: currentSteps.value[currentSteps.value.length - 1]?.type,
    stepNumber: currentSteps.value.length,
    totalSteps: currentTask.value?.maxSteps || 10,
    progress: Math.min(
      (currentSteps.value.length / (currentTask.value?.maxSteps || 10)) * 100,
      100
    ),
    message: getStatusMessage(),
  }));

  const hasResult = computed(() => currentResult.value !== null);
  const hasError = computed(() => error.value !== null);

  function getStatusMessage(): string {
    if (!isProcessing.value) return "Ready";
    const lastStep = currentSteps.value[currentSteps.value.length - 1];
    if (!lastStep) return "Starting...";
    return `Step ${currentSteps.value.length}: ${lastStep.type}...`;
  }

  // Actions
  async function analyze(
    query: string,
    projectId: string,
    options: { maxSteps?: number; stream?: boolean } = {}
  ): Promise<AgentResult | null> {
    isProcessing.value = true;
    error.value = null;
    currentSteps.value = [];
    currentResult.value = null;

    try {
      const response = await fetch(`${API_BASE}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query,
          projectId,
          maxSteps: options.maxSteps || 10,
          stream: options.stream ?? false,
        }),
      });

      if (!response.ok) {
        throw new Error(`Agent request failed: ${response.statusText}`);
      }

      const result: AgentResult = await response.json();
      currentResult.value = result;
      return result;
    } catch (err) {
      error.value = err instanceof Error ? err.message : "Unknown error";
      return null;
    } finally {
      isProcessing.value = false;
    }
  }

  async function* analyzeStream(
    query: string,
    projectId: string,
    options: { maxSteps?: number } = {}
  ): AsyncGenerator<AgentStreamChunk, void, unknown> {
    isProcessing.value = true;
    error.value = null;
    currentSteps.value = [];
    currentResult.value = null;

    try {
      const response = await fetch(`${API_BASE}/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query,
          projectId,
          maxSteps: options.maxSteps || 10,
        }),
      });

      if (!response.ok) {
        throw new Error(`Agent stream request failed: ${response.statusText}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No response body");

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6);
            if (data === "[DONE]") continue;

            try {
              const chunk: AgentStreamChunk = JSON.parse(data);

              // Update state based on chunk type
              if (chunk.type === "step" && chunk.step) {
                currentSteps.value.push(chunk.step);
              }
              if (chunk.type === "complete" && chunk.result) {
                currentResult.value = chunk.result;
              }

              yield chunk;
            } catch (e) {
              console.error("Failed to parse chunk:", data);
            }
          }
        }
      }
    } catch (err) {
      error.value = err instanceof Error ? err.message : "Unknown error";
      throw err;
    } finally {
      isProcessing.value = false;
    }
  }

  function clearResult() {
    currentResult.value = null;
    currentSteps.value = [];
    error.value = null;
  }

  function clearError() {
    error.value = null;
  }

  return {
    // State
    isProcessing,
    currentTask,
    currentResult,
    currentSteps,
    error,
    availableTools,
    // Getters
    status,
    hasResult,
    hasError,
    // Actions
    analyze,
    analyzeStream,
    clearResult,
    clearError,
  };
});
