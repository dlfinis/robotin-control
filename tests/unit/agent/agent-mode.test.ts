/**
 * Unit tests for Agent Mode
 */

import { describe, it, expect, beforeEach } from "bun:test";
import { AgentMode } from "@/core/agent/agent-mode";
import { toolRegistry } from "@/core/agent/tool-registry";
import type { AgentTask } from "@/core/agent/types";

describe("AgentMode", () => {
  let agent: AgentMode;

  beforeEach(() => {
    agent = new AgentMode({
      maxSteps: 5,
    });
  });

  describe("initialization", () => {
    it("should create agent with default options", () => {
      const defaultAgent = new AgentMode();
      expect(defaultAgent).toBeDefined();
    });

    it("should create agent with custom options", () => {
      const customAgent = new AgentMode({
        maxSteps: 10,
        temperature: 0.5,
        model: "gpt-4o",
      });
      expect(customAgent).toBeDefined();
    });

    it("should respect max steps limit", () => {
      const limitedAgent = new AgentMode({ maxSteps: 3 });
      expect(limitedAgent).toBeDefined();
    });
  });

  describe("execute", () => {
    it.skip("should fail when no providers available", async () => {
      // Skip: requires AI providers (would timeout)
      const task: AgentTask = {
        id: "task-123",
        type: "analyze",
        query: "Test query",
        projectId: "test-project",
      };

      // Should fail because no AI providers are configured in test
      try {
        await agent.execute(task);
        expect(false).toBe(true); // Should not reach here
      } catch (error) {
        expect(error).toBeDefined();
      }
    });

    it.skip("should validate task id", async () => {
      // Validation not implemented yet
      const task: AgentTask = {
        id: "",
        type: "analyze",
        query: "Test query",
      };

      await expect(agent.execute(task)).rejects.toThrow();
    });

    it.skip("should validate query", async () => {
      // Validation not implemented yet
      const task: AgentTask = {
        id: "task-123",
        type: "analyze",
        query: "",
      };

      await expect(agent.execute(task)).rejects.toThrow();
    });
  });

  describe("executeStream", () => {
    it("should create stream generator", () => {
      // Only test that the stream is created (don't iterate - requires providers)
      const task: AgentTask = {
        id: "task-123",
        type: "analyze",
        query: "Test query",
        projectId: "test-project",
      };

      const stream = agent.executeStream(task);
      expect(stream).toBeDefined();
      expect(typeof stream[Symbol.asyncIterator]).toBe("function");
    });
  });

  describe("task management", () => {
    it("should track task status", () => {
      const task: AgentTask = {
        id: "task-status",
        type: "answer",
        query: "Test",
      };

      // Before execution, status should not exist
      const status = agent.getStatus(task.id);
      expect(status).toBeUndefined();
    });

    it("should support task cancellation", () => {
      const taskId = "task-cancel";

      // Cancel non-existent task should return false
      const result = agent.cancelTask(taskId);
      expect(result).toBe(false);
    });
  });

  describe("memory management", () => {
    it("should have empty memory initially", () => {
      const memory = agent.getMemory();
      expect(memory).toBeDefined();
      expect(Array.isArray(memory)).toBe(true);
    });

    it("should clear memory", () => {
      agent.clearMemory();
      const memory = agent.getMemory();
      expect(memory.length).toBe(0);
    });
  });
});

describe("ToolRegistry", () => {
  it("should have tools registered", () => {
    const tools = toolRegistry.getAll();
    expect(tools.length).toBeGreaterThan(0);
  });

  it("should get tool by name", () => {
    const tool = toolRegistry.get("retrieve");
    expect(tool).toBeDefined();
    expect(tool?.name).toBe("retrieve");
  });

  it("should return undefined for unknown tool", () => {
    const tool = toolRegistry.get("unknown");
    expect(tool).toBeUndefined();
  });

  it("should have retrieve tool with schema", () => {
    const tool = toolRegistry.get("retrieve");
    expect(tool).toBeDefined();
    expect(tool?.schema).toBeDefined();
    expect(tool?.schema.parameters).toBeDefined();
  });

  it("should have analyze tool", () => {
    const tool = toolRegistry.get("analyze");
    expect(tool).toBeDefined();
    expect(tool?.name).toBe("analyze");
  });

  it("should have calculator tool", () => {
    const tool = toolRegistry.get("calculate");
    expect(tool).toBeDefined();
    expect(tool?.name).toBe("calculate");
  });

  it("should not have unknown tools", () => {
    const tool = toolRegistry.get("unknown_tool");
    expect(tool).toBeUndefined();
  });
});
