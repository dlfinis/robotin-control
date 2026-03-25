/**
 * Unit tests for Dataset Exporter
 */

import { describe, it, expect, beforeEach } from "bun:test";
import {
  DatasetExporter,
  getDatasetExporter,
  resetDatasetExporter,
} from "@/core/finetune/dataset-exporter";
import type { DatasetConfig, TrainingEntry } from "@/core/finetune/types";

describe("DatasetExporter", () => {
  let exporter: DatasetExporter;

  beforeEach(() => {
    resetDatasetExporter();
    exporter = getDatasetExporter();
  });

  describe("formatting", () => {
    it("should format entry to OpenAI format", () => {
      const entry: TrainingEntry = {
        id: "test-1",
        query: "What is AI?",
        response: "AI is artificial intelligence.",
        metadata: {
          model: "gpt-4o",
          rating: "positive",
          timestamp: new Date(),
        },
      };

      // Access private method through any cast for testing
      const formatted = (exporter as any).toOpenAIFormat(entry);

      expect(formatted.messages).toBeDefined();
      expect(formatted.messages.length).toBeGreaterThanOrEqual(2);
      expect(formatted.messages[0].role).toBe("system");
      expect(formatted.messages.some((m: any) => m.role === "user")).toBe(true);
      expect(formatted.messages.some((m: any) => m.role === "assistant")).toBe(true);
    });

    it("should format entry to Anthropic format", () => {
      const entry: TrainingEntry = {
        id: "test-1",
        query: "What is AI?",
        response: "AI is artificial intelligence.",
        metadata: {
          model: "claude-3",
          rating: "positive",
          timestamp: new Date(),
        },
      };

      const formatted = (exporter as any).toAnthropicFormat(entry);

      expect(formatted.prompt).toContain("Human:");
      expect(formatted.prompt).toContain("What is AI?");
      expect(formatted.completion).toContain("AI is artificial intelligence.");
    });

    it("should include context in formatted output", () => {
      const entry: TrainingEntry = {
        id: "test-1",
        query: "What is AI?",
        response: "AI is artificial intelligence.",
        context: "From the technology document",
        metadata: {
          model: "gpt-4o",
          rating: "positive",
          timestamp: new Date(),
        },
      };

      const formatted = (exporter as any).toOpenAIFormat(entry);
      const userMessage = formatted.messages.find((m: any) => m.role === "user");

      expect(userMessage.content).toContain("Context:");
      expect(userMessage.content).toContain("From the technology document");
    });
  });

  describe("serialization", () => {
    it("should serialize to JSONL format", () => {
      const entries = [
        { messages: [{ role: "user", content: "Hello" }] },
        { messages: [{ role: "user", content: "World" }] },
      ];

      const serialized = (exporter as any).serializeToFormat(entries, "openai-jsonl");
      const lines = serialized.split("\n").filter((l: string) => l.trim());

      expect(lines.length).toBe(2);
      expect(() => JSON.parse(lines[0])).not.toThrow();
    });

    it("should serialize to JSON format", () => {
      const entries = [{ id: "1", query: "test" }];

      const serialized = (exporter as any).serializeToFormat(entries, "json");
      const parsed = JSON.parse(serialized);

      expect(Array.isArray(parsed)).toBe(true);
      expect(parsed.length).toBe(1);
    });

    it("should serialize to CSV format", () => {
      const entries = [
        { id: "1", query: "Hello", response: "Hi" },
        { id: "2", query: "World", response: "Earth" },
      ];

      const serialized = (exporter as any).serializeToFormat(entries, "csv");
      const lines = serialized.split("\n");

      expect(lines[0]).toContain("id,query,response");
      expect(lines.length).toBe(3);
    });
  });

  describe("checksum calculation", () => {
    it("should calculate consistent checksums", () => {
      const content = "test content";
      const checksum1 = (exporter as any).calculateChecksum(content);
      const checksum2 = (exporter as any).calculateChecksum(content);

      expect(checksum1).toBe(checksum2);
      expect(checksum1.length).toBe(32); // MD5 hex length
    });

    it("should produce different checksums for different content", () => {
      const checksum1 = (exporter as any).calculateChecksum("content1");
      const checksum2 = (exporter as any).calculateChecksum("content2");

      expect(checksum1).not.toBe(checksum2);
    });
  });

  describe("system prompt building", () => {
    it("should build basic system prompt", () => {
      const entry: TrainingEntry = {
        id: "test",
        query: "Hello",
        response: "Hi",
        metadata: {
          model: "gpt-4o",
          rating: "positive",
          timestamp: new Date(),
        },
      };

      const prompt = (exporter as any).buildSystemPrompt(entry);

      expect(prompt).toContain("helpful AI assistant");
    });

    it("should include sources in system prompt", () => {
      const entry: TrainingEntry = {
        id: "test",
        query: "Hello",
        response: "Hi",
        sources: ["Document A", "Document B"],
        metadata: {
          model: "gpt-4o",
          rating: "positive",
          timestamp: new Date(),
        },
      };

      const prompt = (exporter as any).buildSystemPrompt(entry);

      expect(prompt).toContain("Relevant sources:");
      expect(prompt).toContain("[1] Document A");
      expect(prompt).toContain("[2] Document B");
    });
  });
});
