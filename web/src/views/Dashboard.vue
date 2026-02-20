<template>
  <div class="dashboard">
    <h1 class="page-title">Dashboard</h1>
    
    <!-- Stats Cards -->
    <div class="stats-grid">
      <StatCard
        title="Projects"
        :value="stats?.projects ?? 0"
        icon="pi pi-folder"
        color="blue"
      />
      <StatCard
        title="Documents"
        :value="stats?.documents ?? 0"
        icon="pi pi-file"
        color="green"
      />
      <StatCard
        title="Chunks"
        :value="stats?.chunks ?? 0"
        icon="pi pi-th-large"
        color="purple"
      />
      <StatCard
        title="Embeddings"
        :value="stats?.embeddings ?? 0"
        icon="pi pi-database"
        color="orange"
      />
    </div>
    
    <!-- Quick Actions -->
    <div class="quick-actions">
      <h2>Quick Actions</h2>
      <div class="actions-grid">
        <Button 
          label="New Project"
          icon="pi pi-plus"
          severity="primary"
          @click="showNewProjectDialog = true"
        />
        <Button 
          label="Add Document"
          icon="pi pi-upload"
          severity="secondary"
          @click="$router.push('/documents')"
        />
        <Button 
          label="Query Knowledge"
          icon="pi pi-comments"
          severity="secondary"
          @click="$router.push('/query')"
        />
        <Button 
          label="View Logs"
          icon="pi pi-terminal"
          severity="secondary"
          @click="$router.push('/logs')"
        />
      </div>
    </div>
    
    <!-- Recent Activity -->
    <div class="recent-activity">
      <h2>Recent Activity</h2>
      <DataTable 
        :value="recentDocuments" 
        :loading="isLoadingDocuments"
        class="p-datatable-sm"
      >
        <Column field="fileName" header="Document">
          <template #body="{ data }">
            <div class="document-cell">
              <i :class="getDocumentIcon(data.type)"></i>
              <span>{{ data.fileName }}</span>
            </div>
          </template>
        </Column>
        <Column field="type" header="Type">
          <template #body="{ data }">
            <Tag :value="data.type" severity="info" />
          </template>
        </Column>
        <Column field="chunkCount" header="Chunks">
          <template #body="{ data }">
            <Badge :value="data.chunkCount" />
          </template>
        </Column>
        <Column field="createdAt" header="Added">
          <template #body="{ data }">
            {{ formatDate(data.createdAt) }}
          </template>
        </Column>
      </DataTable>
    </div>
    
    <!-- New Project Dialog -->
    <Dialog 
      v-model:visible="showNewProjectDialog"
      header="Create New Project"
      modal
      :style="{ width: '450px' }"
    >
      <div class="form-field">
        <label for="projectName">Project Name *</label>
        <InputText 
          id="projectName"
          v-model="newProjectName"
          :class="{ 'p-invalid': projectNameError }"
          autofocus
        />
        <small v-if="projectNameError" class="p-error">{{ projectNameError }}</small>
      </div>
      
      <div class="form-field">
        <label for="projectDescription">Description</label>
        <Textarea 
          id="projectDescription"
          v-model="newProjectDescription"
          rows="3"
        />
      </div>
      
      <template #footer>
        <Button 
          label="Cancel" 
          text 
          @click="showNewProjectDialog = false"
        />
        <Button 
          label="Create" 
          :loading="isCreating"
          @click="createProject"
        />
      </template>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';

import { useQuery } from '@tanstack/vue-query';
import Button from 'primevue/button';

import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Tag from 'primevue/tag';
import Badge from 'primevue/badge';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
import { useProjectStore } from '@/stores/projects';
import { statsApi, documentApi } from '@/services/api';
import StatCard from '@/components/dashboard/StatCard.vue';


const projectStore = useProjectStore();

// Stats
const { data: stats } = useQuery({
  queryKey: ['stats'],
  queryFn: statsApi.getSystemStats,
});

// Recent documents (from current project or all)
const { data: recentDocuments, isLoading: isLoadingDocuments } = useQuery({
  queryKey: ['documents', 'recent'],
  queryFn: async () => {
    if (!projectStore.currentProject) return [];
    const docs = await documentApi.getAll(projectStore.currentProject.id);
    return docs.slice(0, 5); // Last 5
  },
  enabled: () => !!projectStore.currentProject,
});

// New project dialog
const showNewProjectDialog = ref(false);
const newProjectName = ref('');
const newProjectDescription = ref('');
const projectNameError = ref('');
const isCreating = ref(false);

async function createProject() {
  if (!newProjectName.value.trim()) {
    projectNameError.value = 'Project name is required';
    return;
  }
  
  isCreating.value = true;
  try {
    await projectStore.createProject.mutateAsync({
      name: newProjectName.value,
      description: newProjectDescription.value,
    });
    
    showNewProjectDialog.value = false;
    newProjectName.value = '';
    newProjectDescription.value = '';
    projectNameError.value = '';
  } finally {
    isCreating.value = false;
  }
}

function getDocumentIcon(type: string): string {
  const icons: Record<string, string> = {
    txt: 'pi pi-file-o',
    pdf: 'pi pi-file-pdf',
    code: 'pi pi-code',
    json: 'pi pi-code',
    yaml: 'pi pi-code',
    csv: 'pi pi-table',
    docx: 'pi pi-file-word',
  };
  return icons[type] || 'pi pi-file';
}

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString();
}
</script>

<style scoped>
.dashboard {
  max-width: 1200px;
}

.page-title {
  font-size: 1.875rem;
  font-weight: 600;
  margin-bottom: 1.5rem;
  color: var(--text-color);
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 1rem;
  margin-bottom: 2rem;
}

.quick-actions {
  margin-bottom: 2rem;
}

.quick-actions h2 {
  font-size: 1.25rem;
  font-weight: 600;
  margin-bottom: 1rem;
}

.actions-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 1rem;
}

.recent-activity h2 {
  font-size: 1.25rem;
  font-weight: 600;
  margin-bottom: 1rem;
}

.document-cell {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.document-cell i {
  color: var(--text-color-secondary);
}

.form-field {
  margin-bottom: 1rem;
}

.form-field label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 500;
}

.form-field input,
.form-field textarea {
  width: 100%;
}
</style>
