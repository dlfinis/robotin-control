/**
 * Multi-modal Types for Frontend
 */

export interface ExtractedImage {
  id: string;
  pageIndex: number;
  name?: string;
  format: "jpeg" | "png" | "gif" | "bmp" | "unknown";
  width?: number;
  height?: number;
  dataUrl?: string;
  thumbnailUrl?: string;
}

export interface ImageDescription {
  pageIndex: number;
  description: string;
  type?: "diagram" | "chart" | "table" | "image" | "screenshot" | "other";
  confidence: number;
  extractedText?: string;
  elements?: string[];
  diagramType?: "flowchart" | "architecture" | "chart" | "table" | "other" | null;
}

export interface MultimodalProcessResult {
  success: boolean;
  data?: {
    textContent: string;
    imageDescriptions: ImageDescription[];
    metadata: {
      pageCount: number;
      imageCount: number;
      totalTokens: number;
      processingTimeMs: number;
    };
  };
  error?: string;
}

export interface MultimodalProcessingOptions {
  extractImages: boolean;
  analyzeImages: boolean;
  visionModel?: string;
  maxImages?: number;
  detailLevel?: "low" | "medium" | "high";
}

export interface PDFProcessingStatus {
  id: string;
  status: "uploading" | "processing" | "extracting_images" | "analyzing" | "completed" | "error";
  progress: number;
  message: string;
  extractedImages: number;
  totalImages: number;
  result?: MultimodalProcessResult;
  error?: string;
}

export interface VisionModel {
  id: string;
  name: string;
  provider: string;
  capabilities: string[];
  costPerImage: number;
}

export const VISION_MODELS: VisionModel[] = [
  {
    id: "gpt-4o",
    name: "GPT-4o",
    provider: "OpenAI",
    capabilities: ["vision", "ocr", "diagrams", "charts"],
    costPerImage: 0.005,
  },
  {
    id: "claude-3-5-sonnet",
    name: "Claude 3.5 Sonnet",
    provider: "Anthropic",
    capabilities: ["vision", "ocr", "diagrams", "charts"],
    costPerImage: 0.003,
  },
  {
    id: "gemini-pro-vision",
    name: "Gemini Pro Vision",
    provider: "Google",
    capabilities: ["vision", "ocr"],
    costPerImage: 0.001,
  },
];
