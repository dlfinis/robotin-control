import { ref, computed } from 'vue';
import { defineStore } from 'pinia';

export type InferenceLevel = 'strict' | 'balanced' | 'creative';

export interface InferenceSettings {
  level: InferenceLevel;
  minChunkRelevance: number;
  minSimilarityThreshold: number;
  embeddingWeight: number;
  keywordWeight: number;
  allowInference: boolean;
  requireExplicitDefinitions: boolean;
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3456';

export const useSettingsStore = defineStore('settings', () => {
  // State
  const globalLevel = ref<InferenceLevel>('balanced');
  const sessionLevels = ref<Record<string, InferenceLevel>>({});
  const isLoading = ref(false);
  const error = ref<string | null>(null);

  // Getters
  const getSessionLevel = computed(() => (sessionId: string) => {
    return sessionLevels.value[sessionId] || globalLevel.value;
  });

  // Actions
  async function fetchGlobalSettings() {
    try {
      const response = await fetch(`${API_URL}/api/settings/inference`);
      if (!response.ok) throw new Error('Failed to fetch settings');
      const data = await response.json();
      globalLevel.value = data.global;
      return data;
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Unknown error';
      throw err;
    }
  }

  async function setGlobalLevel(level: InferenceLevel) {
    isLoading.value = true;
    error.value = null;
    try {
      const response = await fetch(`${API_URL}/api/settings/inference`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ level }),
      });
      if (!response.ok) throw new Error('Failed to update settings');
      const data = await response.json();
      globalLevel.value = level;
      return data;
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Unknown error';
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  async function setSessionLevel(sessionId: string, level: InferenceLevel) {
    isLoading.value = true;
    error.value = null;
    try {
      const response = await fetch(`${API_URL}/api/sessions/${sessionId}/inference`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ level }),
      });
      if (!response.ok) throw new Error('Failed to update session settings');
      const data = await response.json();
      sessionLevels.value[sessionId] = level;
      return data;
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Unknown error';
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  async function fetchSessionSettings(sessionId: string) {
    try {
      const response = await fetch(`${API_URL}/api/sessions/${sessionId}/inference`);
      if (!response.ok) throw new Error('Failed to fetch session settings');
      const data = await response.json();
      sessionLevels.value[sessionId] = data.level;
      return data;
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Unknown error';
      // Don't throw - session might not exist yet
      return null;
    }
  }

  function clearSessionLevel(sessionId: string) {
    delete sessionLevels.value[sessionId];
  }

  // Descriptions for each level
  const levelDescriptions: Record<InferenceLevel, string> = {
    strict: 'Solo información explícita en documentos',
    balanced: 'Permite inferencia de conceptos relacionados',
    creative: 'Síntesis amplia permitida',
  };

  return {
    globalLevel,
    sessionLevels,
    isLoading,
    error,
    getSessionLevel,
    fetchGlobalSettings,
    setGlobalLevel,
    setSessionLevel,
    fetchSessionSettings,
    clearSessionLevel,
    levelDescriptions,
  };
});
