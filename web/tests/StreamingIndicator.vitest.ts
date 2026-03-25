/**
 * Tests for StreamingIndicator component
 */

import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import StreamingIndicator from "@/components/streaming/StreamingIndicator.vue";

describe("StreamingIndicator", () => {
  it("renders correctly", () => {
    const wrapper = mount(StreamingIndicator);
    expect(wrapper.find(".streaming-indicator").exists()).toBe(true);
  });

  it("displays default message", () => {
    const wrapper = mount(StreamingIndicator);
    expect(wrapper.find(".streaming-message").text()).toBe("Thinking");
  });

  it("displays custom message", () => {
    const wrapper = mount(StreamingIndicator, {
      props: { message: "Loading..." },
    });
    expect(wrapper.find(".streaming-message").text()).toBe("Loading...");
  });

  it("has three dots", () => {
    const wrapper = mount(StreamingIndicator);
    const dots = wrapper.findAll(".dot");
    expect(dots.length).toBe(3);
  });

  it("dots are initially not all active", () => {
    const wrapper = mount(StreamingIndicator);
    const activeDots = wrapper.findAll(".dot.active");
    expect(activeDots.length).toBeLessThanOrEqual(1);
  });
});
