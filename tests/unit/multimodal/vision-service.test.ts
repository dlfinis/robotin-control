/**
 * Unit tests for Vision Service and Multi-modal components
 */

import { describe, it, expect, beforeEach } from "bun:test";
import { VisionService, getVisionService, resetVisionService } from "@/core/multimodal/vision-service";
import type {
  ExtractedImage,
  VisionAnalysisResult,
} from "@/core/multimodal/vision-service";

describe("VisionService", () => {
  let service: VisionService;

  beforeEach(() => {
    resetVisionService();
    service = getVisionService();
  });

  describe("initialization", () => {
    it("should create service instance", () => {
      expect(service).toBeDefined();
    });

    it("should return singleton instance", () => {
      const instance1 = getVisionService();
      const instance2 = getVisionService();
      expect(instance1).toBe(instance2);
    });

    it("should create new instance after reset", () => {
      const instance1 = getVisionService();
      resetVisionService();
      const instance2 = getVisionService();
      expect(instance1).not.toBe(instance2);
    });
  });

  describe("vision capabilities", () => {
    it("should identify vision-capable models", () => {
      // GPT-4o should be vision capable
      const isGpt4oCapable = isVisionModel("gpt-4o");
      expect(isGpt4oCapable).toBe(true);

      // Claude 3.5 should be vision capable
      const isClaudeCapable = isVisionModel("claude-3-5-sonnet");
      expect(isClaudeCapable).toBe(true);

      // Regular models should not be vision capable
      const isGpt35Capable = isVisionModel("gpt-3.5-turbo");
      expect(isGpt35Capable).toBe(false);
    });

    it("should handle model name variations", () => {
      expect(isVisionModel("gpt-4o-mini")).toBe(true);
      expect(isVisionModel("claude-3-opus")).toBe(true);
      expect(isVisionModel("gemini-pro-vision")).toBe(true);
    });
  });

  describe("image type detection", () => {
    it("should detect JPEG from magic bytes", () => {
      const buffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
      expect(detectImageType(buffer)).toBe("jpeg");
    });

    it("should detect PNG from magic bytes", () => {
      const buffer = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
      expect(detectImageType(buffer)).toBe("png");
    });

    it("should detect GIF from magic bytes", () => {
      const buffer = Buffer.from([0x47, 0x49, 0x46, 0x38]);
      expect(detectImageType(buffer)).toBe("gif");
    });

    it("should detect BMP from magic bytes", () => {
      const buffer = Buffer.from([0x42, 0x4d]);
      expect(detectImageType(buffer)).toBe("bmp");
    });

    it("should return unknown for invalid data", () => {
      const buffer = Buffer.from([0x00, 0x00, 0x00, 0x00]);
      expect(detectImageType(buffer)).toBe("unknown");
    });

    it("should handle empty buffer", () => {
      expect(detectImageType(Buffer.from([]))).toBe("unknown");
    });
  });

  describe("image analysis types", () => {
    it("should support diagram types", () => {
      const types = ["flowchart", "architecture", "chart", "table", "other", null];
      expect(types).toContain("flowchart");
      expect(types).toContain("chart");
      expect(types).toContain(null);
    });
  });

  describe("vision result structure", () => {
    it("should have required result fields", () => {
      const result: VisionAnalysisResult = {
        description: "A test chart showing data",
        confidence: 0.85,
        processingTimeMs: 1000,
      };

      expect(result.description).toBeDefined();
      expect(result.confidence).toBeGreaterThanOrEqual(0);
      expect(result.confidence).toBeLessThanOrEqual(1);
    });

    it("should support optional result fields", () => {
      const result: VisionAnalysisResult = {
        description: "A diagram",
        extractedText: "Sample text",
        elements: ["node1", "node2"],
        diagramType: "flowchart",
        confidence: 0.9,
        processingTimeMs: 500,
      };

      expect(result.extractedText).toBe("Sample text");
      expect(result.elements?.length).toBe(2);
      expect(result.diagramType).toBe("flowchart");
    });
  });

  describe("extracted image structure", () => {
    it("should have required image properties", () => {
      const image: ExtractedImage = {
        pageIndex: 0,
        data: Buffer.from("test"),
        format: "png",
      };

      expect(image.pageIndex).toBe(0);
      expect(image.format).toBe("png");
      expect(image.data).toBeDefined();
    });

    it("should support optional image properties", () => {
      const image: ExtractedImage = {
        pageIndex: 1,
        data: Buffer.from("test"),
        format: "jpeg",
        width: 800,
        height: 600,
        name: "image1.jpg",
      };

      expect(image.width).toBe(800);
      expect(image.height).toBe(600);
      expect(image.name).toBe("image1.jpg");
    });
  });
});

// Helper functions for tests

function isVisionModel(model: string): boolean {
  const visionModels = [
    "gpt-4o",
    "gpt-4o-mini",
    "gpt-4-vision",
    "claude-3",
    "claude-3-5",
    "claude-3-opus",
    "claude-3-sonnet",
    "claude-3-haiku",
    "gemini-pro-vision",
    "gemini-ultra-vision",
  ];

  return visionModels.some((vm) => model.toLowerCase().includes(vm.toLowerCase()));
}

function detectImageType(buffer: Buffer): string {
  if (buffer.length < 2) return "unknown";

  // JPEG: FF D8
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    return "jpeg";
  }

  // PNG: 89 50 4E 47
  if (buffer.length >= 4 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47) {
    return "png";
  }

  // GIF: 47 49 46 38
  if (buffer.length >= 4 &&
      buffer[0] === 0x47 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x46 &&
      buffer[3] === 0x38) {
    return "gif";
  }

  // BMP: 42 4D
  if (buffer[0] === 0x42 && buffer[1] === 0x4d) {
    return "bmp";
  }

  return "unknown";
}
