/**
 * Tests for Agent Store
 */

import { describe, it, expect, beforeEach } from "vitest";
import { setActivePinia, createPinia } from "pinia";
import { useAgentStore } from "@/stores/agent";

describe("Agent Store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("initializes with correct default state", () => {
    const store = useAgentStore();
    expect(store.isProcessing).toBe(false);
    expect(store.hasResult).toBe(false);
    expect(store.hasError).toBe(false);
  });

  it("computes status correctly", () => {
    const store = useAgentStore();
    expect(store.status.isProcessing).toBe(false);
    expect(store.status.progress).toBe(0);
    expect(store.status.message).toBe("Ready");
  });

  it("has available tools", () => {
    const store = useAgentStore();
    expect(store.availableTools.length).toBeGreaterThan(0);
    expect(store.availableTools.some((t) => t.name === "retrieve")).toBe(true);
  });

  it("clears result correctly", () => {
    const store = useAgentStore();
    store.clearResult();
    expect(store.hasResult).toBe(false);
    expect(store.currentResult).toBeNull();
  });

  it("clears error correctly", () => {
    const store = useAgentStore();
    store.clearError();
    expect(store.hasError).toBe(false);
    expect(store.error).toBeNull();
  });
});
