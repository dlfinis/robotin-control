/**
 * Tests for FeedbackButton component
 */

import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia } from "pinia";
import FeedbackButton from "@/components/feedback/FeedbackButton.vue";

describe("FeedbackButton", () => {
  const mountComponent = () => {
    return mount(FeedbackButton, {
      props: {
        queryId: "query-123",
        query: "Test query",
        response: "Test response",
      },
      global: {
        plugins: [createPinia()],
      },
    });
  };

  it("renders trigger button initially", () => {
    const wrapper = mountComponent();
    expect(wrapper.find(".feedback-trigger").exists()).toBe(true);
  });

  it("shows feedback panel when clicked", async () => {
    const wrapper = mountComponent();
    await wrapper.find(".feedback-trigger").trigger("click");
    expect(wrapper.find(".feedback-panel").exists()).toBe(true);
  });

  it("has positive and negative rating buttons", async () => {
    const wrapper = mountComponent();
    await wrapper.find(".feedback-trigger").trigger("click");
    const buttons = wrapper.findAll(".rating-btn");
    expect(buttons.length).toBe(2);
  });

  it("shows issues section when negative is selected", async () => {
    const wrapper = mountComponent();
    await wrapper.find(".feedback-trigger").trigger("click");
    await wrapper.findAll(".rating-btn")[1].trigger("click");
    expect(wrapper.find(".issues-section").exists()).toBe(true);
  });

  it("has comment textarea", async () => {
    const wrapper = mountComponent();
    await wrapper.find(".feedback-trigger").trigger("click");
    expect(wrapper.find("textarea").exists()).toBe(true);
  });
});
