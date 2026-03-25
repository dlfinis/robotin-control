<template>
  <div class="pdf-uploader">
    <!-- Upload Area -->
    <div
      v-if="!hasResult"
      class="upload-area"
      :class="{ dragging: isDragging, uploading: isUploading }"
      @dragenter.prevent="isDragging = true"
      @dragleave.prevent="isDragging = false"
      @dragover.prevent
      @drop.prevent="handleDrop"
    >
      <input
        ref="fileInput"
        type="file"
        accept=".pdf"
        class="file-input"
        @change="handleFileSelect"
      />

      <div class="upload-content">
        <div class="upload-icon">
          <UploadIcon v-if="!isUploading" />
          <Loader2Icon v-else class="spinner" />
        </div>

        <h4>{{ isUploading ? "Processing PDF..." : "Upload PDF Document" }}</h4>
        <p class="upload-description">
          {{ isUploading ? statusMessage : "Drag and drop your PDF here, or click to browse" }}
        </p>

        <!-- Progress Bar -->
        <div v-if="isUploading" class="progress-container">
          <div class="progress-bar">
            <div
              class="progress-fill"
              :style="{ width: `${processingProgress}%` }"
            />
          </div>
          <span class="progress-text">{{ Math.round(processingProgress) }}%</span>
        </div>

        <!-- Options -->
        <div v-if="!isUploading" class="upload-options">
          <label class="option-checkbox">
            <input
              type="checkbox"
              v-model="options.extractImages"
            />
            <span class="checkmark" />
            <span>Extract images</span>
          </label>
          <label class="option-checkbox">
            <input
              type="checkbox"
              v-model="options.analyzeImages"
            />
            <span class="checkmark" />
            <span>Analyze with AI Vision</span>
          </label>
        </div>

        <button
          v-if="!isUploading"
          class="browse-btn"
          @click="fileInput?.click()"
        >
          <FileIcon />
          Browse Files
        </button>
      </div>
    </div>

    <!-- Results -->
    <div v-else class="results-area">
      <div class="results-header">
        <div class="results-title">
          <CheckCircleIcon class="success-icon" />
          <h4>Processing Complete</h4>
        </div>
        <button class="btn-icon" @click="clearResult" title="Upload new PDF">
          <XIcon />
        </button>
      </div>

      <!-- Stats -->
      <div class="results-stats">
        <div class="stat-item">
          <FileTextIcon />
          <span class="stat-value">{{ totalImages }}</span>
          <span class="stat-label">Images Found</span>
        </div>
        <div class="stat-item">
          <EyeIcon />
          <span class="stat-value">{{ analyzedImages }}</span>
          <span class="stat-label">Analyzed</span>
        </div>
        <div class="stat-item">
          <ClockIcon />
          <span class="stat-value">{{ processingTime }}</span>
          <span class="stat-label">Processing Time</span>
        </div>
      </div>

      <!-- Image Gallery -->
      <ImageGallery
        v-if="extractedImages.length > 0"
        :images="extractedImages"
        :descriptions="imageDescriptions"
      />

      <!-- No Images -->
      <div v-else class="no-images">
        <ImageIcon />
        <p>No images found in this PDF</p>
      </div>
    </div>

    <!-- Error -->
    <div v-if="error" class="error-banner">
      <AlertCircleIcon />
      <span>{{ error }}</span>
      <button @click="clearError">
        <XIcon />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from "vue";
import {
  UploadIcon,
  Loader2Icon,
  FileIcon,
  XIcon,
  CheckCircleIcon,
  FileTextIcon,
  EyeIcon,
  ClockIcon,
  ImageIcon,
  AlertCircleIcon,
} from "lucide-vue-next";
import { useMultimodalStore } from "@/stores/multimodal";
import { useProjectStore } from "@/stores/projects";
import ImageGallery from "./ImageGallery.vue";

const multimodalStore = useMultimodalStore();
const projectsStore = useProjectStore();

// Refs
const fileInput = ref<HTMLInputElement>();
const isDragging = ref(false);

// Computed
const isUploading = computed(() => multimodalStore.isUploading);
const hasResult = computed(() => multimodalStore.hasResult);
const error = computed(() => multimodalStore.error);
const statusMessage = computed(() => multimodalStore.statusMessage);
const processingProgress = computed(() => multimodalStore.processingProgress);
const totalImages = computed(() => multimodalStore.totalImages);
const analyzedImages = computed(() => multimodalStore.analyzedImages);
const extractedImages = computed(() => multimodalStore.extractedImages);
const imageDescriptions = computed(() => multimodalStore.imageDescriptions);
const options = computed({
  get: () => multimodalStore.selectedOptions,
  set: (val) => multimodalStore.updateOptions(val),
});

const processingTime = computed(() => {
  const status = multimodalStore.currentStatus;
  if (!status?.result?.data?.metadata.processingTimeMs) return "N/A";
  const ms = status.result.data.metadata.processingTimeMs;
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
});

// Methods
function handleFileSelect(event: Event) {
  const input = event.target as HTMLInputElement;
  if (input.files && input.files[0]) {
    processFile(input.files[0]);
  }
}

function handleDrop(event: DragEvent) {
  isDragging.value = false;
  const files = event.dataTransfer?.files;
  if (files && files[0]) {
    const file = files[0];
    if (file.type === "application/pdf" || file.name.endsWith(".pdf")) {
      processFile(file);
    } else {
      alert("Please upload a PDF file");
    }
  }
}

async function processFile(file: File) {
  if (!projectsStore.currentProject) {
    alert("Please select a project first");
    return;
  }

  await multimodalStore.uploadPDF(file, projectsStore.currentProject.id);
}

function clearResult() {
  multimodalStore.clearResult();
  if (fileInput.value) {
    fileInput.value.value = "";
  }
}

function clearError() {
  multimodalStore.clearError();
}
</script>

<style scoped>
.pdf-uploader {
  width: 100%;
}

.upload-area {
  position: relative;
  border: 2px dashed var(--border-color);
  border-radius: 16px;
  padding: 3rem 2rem;
  text-align: center;
  transition: all 0.2s;
  background: var(--surface-color);
}

.upload-area:hover,
.upload-area.dragging {
  border-color: var(--primary-color);
  background: var(--primary-color-light);
}

.upload-area.uploading {
  border-style: solid;
  border-color: var(--primary-color);
}

.file-input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}

.upload-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
}

.upload-icon {
  width: 64px;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--primary-color);
}

.upload-icon svg {
  width: 48px;
  height: 48px;
}

.upload-content h4 {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 600;
}

.upload-description {
  color: var(--text-muted);
  max-width: 300px;
  margin: 0;
}

.progress-container {
  width: 100%;
  max-width: 300px;
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.progress-bar {
  flex: 1;
  height: 8px;
  background: var(--border-color);
  border-radius: 4px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--primary-color);
  border-radius: 4px;
  transition: width 0.3s;
}

.progress-text {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--primary-color);
  min-width: 40px;
}

.upload-options {
  display: flex;
  gap: 1.5rem;
  margin-top: 0.5rem;
}

.option-checkbox {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
  font-size: 0.875rem;
  color: var(--text-color);
}

.option-checkbox input {
  display: none;
}

.option-checkbox .checkmark {
  width: 18px;
  height: 18px;
  border: 2px solid var(--border-color);
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.option-checkbox .checkmark::after {
  content: "";
  width: 10px;
  height: 10px;
  background: var(--primary-color);
  border-radius: 2px;
  opacity: 0;
  transition: opacity 0.2s;
}

.option-checkbox input:checked + .checkmark {
  border-color: var(--primary-color);
}

.option-checkbox input:checked + .checkmark::after {
  opacity: 1;
}

.browse-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  border: 1px solid var(--border-color);
  background: var(--surface-color);
  color: var(--text-color);
  border-radius: 8px;
  cursor: pointer;
  font-size: 0.9375rem;
  transition: all 0.2s;
  pointer-events: none;
  position: relative;
  z-index: 1;
}

.browse-btn:hover {
  border-color: var(--primary-color);
  background: var(--primary-color-light);
}

.spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

/* Results Area */
.results-area {
  background: var(--surface-color);
  border: 1px solid var(--border-color);
  border-radius: 16px;
  overflow: hidden;
}

.results-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  border-bottom: 1px solid var(--border-color);
  background: var(--surface-hover);
}

.results-title {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.results-title h4 {
  margin: 0;
  font-size: 1.125rem;
}

.success-icon {
  color: var(--success-color);
}

.btn-icon {
  padding: 0.5rem;
  border: none;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.btn-icon:hover {
  background: var(--surface-hover);
  color: var(--text-color);
}

.results-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
  padding: 1.5rem;
  border-bottom: 1px solid var(--border-color);
}

.stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.375rem;
  padding: 1rem;
  background: var(--surface-hover);
  border-radius: 10px;
}

.stat-item svg {
  width: 24px;
  height: 24px;
  color: var(--primary-color);
}

.stat-value {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-color);
}

.stat-label {
  font-size: 0.75rem;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.no-images {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 3rem;
  color: var(--text-muted);
}

.no-images svg {
  width: 48px;
  height: 48px;
  opacity: 0.5;
}

.error-banner {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-top: 1rem;
  padding: 0.875rem 1rem;
  background: var(--error-color-light);
  color: var(--error-color);
  border-radius: 8px;
}

.error-banner button {
  margin-left: auto;
  padding: 0.25rem;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>
