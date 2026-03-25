<template>
  <div class="image-gallery">
    <div class="gallery-header">
      <h5>Extracted Images</h5>
      <span class="image-count">{{ images.length }} images</span>
    </div>

    <div class="gallery-grid">
      <div
        v-for="(image, index) in images"
        :key="image.id"
        class="gallery-item"
        @click="openModal(index)"
      >
        <div class="image-thumbnail">
          <img
            v-if="image.thumbnailUrl || image.dataUrl"
            :src="image.thumbnailUrl || image.dataUrl"
            :alt="`Page ${image.pageIndex + 1}`"
          />
          <div v-else class="image-placeholder">
            <ImageIcon />
            <span>Page {{ image.pageIndex + 1 }}</span>
          </div>
        </div>
        <div class="image-info">
          <span class="page-number">Page {{ image.pageIndex + 1 }}</span>
          <span v-if="getDescription(image.pageIndex)" class="image-type">
            {{ getDescription(image.pageIndex)?.type || "image" }}
          </span>
        </div>
      </div>
    </div>

    <!-- Image Modal -->
    <div
      v-if="selectedImageIndex !== null"
      class="image-modal"
      @click.self="closeModal"
    >
      <div class="modal-content">
        <button class="modal-close" @click="closeModal">
          <XIcon />
        </button>

        <div class="modal-nav">
          <button
            class="nav-btn"
            :disabled="selectedImageIndex === 0"
            @click="previousImage"
          >
            <ChevronLeftIcon />
          </button>
          <span class="nav-counter">
            {{ selectedImageIndex + 1 }} / {{ images.length }}
          </span>
          <button
            class="nav-btn"
            :disabled="selectedImageIndex === images.length - 1"
            @click="nextImage"
          >
            <ChevronRightIcon />
          </button>
        </div>

        <div class="modal-image-container">
          <img
            v-if="selectedImage?.dataUrl"
            :src="selectedImage.dataUrl"
            :alt="`Page ${selectedImage.pageIndex + 1}`"
          />
          <div v-else class="modal-placeholder">
            <ImageIcon />
          </div>
        </div>

        <div v-if="selectedDescription" class="modal-description">
          <div class="description-header">
            <span
              class="type-badge"
              :class="selectedDescription.type"
            >
              {{ selectedDescription.type || "image" }}
            </span>
            <span class="confidence">
              {{ Math.round(selectedDescription.confidence * 100) }}% confidence
            </span>
          </div>
          <p class="description-text">{{ selectedDescription.description }}</p>
          <div
            v-if="selectedDescription.extractedText"
            class="extracted-text"
          >
            <h6>Extracted Text</h6>
            <pre>{{ selectedDescription.extractedText }}</pre>
          </div>
          <div
            v-if="selectedDescription.elements && selectedDescription.elements.length > 0"
            class="detected-elements"
          >
            <h6>Detected Elements</h6>
            <div class="elements-list">
              <span
                v-for="element in selectedDescription.elements"
                :key="element"
                class="element-tag"
              >
                {{ element }}
              </span>
            </div>
          </div>
        </div>

        <div v-else class="modal-no-description">
          <p>No AI analysis available for this image</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from "vue";
import {
  ImageIcon,
  XIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "lucide-vue-next";
import type { ExtractedImage, ImageDescription } from "@/types/multimodal";

interface Props {
  images: ExtractedImage[];
  descriptions: ImageDescription[];
}

const props = defineProps<Props>();

// Refs
const selectedImageIndex = ref<number | null>(null);

// Computed
const selectedImage = computed(() => {
  if (selectedImageIndex.value === null) return null;
  return props.images[selectedImageIndex.value];
});

const selectedDescription = computed(() => {
  if (!selectedImage.value) return null;
  return getDescription(selectedImage.value.pageIndex);
});

// Methods
function getDescription(pageIndex: number): ImageDescription | undefined {
  return props.descriptions.find((d) => d.pageIndex === pageIndex);
}

function openModal(index: number) {
  selectedImageIndex.value = index;
  document.body.style.overflow = "hidden";
}

function closeModal() {
  selectedImageIndex.value = null;
  document.body.style.overflow = "";
}

function previousImage() {
  if (selectedImageIndex.value !== null && selectedImageIndex.value > 0) {
    selectedImageIndex.value--;
  }
}

function nextImage() {
  if (selectedImageIndex.value !== null && selectedImageIndex.value < props.images.length - 1) {
    selectedImageIndex.value++;
  }
}
</script>

<style scoped>
.image-gallery {
  padding: 1.5rem;
}

.gallery-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.gallery-header h5 {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}

.image-count {
  font-size: 0.875rem;
  color: var(--text-muted);
}

.gallery-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 1rem;
}

.gallery-item {
  cursor: pointer;
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid var(--border-color);
  transition: all 0.2s;
  background: var(--surface-hover);
}

.gallery-item:hover {
  border-color: var(--primary-color);
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.image-thumbnail {
  aspect-ratio: 4/3;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--surface-color);
  overflow: hidden;
}

.image-thumbnail img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.image-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  color: var(--text-muted);
}

.image-placeholder svg {
  width: 32px;
  height: 32px;
  opacity: 0.5;
}

.image-placeholder span {
  font-size: 0.75rem;
}

.image-info {
  padding: 0.625rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.page-number {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--text-color);
}

.image-type {
  font-size: 0.6875rem;
  padding: 0.125rem 0.375rem;
  background: var(--primary-color-light);
  color: var(--primary-color);
  border-radius: 4px;
  text-transform: capitalize;
}

/* Modal */
.image-modal {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 2rem;
}

.modal-content {
  background: var(--surface-color);
  border-radius: 16px;
  max-width: 900px;
  width: 100%;
  max-height: 90vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  position: relative;
}

.modal-close {
  position: absolute;
  top: 1rem;
  right: 1rem;
  padding: 0.5rem;
  border: none;
  background: var(--surface-hover);
  color: var(--text-color);
  border-radius: 8px;
  cursor: pointer;
  z-index: 10;
}

.modal-close:hover {
  background: var(--border-color);
}

.modal-nav {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  border-bottom: 1px solid var(--border-color);
}

.nav-btn {
  padding: 0.5rem;
  border: none;
  background: var(--surface-hover);
  color: var(--text-color);
  border-radius: 8px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.nav-btn:hover:not(:disabled) {
  background: var(--border-color);
}

.nav-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.nav-counter {
  font-size: 0.875rem;
  color: var(--text-muted);
}

.modal-image-container {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--surface-hover);
  padding: 1.5rem;
  min-height: 300px;
}

.modal-image-container img {
  max-width: 100%;
  max-height: 400px;
  object-fit: contain;
  border-radius: 8px;
}

.modal-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
}

.modal-placeholder svg {
  width: 64px;
  height: 64px;
  opacity: 0.3;
}

.modal-description {
  padding: 1.5rem;
  border-top: 1px solid var(--border-color);
  max-height: 300px;
  overflow-y: auto;
}

.description-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.type-badge {
  padding: 0.25rem 0.75rem;
  border-radius: 20px;
  font-size: 0.75rem;
  font-weight: 500;
  text-transform: capitalize;
}

.type-badge.diagram {
  background: #dbeafe;
  color: #1e40af;
}

.type-badge.chart {
  background: #dcfce7;
  color: #166534;
}

.type-badge.table {
  background: #fef3c7;
  color: #92400e;
}

.type-badge.image {
  background: #f3e8ff;
  color: #7c3aed;
}

.type-badge.screenshot {
  background: #fce7f3;
  color: #be185d;
}

.confidence {
  font-size: 0.875rem;
  color: var(--text-muted);
}

.description-text {
  margin: 0 0 1rem;
  line-height: 1.6;
  color: var(--text-color);
}

.extracted-text,
.detected-elements {
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border-color);
}

.extracted-text h6,
.detected-elements h6 {
  margin: 0 0 0.5rem;
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

.extracted-text pre {
  margin: 0;
  padding: 0.75rem;
  background: var(--surface-hover);
  border-radius: 6px;
  font-size: 0.875rem;
  white-space: pre-wrap;
  word-break: break-word;
}

.elements-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.element-tag {
  padding: 0.25rem 0.625rem;
  background: var(--surface-hover);
  border: 1px solid var(--border-color);
  border-radius: 4px;
  font-size: 0.75rem;
  color: var(--text-color);
}

.modal-no-description {
  padding: 2rem;
  text-align: center;
  color: var(--text-muted);
}
</style>
