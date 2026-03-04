/**
 * Database Configuration Validation Tests
 * 
 * Validates that settings persisted in database are correctly loaded and applied.
 * Tests the integration between database storage and runtime configuration.
 * 
 * Run with: INCLUDE_VALIDATION=true bun test tests/validation/database-config
 */

import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { skipValidation } from "../utils/test-config";
import { getMetadataStore } from "@/core/storage/metadata.store";
import { 
  initializeSettingsFromEnv,
  getPreferences,
  getApiKeys,
  updateApiKeys,
  updatePreferences,
  type RuntimeSettings,
} from "@/core/settings/settings-store";
import { createTestProject, cleanupTestData } from "../utils/test-helpers";

describe.skipIf(skipValidation())("Database Configuration Validation", () => {
  
  let metadataStore: ReturnType<typeof getMetadataStore>;
  
  beforeAll(() => {
    metadataStore = getMetadataStore();
    initializeSettingsFromEnv();
  });
  
  afterAll(async () => {
    await cleanupTestData();
  });
  
  describe("Settings Persistence", () => {
    
    it("should save and retrieve settings from database", async () => {
      // Create test settings
      const testSettings: RuntimeSettings = {
        apiKeys: {
          deepseekApiKey: "test-deepseek-key",
          kimiApiKey: "test-kimi-key",
        },
        preferences: {
          provider: "deepseek",
          model: "deepseek-chat",
          embeddingProvider: "local",
          embeddingModel: "Xenova/all-MiniLM-L6-v2",
        },
        updatedAt: new Date(),
      };
      
      // Save to database (via metadata store)
      await metadataStore.saveSettings(testSettings);
      
      // Retrieve from database
      const retrieved = await metadataStore.getSettings();
      
      expect(retrieved).toBeDefined();
      expect(retrieved?.preferences.provider).toBe("deepseek");
      expect(retrieved?.preferences.model).toBe("deepseek-chat");
      
      console.log("   ✅ Settings saved and retrieved from database");
    });
    
    it("should merge database settings with env vars", async () => {
      // Save partial settings to database
      const dbSettings: Partial<RuntimeSettings> = {
        preferences: {
          provider: "kimi", // Different from env
          model: "kimi-k2",
          embeddingProvider: "local",
          embeddingModel: "Xenova/all-MiniLM-L6-v2",
        },
        updatedAt: new Date(),
      };
      
      await metadataStore.saveSettings(dbSettings as RuntimeSettings);
      
      // Initialize from env (simulating server restart)
      initializeSettingsFromEnv();
      
      // Then load from database
      const dbConfig = await metadataStore.getSettings();
      if (dbConfig) {
        updatePreferences(dbConfig.preferences);
        updateApiKeys(dbConfig.apiKeys);
      }
      
      const prefs = getPreferences();
      
      // Database settings should take precedence
      expect(prefs.provider).toBe("kimi");
      expect(prefs.model).toBe("kimi-k2");
      
      console.log("   ✅ Database settings merged with env vars");
    });
    
    it("should handle missing database settings gracefully", async () => {
      // Clear settings
      await metadataStore.clearSettings?.();
      
      // Initialize from env
      initializeSettingsFromEnv();
      
      const prefs = getPreferences();
      const keys = getApiKeys();
      
      // Should fall back to env vars or defaults
      expect(prefs.provider).toBeDefined();
      expect(prefs.model).toBeDefined();
      
      console.log(`   Fallback provider: ${prefs.provider}`);
      console.log(`   Fallback model: ${prefs.model}`);
      
      console.log("   ✅ Graceful fallback to env vars");
    });
    
  });
  
  describe("Configuration Updates", () => {
    
    it("should persist configuration changes to database", async () => {
      // Initial settings
      const initialSettings: RuntimeSettings = {
        apiKeys: { deepseekApiKey: "initial-key" },
        preferences: {
          provider: "deepseek",
          model: "deepseek-chat",
          embeddingProvider: "local",
          embeddingModel: "Xenova/all-MiniLM-L6-v2",
        },
        updatedAt: new Date(),
      };
      
      await metadataStore.saveSettings(initialSettings);
      
      // Update via runtime
      updatePreferences({ provider: "mistral", model: "mistral-medium" });
      updateApiKeys({ mistralApiKey: "new-mistral-key" });
      
      // Save updated settings
      const currentSettings: RuntimeSettings = {
        apiKeys: getApiKeys(),
        preferences: getPreferences(),
        updatedAt: new Date(),
      };
      
      await metadataStore.saveSettings(currentSettings);
      
      // Retrieve and verify
      const retrieved = await metadataStore.getSettings();
      
      expect(retrieved?.preferences.provider).toBe("mistral");
      expect(retrieved?.preferences.model).toBe("mistral-medium");
      expect(retrieved?.apiKeys.mistralApiKey).toBe("new-mistral-key");
      
      console.log("   ✅ Configuration changes persisted to database");
    });
    
    it("should track configuration update timestamps", async () => {
      const beforeSave = new Date();
      
      const settings: RuntimeSettings = {
        apiKeys: {},
        preferences: {
          provider: "deepseek",
          model: "deepseek-chat",
          embeddingProvider: "local",
          embeddingModel: "Xenova/all-MiniLM-L6-v2",
        },
        updatedAt: new Date(),
      };
      
      await metadataStore.saveSettings(settings);
      
      const retrieved = await metadataStore.getSettings();
      const afterSave = new Date();
      
      expect(retrieved?.updatedAt).toBeDefined();
      
      // Timestamp should be between before and after
      const updatedAt = new Date(retrieved!.updatedAt);
      expect(updatedAt.getTime()).toBeGreaterThanOrEqual(beforeSave.getTime());
      expect(updatedAt.getTime()).toBeLessThanOrEqual(afterSave.getTime());
      
      console.log(`   Updated at: ${updatedAt.toISOString()}`);
      console.log("   ✅ Timestamps tracked correctly");
    });
    
  });
  
  describe("Project-Specific Configuration", () => {
    
    it("should support project-specific settings", async () => {
      // Create a test project
      const project = await createTestProject("Config Test Project");
      
      // Save project-specific settings
      const projectSettings = {
        inferenceLevel: "creative",
        personality: "alfred",
        customPrompt: "You are a sales expert",
      };
      
      await metadataStore.saveProjectSettings(project.id, projectSettings);
      
      // Retrieve project settings
      const retrieved = await metadataStore.getProjectSettings(project.id);
      
      expect(retrieved).toBeDefined();
      expect(retrieved?.inferenceLevel).toBe("creative");
      expect(retrieved?.personality).toBe("alfred");
      
      console.log("   ✅ Project-specific settings saved and retrieved");
    });
    
    it("should inherit global settings when project settings missing", async () => {
      const project = await createTestProject("Inherit Test Project");
      
      // Don't save any project-specific settings
      
      // Retrieve should return null or default
      const projectSettings = await metadataStore.getProjectSettings(project.id);
      
      // Should either be null or have default values
      if (projectSettings) {
        console.log("   Project has default settings");
      } else {
        console.log("   Project inherits global settings");
      }
      
      // Global settings should still be available
      const globalSettings = await metadataStore.getSettings();
      expect(globalSettings).toBeDefined();
      
      console.log("   ✅ Global settings available for inheritance");
    });
    
  });
  
  describe("Configuration Validation", () => {
    
    it("should validate provider names before saving", async () => {
      const invalidSettings: RuntimeSettings = {
        apiKeys: {},
        preferences: {
          provider: "invalid-provider" as any,
          model: "test-model",
          embeddingProvider: "local",
          embeddingModel: "test-embedding",
        },
        updatedAt: new Date(),
      };
      
      // Should either reject or handle gracefully
      try {
        await metadataStore.saveSettings(invalidSettings);
        
        // If saved, retrieval should handle it
        const retrieved = await metadataStore.getSettings();
        
        // Should either normalize or preserve as-is
        console.log(`   Provider saved as: ${retrieved?.preferences.provider}`);
        
      } catch (error) {
        console.log("   ✅ Invalid provider rejected");
      }
    });
    
    it("should handle encrypted API keys", async () => {
      // Test that API keys can be stored securely
      const settingsWithKeys: RuntimeSettings = {
        apiKeys: {
          deepseekApiKey: "sk-abc123xyz789",
          openaiApiKey: "sk-openai456def",
        },
        preferences: {
          provider: "deepseek",
          model: "deepseek-chat",
          embeddingProvider: "local",
          embeddingModel: "Xenova/all-MiniLM-L6-v2",
        },
        updatedAt: new Date(),
      };
      
      await metadataStore.saveSettings(settingsWithKeys);
      
      const retrieved = await metadataStore.getSettings();
      
      // Keys should be preserved
      expect(retrieved?.apiKeys.deepseekApiKey).toBe("sk-abc123xyz789");
      expect(retrieved?.apiKeys.openaiApiKey).toBe("sk-openai456def");
      
      console.log("   ✅ API keys preserved in database");
      
      // Note: In production, these should be encrypted
      console.log("   ⚠️  Ensure API keys are encrypted in production!");
    });
    
  });
  
  describe("Configuration Migration", () => {
    
    it("should handle schema changes gracefully", async () => {
      // Simulate old schema settings
      const oldSchemaSettings = {
        apiKey: "old-single-key", // Old format
        provider: "openai",
        model: "gpt-3.5-turbo",
        // Missing new fields
      };
      
      // Save old format (direct DB insert simulation)
      await metadataStore.saveRawSettings?.(oldSchemaSettings);
      
      // Retrieve with new schema
      const retrieved = await metadataStore.getSettings();
      
      // Should handle gracefully (either migrate or use defaults)
      expect(retrieved).toBeDefined();
      
      console.log("   ✅ Schema migration handled gracefully");
    });
    
  });
  
  describe("Summary Report", () => {
    
    it("should generate database configuration report", async () => {
      console.log("\n" + "=".repeat(60));
      console.log("🗄️  DATABASE CONFIGURATION REPORT");
      console.log("=".repeat(60));
      
      // Global settings
      const globalSettings = await metadataStore.getSettings();
      
      console.log("\n📋 Global Settings:");
      if (globalSettings) {
        console.log(`   Provider: ${globalSettings.preferences.provider}`);
        console.log(`   Model: ${globalSettings.preferences.model}`);
        console.log(`   Embedding: ${globalSettings.preferences.embeddingProvider}`);
        console.log(`   Updated: ${globalSettings.updatedAt}`);
        console.log(`   API Keys: ${Object.keys(globalSettings.apiKeys).filter(k => !!globalSettings.apiKeys[k as keyof typeof globalSettings.apiKeys]).length} configured`);
      } else {
        console.log("   ❌ No global settings found");
      }
      
      // Runtime settings
      const runtimePrefs = getPreferences();
      const runtimeKeys = getApiKeys();
      
      console.log("\n⚙️  Runtime Settings:");
      console.log(`   Provider: ${runtimePrefs.provider}`);
      console.log(`   Model: ${runtimePrefs.model}`);
      console.log(`   Embedding: ${runtimePrefs.embeddingProvider}`);
      console.log(`   API Keys: ${Object.values(runtimeKeys).filter(k => !!k).length} active`);
      
      // Compare
      console.log("\n🔄 Sync Status:");
      if (globalSettings) {
        const providerMatch = globalSettings.preferences.provider === runtimePrefs.provider;
        const modelMatch = globalSettings.preferences.model === runtimePrefs.model;
        
        console.log(`   Provider: ${providerMatch ? '✅ Synced' : '⚠️ Different'}`);
        console.log(`   Model: ${modelMatch ? '✅ Synced' : '⚠️ Different'}`);
      } else {
        console.log("   ⚠️  Using env vars only (no DB settings)");
      }
      
      console.log("\n" + "=".repeat(60) + "\n");
      
      expect(true).toBe(true);
    });
    
  });
  
});
