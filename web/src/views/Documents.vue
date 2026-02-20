<template>
  <div class="documents-page">
    <div class="page-header">
      <h1 class="page-title">Documents</h1>
      <div class="header-actions">
        <FileUpload
          mode="basic"
          name="file"
          :url="uploadUrl"
          :auto="true"
          chooseLabel="Upload Document"
          @upload="onUpload"
          @error="onUploadError"
        />
      </div>
    </div>
    
    <!-- Filters -->
    <div class="filters-bar">
      <span class="p-input-icon-left">
        <i class="pi pi-search"></i>
        <InputText 
          v-model="searchQuery" 
          placeholder="Search documents..."
        />
      </span>
      
      <Dropdown 
        v-model="typeFilter"
        :options="documentTypes"
        optionLabel="label"
        optionValue="value"
        placeholder="Filter by type"
        showClear
      />
      
      <Button 
        icon="pi pi-refresh"
        text
        @click="() => refreshDocuments()"
        :loading="isLoading"
      />
    </div>
    
    <!-- Documents Grid -->
    <div v-if="filteredDocuments.length > 0" class="documents-grid">
      <Card 
        v-for="doc in filteredDocuments" 
        :key="doc.id"
        class="document-card card-hover"
      >
        <template #header>
          <div class="document-header">
            <div class="document-icon" :class="`doc-icon--${getIconType(doc.type)}`">
              <i :class="getDocumentIcon(doc.type)"></i>
            </div>
            <Tag 
              :value="doc.status" 
              :severity="getStatusSeverity(doc.status)"
              class="status-tag"
            />
          </div>
        </template>
        
        <template #title>
          <div class="document-title" :title="doc.fileName">
            {{ doc.fileName }}
          </div>
        </template>
        
        <template #content>
          <div class="document-meta">
            <div class="meta-item">
              <i class="pi pi-th-large"></i>
              <span>{{ doc.chunkCount }} chunks</span>
            </div>
            <div class="meta-item">
              <i class="pi pi-database"></i>
              <span>{{ formatTokens(doc.tokenCount) }} tokens</span>
            </div>
            <div class="meta-item">
              <i class="pi pi-calendar"></i>
              <span>{{ formatDate(doc.createdAt) }}</span>
            </div>
          </div>
        </template>
        
        <template #footer>
          <div class="document-actions">
            <Button 
              icon="pi pi-eye"
              text
              rounded
              v-tooltip="'View'"
              @click="viewDocument(doc)"
            />
            <Button 
              icon="pi pi-refresh"
              text
              rounded
              v-tooltip="'Reindex'"
              @click="reindexDocument(doc)"
              :loading="reindexingId === doc.id"
            />
            <Button 
              icon="pi pi-trash"
              text
              rounded
              severity="danger"
              v-tooltip="'Delete'"
              @click="confirmDelete(doc)"
            />
          </div>
        </template>
      </Card>
    </div>
    
    <!-- Empty State -->
    <div v-else-if="!isLoading" class="empty-state">
      <i class="pi pi-inbox empty-icon"></i>
      <h3>No documents yet</h3>
      <p>Upload your first document to get started</p>
      <Button 
        label="Upload Document"
        icon="pi pi-upload"
        @click="fileUpload?.choose()"
      />
    </div>
    
    <!-- View Document Dialog -->
    <Dialog 
      v-model:visible="showViewDialog"
      header="Document Details"
      modal
      maximizable
      :style="{ width: '80vw', height: '80vh' }"
    >
      <div v-if="selectedDocument" class="document-detail">
        <div class="detail-header">
          <h2>{{ selectedDocument.fileName }}</h2>
          <div class="detail-badges">
            <Tag :value="selectedDocument.type" severity="info" />
            <Tag :value="selectedDocument.status" :severity="getStatusSeverity(selectedDocument.status)" />
          </div>
        </div>
        
        <div class="detail-stats">
          <div class="stat-item">
            <span class="stat-label">Chunks</span>
            <span class="stat-value">{{ selectedDocument.chunkCount }}</span>
          </div>
          <div class="stat-item">
            <span class="stat-label">Tokens</span>
            <span class="stat-value">{{ selectedDocument.tokenCount.toLocaleString() }}</span>
          </div>
          <div class="stat-item">
            <span class="stat-label">Added</span>
            <span class="stat-value">{{ formatDate(selectedDocument.createdAt) }}</span>
          </div>
        </div>
        
        <div class="detail-metadata">
          <h3>Metadata</h3>
          <pre>{{ JSON.stringify(selectedDocument.metadata, null, 2) }}</pre>
        </div>
      </div>
    </Dialog>
    
    <ConfirmDialog />
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useQuery, useMutation, useQueryClient } from '@tanstack/vue-query';
import { useConfirm } from 'primevue/useconfirm';
import { useToast } from 'primevue/usetoast';
import Card from 'primevue/card';
import Button from 'primevue/button';
import Tag from 'primevue/tag';
import InputText from 'primevue/inputtext';
import Dropdown from 'primevue/dropdown';
import FileUpload from 'primevue/fileupload';
import Dialog from 'primevue/dialog';
import ConfirmDialog from 'primevue/confirmdialog';
import { useProjectStore } from '@/stores/projects';
import { documentApi } from '@/services/api';
import type { Document } from '@/types';

const confirm = useConfirm();
const toast = useToast();
const queryClient = useQueryClient();
const projectStore = useProjectStore();

const searchQuery = ref('');
const typeFilter = ref<string | null>(null);
const showViewDialog = ref(false);
const selectedDocument = ref<Document | null>(null);
const reindexingId = ref<string | null>(null);
const fileUpload = ref<any>(null);

const uploadUrl = computed(() => {
  if (!projectStore.currentProject) return '';
  return `/api/projects/${projectStore.currentProject.id}/documents`;
});

const documentTypes = [
  { label: 'Text', value: 'txt' },
  { label: 'Code', value: 'code' },
  { label: 'JSON', value: 'json' },
  { label: 'YAML', value: 'yaml' },
  { label: 'CSV', value: 'csv' },
  { label: 'PDF', value: 'pdf' },
  { label: 'Word', value: 'docx' },
];

// Fetch documents
const { data: documents, isLoading, refetch: refreshDocuments } = useQuery({
  queryKey: ['documents', projectStore.currentProject?.id],
  queryFn: () => {
    if (!projectStore.currentProject) return [];
    return documentApi.getAll(projectStore.currentProject.id);
  },
  enabled: () => !!projectStore.currentProject,
});

// Filtered documents
const filteredDocuments = computed(() => {
  if (!documents.value) return [];
  
  return documents.value.filter((doc: Document) => {
    const matchesSearch = !searchQuery.value || 
      doc.fileName.toLowerCase().includes(searchQuery.value.toLowerCase());
    const matchesType = !typeFilter.value || doc.type === typeFilter.value;
    return matchesSearch && matchesType;
  });
});

// Reindex mutation
const reindexMutation = useMutation({
  mutationFn: documentApi.reindex,
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ['documents'] });
    toast.add({
      severity: 'success',
      summary: 'Reindexed',
      detail: 'Document reindexed successfully',
      life: 3000,
    });
  },
});

// Delete mutation
const deleteMutation = useMutation({
  mutationFn: documentApi.delete,
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ['documents'] });
    toast.add({
      severity: 'success',
      summary: 'Deleted',
      detail: 'Document deleted successfully',
      life: 3000,
    });
  },
});

function getDocumentIcon(type: string): string {
  const icons: Record<string, string> = {
    txt: 'pi pi-file-o',
    pdf: 'pi pi-file-pdf',
    docx: 'pi pi-file-word',
    code: 'pi pi-code',
    json: 'pi pi-code',
    yaml: 'pi pi-code',
    csv: 'pi pi-table',
  };
  return icons[type] || 'pi pi-file';
}

function getIconType(type: string): string {
  if (['json', 'yaml', 'code'].includes(type)) return 'code';
  return type;
}

function getStatusSeverity(status: string): string {
  const severities: Record<string, string> = {
    indexed: 'success',
    processing: 'warning',
    pending: 'secondary',
    error: 'danger',
  };
  return severities[status] || 'secondary';
}

function formatTokens(count: number): string {
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k`;
  return count.toString();
}

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString();
}

function viewDocument(doc: Document) {
  selectedDocument.value = doc;
  showViewDialog.value = true;
}

async function reindexDocument(doc: Document) {
  reindexingId.value = doc.id;
  try {
    await reindexMutation.mutateAsync(doc.id);
  } finally {
    reindexingId.value = null;
  }
}

function confirmDelete(doc: Document) {
  confirm.require({
    message: `Are you sure you want to delete "${doc.fileName}"?`,
    header: 'Delete Confirmation',
    icon: 'pi pi-exclamation-triangle',
    acceptClass: 'p-button-danger',
    accept: () => deleteMutation.mutate(doc.id),
  });
}

function onUpload() {
  queryClient.invalidateQueries({ queryKey: ['documents'] });
  toast.add({
    severity: 'success',
    summary: 'Uploaded',
    detail: 'Document uploaded successfully',
    life: 3000,
  });
}

function onUploadError() {
  toast.add({
    severity: 'error',
    summary: 'Upload Failed',
    detail: 'Failed to upload document',
    life: 3000,
  });
}
</script>

<style scoped>
.documents-page {
  max-width: 1400px;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
}

.page-title {
  font-size: 1.875rem;
  font-weight: 600;
  color: var(--text-color);
}

.filters-bar {
  display: flex;
  gap: 1rem;
  margin-bottom: 1.5rem;
  align-items: center;
}

.documents-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 1rem;
}

.document-card {
  display: flex;
  flex-direction: column;
}

.document-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 1rem;
  padding-bottom: 0;
}

.document-icon {
  width: 3rem;
  height: 3rem;
  border-radius: 0.75rem;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.25rem;
}

.status-tag {
  font-size: 0.75rem;
}

.document-title {
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.document-meta {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  color: var(--text-color-secondary);
  font-size: 0.875rem;
}

.meta-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.document-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.25rem;
}

.empty-state {
  text-align: center;
  padding: 4rem 2rem;
  color: var(--text-color-secondary);
}

.empty-icon {
  font-size: 4rem;
  margin-bottom: 1rem;
  opacity: 0.5;
}

.document-detail {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.detail-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.detail-badges {
  display: flex;
  gap: 0.5rem;
}

.detail-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
  padding: 1rem;
  background-color: var(--surface-ground);
  border-radius: 0.5rem;
}

.stat-item {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.stat-label {
  font-size: 0.875rem;
  color: var(--text-color-secondary);
}

.stat-value {
  font-size: 1.25rem;
  font-weight: 600;
}

.detail-metadata pre {
  background-color: var(--surface-ground);
  padding: 1rem;
  border-radius: 0.5rem;
  overflow-x: auto;
}
</style>
