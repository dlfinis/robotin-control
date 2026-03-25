/**
 * Tests for Feedback Store
 */

import { describe, it, expect, beforeEach } from "vitest";
import { setActivePinia, createPinia } from "pinia";
import { useFeedbackStore } from "@/stores/feedback";

describe("Feedback Store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("initializes with correct default state", () => {
    const store = useFeedbackStore();
    expect(store.entries).toEqual([]);
    expect(store.stats).toBeNull();
    expect(store.isSubmitting).toBe(false);
    expect(store.isLoading).toBe(false);
  });

  it("computes hasEntries correctly", () => {
    const store = useFeedbackStore();
    expect(store.hasEntries).toBe(false);
  });

  it("computes satisfaction score correctly", () => {
    const store = useFeedbackStore();
    expect(store.satisfactionScore).toBe(0);
  });

  it("computes positive and negative rates correctly", () => {
    const store = useFeedbackStore();
    expect(store.positiveRate).toBe(0);
    expect(store.negativeRate).toBe(0);
  });

  it("computes top issues correctly", () => {
    const store = useFeedbackStore();
    expect(store.topIssues).toEqual([]);
  });

  it("updates filter correctly", () => {
    const store = useFeedbackStore();
    store.updateFilter({ projectId: "test-project" });
    expect(store.currentFilter.projectId).toBe("test-project");
  });

  it("clears error correctly", () => {
    const store = useFeedbackStore();
    store.clearError();
    expect(store.error).toBeNull();
  });
});
