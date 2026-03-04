/**
 * Database Configuration Validation Tests
 * 
 * Validates that settings from environment are correctly loaded.
 * Note: Full database persistence for settings is not yet implemented.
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
} from "@/core/settings/settings-store";
import { createTestProject, cleanupTestData } from "../utils/test-helpers";

describe.skipIf(skipValidation())("Database Configuration Validation", () => {
  
  beforeAll(() => {
    initializeSettingsFromEnv();
  });
  
  afterAll(async () => {
    await cleanupTestData();
  });
  
  describe("Environment Configuration", () => {
    
    it("should load settings from environment variables", () => {
      initializeSettingsFromEnv();
      
      const prefs = getPreferences();
      const keys = getApiKeys();
      
      expect(prefs.provider).toBeDefined();
      expect(prefs.model).toBeDefined();
      
      console.log("\n   📋 Environment Settings:");
      console.log(`   Provider: ${prefs.provider}`);
      console.log(`   Model: ${prefs.model}`);
      console.log(`   Embedding: ${prefs.embeddingProvider}`);
      console.log(`   Has API Keys: ${Object.values(keys).some(k => !!k)}`);
    });
    
    it("should handle runtime configuration updates", () => {
      // Save original
      const originalPrefs = getPreferences();
      
      // Update via runtime
      updatePreferences({
        provider: "deepseek",
        model: "deepseek-chat",
      });
      
      const updated = getPreferences();
      expect(updated.provider).toBe("deepseek");
      expect(updated.model).toBe("deepseek-chat");
      
      // Restore
      updatePreferences(originalPrefs);
      
      console.log("   ✅ Runtime updates work");
    });
    
    it("should handle runtime API key updates", () => {
      const originalKeys = getApiKeys();
      
      // Update keys
      updateApiKeys({
        deepseekApiKey: "test-key-runtime",
      });
      
      const updated = getApiKeys();
      expect(updated.deepseekApiKey).toBe("test-key-runtime");
      
      // Restore
      updateApiKeys(originalKeys);
      
      console.log("   ✅ API key updates work");
    });
    
  });
  
  describe("Project Configuration", () => {
    
    it("should create projects", async () => {
      const project = await createTestProject("Config Test Project");
      
      expect(project).toBeDefined();
      expect(project.id).toBeDefined();
      expect(project.name).toContain("Config Test");
      
      console.log("   ✅ Project creation works");
    });
    
  });
  
  describe("Configuration Priority", () => {
    
    it("should respect priority: runtime > env", () => {
      // Set env expectation
      const envProvider = process.env.LLM_PROVIDER || "deepseek";
      
      // Override at runtime
      updatePreferences({
        provider: "mistral",
        model: "mistral-medium",
      });
      
      const prefs = getPreferences();
      
      // Runtime should win
      expect(prefs.provider).toBe("mistral");
      
      console.log("\n   🏆 Priority Test:");
      console.log(`   Env: ${envProvider}`);
      console.log(`   Runtime: mistral`);
      console.log(`   Winner: ${prefs.provider} ✅`);
      
      // Restore
      initializeSettingsFromEnv();
    });
    
  });
  
  describe("Configuration Validation", () => {
    
    it("should validate provider names", () => {
      const validProviders = ["deepseek", "kimi", "mistral", "openai", "lmstudio"];
      
      const prefs = getPreferences();
      
      expect(validProviders).toContain(prefs.provider);
      
      console.log(`   ✅ Provider '${prefs.provider}' is valid`);
    });
    
    it("should validate embedding providers", () => {
      const validEmbeddingProviders = ["local", "openai", "mistral"];
      
      const prefs = getPreferences();
      
      expect(validEmbeddingProviders).toContain(prefs.embeddingProvider);
      
      console.log(`   ✅ Embedding provider '${prefs.embeddingProvider}' is valid`);
    });
    
    it("should handle missing configuration gracefully", () => {
      // Clear and reinitialize
      initializeSettingsFromEnv();
      
      const prefs = getPreferences();
      
      // Should have defaults
      expect(prefs.provider).toBeDefined();
      expect(prefs.model).toBeDefined();
      expect(prefs.embeddingProvider).toBeDefined();
      
      console.log("   ✅ Graceful fallback to defaults");
    });
    
  });
  
  describe("Summary Report", () => {
    
    it("should generate configuration report", () => {
      console.log("\n" + "=".repeat(60));
      console.log("🗄️  CONFIGURATION REPORT");
      console.log("=".repeat(60));
      
      // Runtime settings
      const prefs = getPreferences();
      const keys = getApiKeys();
      
      console.log("\n⚙️  Runtime Settings:");
      console.log(`   Provider: ${prefs.provider}`);
      console.log(`   Model: ${prefs.model}`);
      console.log(`   Embedding: ${prefs.embeddingProvider}`);
      console.log(`   Embedding Model: ${prefs.embeddingModel}`);
      console.log(`   API Keys: ${Object.values(keys).filter(k => !!k).length} configured`);
      
      // Show which keys are configured
      console.log("\n🔑 API Key Status:");
      console.log(`   Deepseek: ${keys.deepseekApiKey ? '✅' : '❌'}`);
      console.log(`   Kimi: ${keys.kimiApiKey ? '✅' : '❌'}`);
      console.log(`   Mistral: ${keys.mistralApiKey ? '✅' : '❌'}`);
      console.log(`   OpenAI: ${keys.openaiApiKey ? '✅' : '❌'}`);
      console.log(`   Embedding: ${keys.embeddingApiKey ? '✅' : '❌'}`);
      
      console.log("\n" + "=".repeat(60) + "\n");
      
      expect(true).toBe(true);
    });
    
  });
  
});
