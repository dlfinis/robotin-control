import { ref, computed } from 'vue';
import { defineStore } from 'pinia';

export type PersonalityType = 'alfred' | 'tars' | 'guide' | 'jarvis' | 'kitt' | 'custom';

export interface PersonalityTraits {
  formality: number;
  humor: number;
  enthusiasm: number;
  creativity: number;
  directness: number;
}

export interface PersonalityInfo {
  type: PersonalityType;
  name: string;
  description: string;
  icon: string;
  color: string;
  traits: PersonalityTraits;
}

export interface PersonalityState {
  global: PersonalityType;
  current: PersonalityInfo | null;
  presets: PersonalityInfo[];
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3456';

export const usePersonalityStore = defineStore('personality', () => {
  // State
  const globalPersonality = ref<PersonalityType>('alfred');
  const currentPersonality = ref<PersonalityInfo | null>(null);
  const presets = ref<PersonalityInfo[]>([]);
  const sessionPersonalities = ref<Record<string, PersonalityType>>({});
  const isLoading = ref(false);
  const error = ref<string | null>(null);

  // Getters
  const getSessionPersonality = computed(() => (sessionId: string) => {
    return sessionPersonalities.value[sessionId] || globalPersonality.value;
  });

  const currentPersonalityName = computed(() => {
    return currentPersonality.value?.name || 'Alfred';
  });

  // Actions
  async function fetchPersonalities(sessionId?: string) {
    isLoading.value = true;
    error.value = null;
    try {
      const url = new URL(`${API_URL}/api/settings/personality`);
      if (sessionId) url.searchParams.set('sessionId', sessionId);
      
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error('Failed to fetch personalities');
      
      const data = await response.json();
      globalPersonality.value = data.global;
      currentPersonality.value = data.current;
      presets.value = data.presets;
      return data;
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Unknown error';
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  async function setGlobalPersonality(type: PersonalityType) {
    isLoading.value = true;
    error.value = null;
    try {
      const response = await fetch(`${API_URL}/api/settings/personality`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type }),
      });
      if (!response.ok) throw new Error('Failed to update personality');
      
      const data = await response.json();
      globalPersonality.value = type;
      // Refresh current personality
      await fetchPersonalities();
      return data;
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Unknown error';
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  async function setSessionPersonality(sessionId: string, type: PersonalityType) {
    isLoading.value = true;
    error.value = null;
    try {
      const response = await fetch(`${API_URL}/api/sessions/${sessionId}/personality`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type }),
      });
      if (!response.ok) throw new Error('Failed to update session personality');
      
      const data = await response.json();
      sessionPersonalities.value[sessionId] = type;
      return data;
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Unknown error';
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  async function fetchSessionPersonality(sessionId: string) {
    try {
      const response = await fetch(`${API_URL}/api/sessions/${sessionId}/personality`);
      if (!response.ok) throw new Error('Failed to fetch session personality');
      
      const data = await response.json();
      sessionPersonalities.value[sessionId] = data.type;
      return data;
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Unknown error';
      return null;
    }
  }

  function clearSessionPersonality(sessionId: string) {
    delete sessionPersonalities.value[sessionId];
  }

  // Personality descriptions for UI
  const personalityQuotes: Record<PersonalityType, string> = {
    alfred: '"A challenging prospect, sir. Allow me to illuminate the details."',
    tars: 'Probability of helpful response: 97%. Adjusting humor setting...',
    guide: 'Don\'t panic! The answer is surprisingly simple. Or complex. Both, really.',
    jarvis: 'Analysis complete. I\'ve taken the liberty of preparing several insights.',
    kitt: 'My sensors indicate this requires immediate attention. Probability of success: high.',
    custom: 'Your custom-configured assistant, ready to serve.',
  };

  const personalityTags: Record<PersonalityType, string[]> = {
    alfred: ['Elegante', 'Ingenio seco', 'Leal', 'Británico'],
    tars: ['Directo', 'Humor ajustable', 'Deadpán', 'Táctico'],
    guide: ['Excéntrico', 'Optimista', 'Enciclopédico', 'Divertido'],
    jarvis: ['Eficiente', 'Refinado', 'Anticipatorio', 'Preciso'],
    kitt: ['Protector', 'Analítico', 'Confiado', 'Técnico'],
    custom: ['Personalizable', 'Adaptable', 'Único'],
  };

  return {
    globalPersonality,
    currentPersonality,
    presets,
    sessionPersonalities,
    isLoading,
    error,
    getSessionPersonality,
    currentPersonalityName,
    fetchPersonalities,
    setGlobalPersonality,
    setSessionPersonality,
    fetchSessionPersonality,
    clearSessionPersonality,
    personalityQuotes,
    personalityTags,
  };
});
