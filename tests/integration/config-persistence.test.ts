/**
 * Configuration Persistence Integration Test
 * 
 * Validates the complete flow of configuration:
 * 1. Load from .env on startup
 * 2. Override with database settings
 * 3. Runtime updates via API
 * 4. Persistence back to database
 * 
 * Run with: INCLUDE_INTEGRATION=true bun test tests/integration/config-persistence
 */

import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { skipIntegration } from "../utils/test-config";
import { getMetadataStore } from "@/core/storage/metadata.store";
import { 
  initializeSettingsFromEnv,
  getPreferences,
  getApiKeys,
  updateApiKeys,
  updatePreferences,
} from "@/core/settings/settings-store";
import { getLLMService } from "@/core/llm/llm.service";

describe.skipIf(skipIntegration())("Configuration Persistence Flow", () => {
  
  beforeAll(() => {
    // Ensure clean state
    initializeSettingsFromEnv();
  });
  
  describe("Startup Configuration Flow", () => {
    
    it("should load configuration from .env on startup", () => {
      // This simulates server startup
      initializeSettingsFromEnv();
      
      const prefs = getPreferences();
      const keys = getApiKeys();
      
      // Should have configuration from env
      expect(prefs.provider).toBeDefined();
      expect(prefs.model).toBeDefined();
      
      console.log("\n   🚀 Startup Configuration:");
      console.log(`   Provider: ${prefs.provider}`);
      console.log(`   Model: ${prefs.model}`);
      console.log(`   Has API Key: ${Object.values(keys).some(k => !!k)}`);
      
      // Should match env vars
      expect(prefs.provider).toBe(process.env.LLM_PROVIDER || "deepseek");
    });
    
    it("should override env config with database config", async () => {
      const metadataStore = getMetadataStore();
      
      // Save different config in database
      const dbConfig = {
        apiKeys: getApiKeys(),
        preferences: {
          provider: "kimi" as const,
          model: "kimi-k2",
          embeddingProvider: "local" as const,
          embeddingModel: "Xenova/all-MiniLM-L6-v2",
        },
        updatedAt: new Date(),
      };
      
      await metadataStore.saveSettings(dbConfig);
      
      // Simulate server restart - first load env
      initializeSettingsFromEnv();
      
      // Then override with database
      const savedConfig = await metadataStore.getSettings();
      if (savedConfig) {
        updatePreferences(savedConfig.preferences);
        updateApiKeys(savedConfig.apiKeys);
      }
      
      const prefs = getPreferences();
      
      // Database config should take precedence
      expect(prefs.provider).toBe("kimi");
      expect(prefs.model).toBe("kimi-k2");
      
      console.log("\n   🗄️  Database Override:");
      console.log(`   Provider: ${prefs.provider}`);
      console.log(`   Model: ${prefs.model}`);
    });
    
  });
  
  describe("Runtime Configuration Updates", () => {
    
    it("should update configuration via runtime API", async () => {
      // Initial state
      const initialPrefs = getPreferences();
      console.log(`\n   Initial: ${initialPrefs.provider} / ${initialPrefs.model}`);
      
      // Update via runtime (simulating API call)
      updatePreferences({
        provider: "mistral",
        model: "mistral-medium",
      });
      
      const updatedPrefs = getPreferences();
      console.log(`   Updated: ${updatedPrefs.provider} / ${updatedPrefs.model}`);
      
      // Changes should be immediate
      expect(updatedPrefs.provider).toBe("mistral");
      expect(updatedPrefs.model).toBe("mistral-medium");
    });
    
    it("should persist runtime changes to database", async () => {
      const metadataStore = getMetadataStore();
      
      // Make runtime change
      updatePreferences({
        provider: "deepseek",
        model: "deepseek-coder",
      });
      
      updateApiKeys({
        deepseekApiKey: "runtime-updated-key",
      });
      
      // Persist to database
      const currentConfig = {
        apiKeys: getApiKeys(),
        preferences: getPreferences(),
        updatedAt: new Date(),
      };
      
      await metadataStore.saveSettings(currentConfig);
      
      // Verify persistence by loading fresh
      const saved = await metadataStore.getSettings();
      
      expect(saved?.preferences.provider).toBe("deepseek");
      expect(saved?.preferences.model).toBe("deepseek-coder");
      expect(saved?.apiKeys.deepseekApiKey).toBe("runtime-updated-key");
      
      console.log("\n   💾 Persisted to Database:");
      console.log(`   Provider: ${saved?.preferences.provider}`);
      console.log(`   Model: ${saved?.preferences.model}`);
    });
    
    it("should apply configuration changes to LLM service", async () => {
      const service = getLLMService();
      const prefs = getPreferences();
      
      console.log(`\n   🔧 Testing with provider: ${prefs.provider}`);
      
      // Configuration should be active
      const startTime = Date.now();
      
      try {
        const response = await service.generateResponse(
          "Responde 'CONFIG OK'",
          { temperature: 0 }
        );
        
        const duration = Date.now() - startTime;
        
        console.log(`   ✅ Response in ${duration}ms`);
        console.log(`   Model used: ${response.model}`);
        console.log(`   Provider: ${response.provider}`);
        
        // Response should indicate successful config
        expect(response.content).toBeDefined();
        expect(response.provider).toBe(prefs.provider);
        
      } catch (error) {
        console.error(`   ❌ Failed with current config:`, error);
        throw error;
      }
    }, 30000);
    
  });
  
  describe("Configuration Recovery", () => {
    
    it("should recover from corrupted database settings", async () => {
      const metadataStore = getMetadataStore();
      
      // Save corrupted settings
      const corruptedSettings = {
        apiKeys: {},
        preferences: {
          provider: "invalid",
          model: "",
          embeddingProvider: "invalid",
          embeddingModel: "",
        },
        updatedAt: new Date(),
      };
      
      await metadataStore.saveSettings(corruptedSettings as any);
      
      // Reset to env vars
      initializeSettingsFromEnv();
      
      const prefs = getPreferences();
      
      // Should have valid fallback
      expect(["deepseek", "kimi", "mistral", "openai", "lmstudio"]).toContain(prefs.provider);
      expect(prefs.model.length).toBeGreaterThan(0);
      
      console.log("\n   🔄 Recovered from corrupted settings:");
      console.log(`   Provider: ${prefs.provider}`);
      console.log(`   Model: ${prefs.model}`);
    });
    
    it("should handle missing database connection gracefully", () => {
      // Simulate missing DB by just using env vars
      initializeSettingsFromEnv();
      
      const prefs = getPreferences();
      const keys = getApiKeys();
      
      // Should still have configuration from env
      expect(prefs.provider).toBeDefined();
      expect(prefs.model).toBeDefined();
      
      console.log("\n   📄 Fallback to .env:");
      console.log(`   Provider: ${prefs.provider}`);
      console.log(`   Model: ${prefs.model}`);
      console.log(`   Has Keys: ${Object.values(keys).some(k => !!k)}`);
    });
    
  });
  
  describe("Configuration Priority Order", () => {
    
    it("should respect priority: runtime > database > env", async () => {
      const metadataStore = getMetadataStore();
      
      // 1. Set env var (lowest priority)
      const originalEnv = process.env.LLM_PROVIDER;
      process.env.LLM_PROVIDER = "openai";
      
      // 2. Save different config in database
      await metadataStore.saveSettings({
        apiKeys: {},
        preferences: {
          provider: "kimi",
          model: "kimi-k2",
          embeddingProvider: "local",
          embeddingModel: "test",
        },
        updatedAt: new Date(),
      });
      
      // 3. Make runtime change (highest priority)
      initializeSettingsFromEnv(); // Load env
      
      const dbConfig = await metadataStore.getSettings();
      if (dbConfig) {
        updatePreferences(dbConfig.preferences); // Override with DB
      }
      
      updatePreferences({ provider: "mistral", model: "mistral-large" }); // Runtime override
      
      const finalPrefs = getPreferences();
      
      // Runtime should win
      expect(finalPrefs.provider).toBe("mistral");
      expect(finalPrefs.model).toBe("mistral-large");
      
      console.log("\n   🏆 Priority Test:");
      console.log(`   Env: openai`);
      console.log(`   Database: kimi`);
      console.log(`   Runtime: mistral`);
      console.log(`   Winner: ${finalPrefs.provider} ✅`);
      
      // Restore env
      if (originalEnv) {
        process.env.LLM_PROVIDER = originalEnv;
      } else {
        delete process.env.LLM_PROVIDER;
      }
    });
    
  });
  
  describe("End-to-End Configuration Flow", () => {
    
    it("should complete full configuration lifecycle", async () => {
      const metadataStore = getMetadataStore();
      
      console.log("\n" + "=".repeat(50));
      console.log("🔄 FULL CONFIGURATION LIFECYCLE");
      console.log("=".repeat(50));
      
      // Step 1: Initial load from env
      console.log("\n1️⃣  Loading from .env...");
      initializeSettingsFromEnv();
      const envPrefs = getPreferences();
      console.log(`   Provider: ${envPrefs.provider}`);
      
      // Step 2: Override with database
      console.log("\n2️⃣  Loading from database...");
      const dbConfig = await metadataStore.getSettings();
      if (dbConfig) {
        updatePreferences(dbConfig.preferences);
        console.log(`   Provider: ${getPreferences().provider}`);
      } else {
        console.log("   No database config, using env");
      }
      
      // Step 3: Runtime update
      console.log("\n3️⃣  Runtime update...");
      updatePreferences({ provider: "deepseek", model: "deepseek-chat" });
      console.log(`   Provider: ${getPreferences().provider}`);
      
      // Step 4: Persist to database
      console.log("\n4️⃣  Persisting to database...");
      await metadataStore.saveSettings({
        apiKeys: getApiKeys(),
        preferences: getPreferences(),
        updatedAt: new Date(),
      });
      console.log("   Saved ✅");
      
      // Step 5: Verify with LLM call
      console.log("\n5️⃣  Testing with LLM...");
      const service = getLLMService();
      
      try {
        const response = await service.generateResponse(
          "OK",
          { temperature: 0 }
        );
        console.log(`   Response: ${response.content.substring(0, 30)}...`);
        console.log(`   Model: ${response.model}`);
        console.log("   Success ✅");
      } catch (error) {
        console.log("   Failed ❌");
        throw error;
      }
      
      console.log("\n" + "=".repeat(50));
      console.log("✅ LIFECYCLE COMPLETE");
      console.log("=".repeat(50) + "\n");
      
    }, 30000);
    
  });
  
});
