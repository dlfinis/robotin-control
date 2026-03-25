/**
 * Multi-modal Store - Pinia
 *
 * State management for PDF processing with images
 */

import { defineStore } from "pinia";
import { ref, computed } from "vue";
import type {
  ExtractedImage,
  ImageDescription,
  MultimodalProcessingOptions,
  PDFProcessingStatus,
  MultimodalProcessResult,
} from "@/types/multimodal";

const API_BASE = "/api/multimodal";

export const useMultimodalStore = defineStore("multimodal", () => {
  // State
  const isUploading = ref(false);
  const isProcessing = ref(false);
  const uploadProgress = ref(0);
  const currentStatus = ref<PDFProcessingStatus | null>(null);
  const extractedImages = ref<ExtractedImage[]>([]);
  const imageDescriptions = ref<ImageDescription[]>([]);
  const error = ref<string | null>(null);
  const selectedOptions = ref<MultimodalProcessingOptions>({
    extractImages: true,
    analyzeImages: true,
    visionModel: "gpt-4o",
    maxImages: 20,
    detailLevel: "medium",
  });

  // Getters
  const hasResult = computed(() => imageDescriptions.value.length > 0);
  const hasError = computed(() => error.value !== null);
  const totalImages = computed(() => extractedImages.value.length);
  const analyzedImages = computed(() => imageDescriptions.value.length);

  const processingProgress = computed(() => {
    if (!currentStatus.value) return 0;
    return currentStatus.value.progress;
  });

  const statusMessage = computed(() => {
    if (!currentStatus.value) return "";
    return currentStatus.value.message;
  });

  // Actions
  async function uploadPDF(
    file: File,
    projectId: string,
    options?: Partial<MultimodalProcessingOptions>
  ): Promise<PDFProcessingStatus | null> {
    isUploading.value = true;
    uploadProgress.value = 0;
    error.value = null;

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("projectId", projectId);

      const opts = { ...selectedOptions.value, ...options };
      formData.append("extractImages", String(opts.extractImages));
      formData.append("analyzeImages", String(opts.analyzeImages));
      if (opts.visionModel) formData.append("visionModel", opts.visionModel);
      if (opts.maxImages) formData.append("maxImages", String(opts.maxImages));

      const response = await fetch(`${API_BASE}/process`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Upload failed: ${response.statusText}`);
      }

      const result: MultimodalProcessResult = await response.json();

      if (!result.success) {
        throw new Error(result.error || "Processing failed");
      }

      // Create status from result
      const status: PDFProcessingStatus = {
        id: `pdf-${Date.now()}`,
        status: "completed",
        progress: 100,
        message: "Processing completed",
        extractedImages: result.data?.imageDescriptions.length || 0,
        totalImages: result.data?.metadata.imageCount || 0,
        result,
      };

      currentStatus.value = status;

      // Update extracted data
      if (result.data) {
        imageDescriptions.value = result.data.imageDescriptions;
        // Create ExtractedImage objects from descriptions
        extractedImages.value = result.data.imageDescriptions.map((desc, index) => ({
          id: `img-${index}`,
          pageIndex: desc.pageIndex,
          format: "png",
          description: desc.description,
        }));
      }

      return status;
    } catch (err) {
      error.value = err instanceof Error ? err.message : "Unknown error";
      return null;
    } finally {
      isUploading.value = false;
    }
  }

  async function checkStatus(statusId: string): Promise<PDFProcessingStatus | null> {
    try {
      const response = await fetch(`${API_BASE}/status/${statusId}`);
      if (!response.ok) return null;

      const status: PDFProcessingStatus = await response.json();
      currentStatus.value = status;
      return status;
    } catch (err) {
      console.error("Failed to check status:", err);
      return null;
    }
  }

  function updateOptions(options: Partial<MultimodalProcessingOptions>) {
    selectedOptions.value = { ...selectedOptions.value, ...options };
  }

  function clearResult() {
    currentStatus.value = null;
    extractedImages.value = [];
    imageDescriptions.value = [];
    error.value = null;
  }

  function clearError() {
    error.value = null;
  }

  return {
    // State
    isUploading,
    isProcessing,
    uploadProgress,
    currentStatus,
    extractedImages,
    imageDescriptions,
    error,
    selectedOptions,
    // Getters
    hasResult,
    hasError,
    totalImages,
    analyzedImages,
    processingProgress,
    statusMessage,
    // Actions
    uploadPDF,
    checkStatus,
    updateOptions,
    clearResult,
    clearError,
  };
});
