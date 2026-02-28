import { api } from './client';

export interface ApiKeysConfig {
  deepseekApiKey?: string;
  kimiApiKey?: string;
  mistralApiKey?: string;
  openaiApiKey?: string;
  embeddingApiKey?: string;
}

export interface ModelPreferences {
  provider: 'deepseek' | 'kimi' | 'mistral' | 'openai' | 'lmstudio';
  model: string;
  embeddingProvider: 'local' | 'openai' | 'mistral';
  embeddingModel: string;
}

export interface RuntimeSettings {
  apiKeys: {
    deepseekApiKey?: string;
    kimiApiKey?: string;
    mistralApiKey?: string;
    openaiApiKey?: string;
    embeddingApiKey?: string;
  };
  preferences: ModelPreferences;
  updatedAt: string;
}

export const settingsApi = {
  // Get all settings (API keys are masked)
  async getSettings(): Promise<RuntimeSettings> {
    const response = await api.get('/api/settings');
    return response.data;
  },

  // Update API keys
  async updateApiKeys(keys: Partial<ApiKeysConfig>): Promise<void> {
    await api.post('/api/settings/api-keys', keys);
  },

  // Update model preferences
  async updatePreferences(prefs: Partial<ModelPreferences>): Promise<void> {
    await api.post('/api/settings/preferences', prefs);
  },

  // Sync local settings with backend
  async syncSettings(localSettings: {
    apiUrl: string;
    provider: string;
    model: string;
    reasoning: boolean;
    theme: string;
    embeddingProvider: string;
    embeddingApiKey?: string;
  }): Promise<void> {
    // Sync API keys if present
    if (localSettings.embeddingApiKey) {
      await this.updateApiKeys({
        embeddingApiKey: localSettings.embeddingApiKey,
      });
    }

    // Sync preferences
    await this.updatePreferences({
      provider: localSettings.provider as ModelPreferences['provider'],
      model: localSettings.model,
      embeddingProvider: localSettings.embeddingProvider as ModelPreferences['embeddingProvider'],
    });
  },
};
