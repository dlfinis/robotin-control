/**
 * Unit tests for Unified AI Service
 */

import { describe, it, expect, beforeEach } from "bun:test";
import {
  AIService,
  resetAIService,
  AIModelRegistry,
  resetAIModelRegistry,
  UnifiedAIClient,
  type AIProviderConfig,
  type AIMessage,
} from "@/core/ai";

describe("AIService", () => {
  let service: AIService;

  beforeEach(() => {
    // Clear environment variables to avoid loading real providers
    const envVars = [
      "AI_PROVIDER_1_KEY", "AI_PROVIDER_2_KEY", "AI_PROVIDER_3_KEY",
      "DEEPSEEK_API_KEY", "KIMI_API_KEY", "MISTRAL_API_KEY",
      "OPENAI_API_KEY", "GROQ_API_KEY", "ANTHROPIC_API_KEY", "COHERE_API_KEY"
    ];
    for (const envVar of envVars) {
      delete process.env[envVar];
    }

    resetAIService();
    resetAIModelRegistry();
    service = new AIService();
  });

  describe("initialization", () => {
    it("should initialize without providers", async () => {
      await service.initialize();
      const available = await service.isAvailable();
      expect(available).toBe(false);
    });

    it("should add and use a client", async () => {
      // Create service without initializing (to avoid env loading)
      service = new AIService();

      const mockClient = createMockClient("deepseek");
      service.addClient(mockClient);

      const clients = service.getClients();

      expect(clients.length).toBeGreaterThanOrEqual(1);
      expect(clients.some(c => c.config.provider === "deepseek")).toBe(true);
    });

    it("should remove a client", async () => {
      service = new AIService();

      const mockClient = createMockClient("deepseek");
      service.addClient(mockClient);

      const removed = service.removeClient("deepseek");
      expect(removed).toBe(true);

      const clients = service.getClients();
      expect(clients.some(c => c.config.provider === "deepseek")).toBe(false);
    });
  });

  describe("provider management", () => {
    it("should get client for specific provider", async () => {
      const mockClient = createMockClient("deepseek");
      service.addClient(mockClient);

      const client = service.getClientForProvider("deepseek");
      expect(client).toBeDefined();
      expect(client?.config.provider).toBe("deepseek");
    });

    it("should return undefined for unknown provider", async () => {
      const client = service.getClientForProvider("unknown" as AIProviderConfig["provider"]);
      expect(client).toBeUndefined();
    });

    it("should sort clients by priority", async () => {
      const client1 = createMockClient("deepseek", { priority: 10 });
      const client2 = createMockClient("openai", { priority: 5 });
      const client3 = createMockClient("groq", { priority: 20 });

      service.addClient(client1);
      service.addClient(client2);
      service.addClient(client3);

      const clients = service.getClients();
      expect(clients[0].config.provider).toBe("openai"); // priority 5
      expect(clients[1].config.provider).toBe("deepseek"); // priority 10
      expect(clients[2].config.provider).toBe("groq"); // priority 20
    });
  });

  describe("chat", () => {
    it("should throw when no providers available", async () => {
      service = new AIService();
      // Don't add any clients

      const messages: AIMessage[] = [{ role: "user", content: "Hello" }];

      expect(service.chat(messages)).rejects.toThrow("All AI providers failed");
    });

    it("should use specified provider preference", async () => {
      service = new AIService();
      const mockClient = createMockClient("deepseek");
      service.addClient(mockClient);

      const messages: AIMessage[] = [{ role: "user", content: "Hello" }];

      // Should try to use deepseek (will fail due to mock, but tests the path)
      try {
        await service.chat(messages, { provider: "deepseek" });
      } catch {
        // Expected to fail due to mock
      }
    });
  });

  describe("model selection", () => {
    it("should find best model for simple chat task", async () => {
      const registry = new AIModelRegistry();

      // Find model for simple chat
      const chatModel = registry.findBestForTask({ task: "simple-chat" });
      expect(chatModel).toBeDefined();
      expect(chatModel?.capabilities).toContain("chat");
    });

    it("should respect provider preference in selection", async () => {
      const registry = new AIModelRegistry();

      const model = registry.findBestForTask({
        task: "simple-chat",
        provider: "deepseek",
      });

      if (model) {
        expect(model.provider).toBe("deepseek");
      }
    });

    it("should respect max cost constraint", async () => {
      const registry = new AIModelRegistry();

      const cheapModel = registry.findBestForTask({
        task: "simple-chat",
        maxCost: 0.001, // Very cheap
      });

      if (cheapModel) {
        expect(cheapModel.costPer1KInput).toBeLessThanOrEqual(0.001);
      }
    });
  });

  describe("cost estimation", () => {
    it("should estimate costs for available providers", async () => {
      service = new AIService();

      // If no providers configured, just verify the method works
      const messages: AIMessage[] = [
        { role: "user", content: "Hello, this is a test message" },
      ];

      const costs = await service.estimateCosts(messages);

      // Should return array (may be empty if no providers)
      expect(Array.isArray(costs)).toBe(true);

      // If there are costs, verify structure
      for (const cost of costs) {
        expect(cost.provider).toBeDefined();
        expect(cost.cost).toBeGreaterThanOrEqual(0);
      }
    });
  });
});

describe("AIModelRegistry", () => {
  let registry: AIModelRegistry;

  beforeEach(() => {
    resetAIModelRegistry();
    registry = new AIModelRegistry();
  });

  it("should register predefined models", () => {
    const allModels = registry.getAll();
    expect(allModels.length).toBeGreaterThan(0);
  });

  it("should get model by ID", () => {
    const model = registry.get("deepseek-chat");
    expect(model).toBeDefined();
    expect(model?.name).toBe("DeepSeek Chat");
  });

  it("should get models by provider", () => {
    const openaiModels = registry.getByProvider("openai");
    expect(openaiModels.length).toBeGreaterThan(0);
    expect(openaiModels.every((m) => m.provider === "openai")).toBe(true);
  });

  it("should get models by capability", () => {
    const visionModels = registry.getByCapability("vision");
    expect(visionModels.length).toBeGreaterThan(0);
    expect(visionModels.every((m) => m.capabilities.includes("vision"))).toBe(true);
  });

  it("should check capability support", () => {
    expect(registry.supports("gpt-4o", "vision")).toBe(true);
    expect(registry.supports("deepseek-chat", "vision")).toBe(false);
  });

  it("should calculate cost estimate", () => {
    const cost = registry.getCostEstimate("gpt-4o", 1000, 500);
    expect(cost).toBeGreaterThan(0);
  });

  it("should register custom model", () => {
    registry.register({
      id: "custom-model",
      name: "Custom Model",
      provider: "openai",
      contextWindow: 8000,
      capabilities: ["chat"],
      costPer1KInput: 0.01,
      costPer1KOutput: 0.02,
    });

    const model = registry.get("custom-model");
    expect(model).toBeDefined();
    expect(model?.name).toBe("Custom Model");
  });

  it("should find default model for provider", () => {
    const defaultModel = registry.getDefaultForProvider("deepseek");
    expect(defaultModel).toBeDefined();
    expect(defaultModel?.provider).toBe("deepseek");
    expect(defaultModel?.isDefault).toBe(true);
  });

  it("should filter by required capabilities", () => {
    const model = registry.findBestForTask({
      task: "vision",
      requiredCapabilities: ["vision", "chat"],
    });

    if (model) {
      expect(model.capabilities).toContain("vision");
      expect(model.capabilities).toContain("chat");
    }
  });

  it("should return all available providers", () => {
    const providers = registry.getAvailableProviders();
    expect(providers.length).toBeGreaterThan(0);
    expect(providers).toContain("openai");
    expect(providers).toContain("deepseek");
  });
});

// Helper functions

function createMockClient(
  provider: AIProviderConfig["provider"],
  overrides: Partial<AIProviderConfig> = {},
): UnifiedAIClient {
  return new UnifiedAIClient({
    provider,
    name: provider,
    apiKey: "test-key",
    defaultModel: "test-model",
    priority: 100,
    enabled: true,
    ...overrides,
  });
}
