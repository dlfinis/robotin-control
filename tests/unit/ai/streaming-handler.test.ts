/**
 * Unit tests for Streaming Handler
 */

import { describe, it, expect, beforeEach } from "bun:test";
import {
  StreamingHandler,
  getStreamingHandler,
  resetStreamingHandler,
} from "@/core/ai/streaming-handler";
import type { SSEMessage } from "@/core/ai/streaming-handler";

describe("StreamingHandler", () => {
  let handler: StreamingHandler;

  beforeEach(() => {
    resetStreamingHandler();
    handler = getStreamingHandler();
  });

  describe("initialization", () => {
    it("should create handler instance", () => {
      expect(handler).toBeDefined();
    });

    it("should return singleton instance", () => {
      const instance1 = getStreamingHandler();
      const instance2 = getStreamingHandler();
      expect(instance1).toBe(instance2);
    });

    it("should create new instance after reset", () => {
      const instance1 = getStreamingHandler();
      resetStreamingHandler();
      const instance2 = getStreamingHandler();
      expect(instance1).not.toBe(instance2);
    });
  });

  describe("formatSSE", () => {
    it("should format basic SSE message", () => {
      const message: SSEMessage = {
        data: '{"content":"Hello","done":false}',
      };

      const formatted = StreamingHandler.formatSSE(message);
      expect(formatted).toContain('data: {"content":"Hello","done":false}');
      expect(formatted).toContain("\n\n"); // End with empty lines
    });

    it("should format SSE message with event", () => {
      const message: SSEMessage = {
        event: "message",
        data: "test data",
      };

      const formatted = StreamingHandler.formatSSE(message);
      expect(formatted).toContain("event: message");
      expect(formatted).toContain("data: test data");
    });

    it("should format SSE message with id", () => {
      const message: SSEMessage = {
        data: "test",
        id: "123",
      };

      const formatted = StreamingHandler.formatSSE(message);
      expect(formatted).toContain("id: 123");
    });

    it("should format SSE message with retry", () => {
      const message: SSEMessage = {
        data: "test",
        retry: 5000,
      };

      const formatted = StreamingHandler.formatSSE(message);
      expect(formatted).toContain("retry: 5000");
    });

    it("should handle multi-line data", () => {
      const message: SSEMessage = {
        data: "line1\nline2\nline3",
      };

      const formatted = StreamingHandler.formatSSE(message);
      expect(formatted).toContain("data: line1");
      expect(formatted).toContain("data: line2");
      expect(formatted).toContain("data: line3");
    });
  });

  describe("parseSSE", () => {
    it("should parse basic SSE message", () => {
      const sseData = 'data: {"content":"Hello","done":false}\n\n';

      const message = StreamingHandler.parseSSE(sseData);
      expect(message).toBeDefined();
      expect(message?.data).toContain("Hello");
    });

    it("should parse SSE message with event", () => {
      const sseData = 'event: message\ndata: test data\n\n';

      const message = StreamingHandler.parseSSE(sseData);
      expect(message?.event).toBe("message");
      expect(message?.data).toBe("test data");
    });

    it("should parse SSE message with id", () => {
      const sseData = 'id: 123\ndata: test\n\n';

      const message = StreamingHandler.parseSSE(sseData);
      expect(message?.id).toBe("123");
    });

    it("should parse SSE message with retry", () => {
      const sseData = 'retry: 5000\ndata: test\n\n';

      const message = StreamingHandler.parseSSE(sseData);
      expect(message?.retry).toBe(5000);
    });

    it("should parse multi-line data", () => {
      const sseData = 'data: line1\ndata: line2\n\n';

      const message = StreamingHandler.parseSSE(sseData);
      expect(message?.data).toContain("line1");
      expect(message?.data).toContain("line2");
    });

    it("should return null for empty data", () => {
      const message = StreamingHandler.parseSSE("");
      expect(message).toBeNull();
    });

    it("should return null for data without data field", () => {
      const message = StreamingHandler.parseSSE("event: test\n\n");
      expect(message).toBeNull();
    });
  });

  describe("getSSEHeaders", () => {
    it("should return SSE headers", () => {
      const headers = StreamingHandler.getSSEHeaders();
      expect(headers["Content-Type"]).toBe("text/event-stream");
      expect(headers["Cache-Control"]).toBe("no-cache");
      expect(headers["Connection"]).toBe("keep-alive");
    });
  });

  describe("createSSEStream", () => {
    it("should create a readable stream", async () => {
      async function* generateChunks() {
        yield { type: "content", content: "Hello" };
        yield { type: "content", content: " World" };
      }

      const stream = handler.createSSEStream(generateChunks());
      expect(stream).toBeDefined();
      expect(stream instanceof ReadableStream).toBe(true);
    });
  });

  describe("createTextStream", () => {
    it("should create a text stream", async () => {
      async function* generateText() {
        yield "Hello";
        yield " World";
      }

      const stream = handler.createTextStream(generateText());
      expect(stream).toBeDefined();
      expect(stream instanceof ReadableStream).toBe(true);
    });
  });

  describe("round-trip", () => {
    it("should format and parse consistently", () => {
      const original: SSEMessage = {
        event: "message",
        data: '{"content":"test"}',
        id: "abc123",
      };

      const formatted = StreamingHandler.formatSSE(original);
      const parsed = StreamingHandler.parseSSE(formatted);

      expect(parsed?.event).toBe(original.event);
      expect(parsed?.data).toBe(original.data);
      expect(parsed?.id).toBe(original.id);
    });
  });
});
