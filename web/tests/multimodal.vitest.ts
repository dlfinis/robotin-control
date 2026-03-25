/**
 * Tests for Multimodal Store
 */

import { describe, it, expect, beforeEach } from "vitest";
import { setActivePinia, createPinia } from "pinia";
import { useMultimodalStore } from "@/stores/multimodal";

describe("Multimodal Store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("initializes with correct default state", () => {
    const store = useMultimodalStore();
    expect(store.isUploading).toBe(false);
    expect(store.isProcessing).toBe(false);
    expect(store.hasResult).toBe(false);
    expect(store.uploadProgress).toBe(0);
  });

  it("has default options", () => {
    const store = useMultimodalStore();
    expect(store.selectedOptions.extractImages).toBe(true);
    expect(store.selectedOptions.analyzeImages).toBe(true);
    expect(store.selectedOptions.visionModel).toBe("gpt-4o");
  });

  it("computes hasError correctly", () => {
    const store = useMultimodalStore();
    expect(store.hasError).toBe(false);
  });

  it("computes processing progress correctly", () => {
    const store = useMultimodalStore();
    expect(store.processingProgress).toBe(0);
  });

  it("updates options correctly", () => {
    const store = useMultimodalStore();
    store.updateOptions({ visionModel: "claude-3-5-sonnet" });
    expect(store.selectedOptions.visionModel).toBe("claude-3-5-sonnet");
  });

  it("clears result correctly", () => {
    const store = useMultimodalStore();
    store.clearResult();
    expect(store.hasResult).toBe(false);
    expect(store.extractedImages).toEqual([]);
    expect(store.imageDescriptions).toEqual([]);
  });

  it("clears error correctly", () => {
    const store = useMultimodalStore();
    store.clearError();
    expect(store.error).toBeNull();
  });
});
