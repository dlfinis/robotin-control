<template>
  <div class="projects-page">
    <div class="page-header">
      <h1 class="page-title">Projects</h1>
      <Button 
        label="New Project"
        icon="pi pi-plus"
        @click="showCreateDialog = true"
      />
    </div>
    
    <DataTable 
      :value="projects" 
      :loading="isLoading"
      class="p-datatable-striped"
      paginator
      :rows="10"
      :rowsPerPageOptions="[5, 10, 25]"
    >
      <Column field="name" header="Name" sortable>
        <template #body="{ data }">
          <div class="project-name-cell">
            <i class="pi pi-folder text-primary"></i>
            <span class="font-medium">{{ data.name }}</span>
          </div>
        </template>
      </Column>
      
      <Column field="description" header="Description">
        <template #body="{ data }">
          <span class="text-secondary">{{ data.description || '-' }}</span>
        </template>
      </Column>
      
      <Column field="documentCount" header="Documents" sortable>
        <template #body="{ data }">
          <Badge :value="data.documentCount" severity="secondary" />
        </template>
      </Column>
      
      <Column field="updatedAt" header="Last Updated" sortable>
        <template #body="{ data }">
          {{ formatDate(data.updatedAt) }}
        </template>
      </Column>
      
      <Column header="Actions" :exportable="false" style="min-width: 8rem">
        <template #body="{ data }">
          <div class="action-buttons">
            <Button 
              icon="pi pi-sign-in"
              text
              rounded
              v-tooltip="'Select'"
              @click="selectProject(data)"
            />
            <Button 
              icon="pi pi-pencil"
              text
              rounded
              v-tooltip="'Edit'"
              @click="editProject(data)"
            />
            <Button 
              icon="pi pi-trash"
              text
              rounded
              severity="danger"
              v-tooltip="'Delete'"
              @click="confirmDelete(data)"
            />
          </div>
        </template>
      </Column>
    </DataTable>
    
    <!-- Create/Edit Dialog -->
    <Dialog 
      v-model:visible="showCreateDialog"
      :header="editingProject ? 'Edit Project' : 'Create New Project'"
      modal
      :style="{ width: '450px' }"
    >
      <div class="form-field">
        <label for="projectName">Project Name *</label>
        <InputText 
          id="projectName"
          v-model="projectForm.name"
          :class="{ 'p-invalid': formErrors.name }"
          autofocus
        />
        <small v-if="formErrors.name" class="p-error">{{ formErrors.name }}</small>
      </div>
      
      <div class="form-field">
        <label for="projectDescription">Description</label>
        <Textarea 
          id="projectDescription"
          v-model="projectForm.description"
          rows="3"
        />
      </div>
      
      <template #footer>
        <Button 
          label="Cancel" 
          text 
          @click="closeDialog"
        />
        <Button 
          :label="editingProject ? 'Save' : 'Create'"
          :loading="isSaving"
          @click="saveProject"
        />
      </template>
    </Dialog>
    
    <!-- Delete Confirmation -->
    <ConfirmDialog />
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useRouter } from 'vue-router';
import { useConfirm } from 'primevue/useconfirm';
import { useToast } from 'primevue/usetoast';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Button from 'primevue/button';
import Badge from 'primevue/badge';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
import ConfirmDialog from 'primevue/confirmdialog';
import { useProjectStore } from '@/stores/projects';
import type { Project } from '@/types';

const router = useRouter();
const confirm = useConfirm();
const toast = useToast();
const projectStore = useProjectStore();

const projects = computed(() => projectStore.projects ?? []);
const isLoading = computed(() => projectStore.isLoadingProjects);

// Dialog state
const showCreateDialog = ref(false);
const editingProject = ref<Project | null>(null);
const projectForm = ref({ name: '', description: '' });
const formErrors = ref({ name: '' });
const isSaving = ref(false);

function selectProject(project: Project) {
  projectStore.setCurrentProject(project.id);
  toast.add({
    severity: 'success',
    summary: 'Project Selected',
    detail: `Now working with "${project.name}"`,
    life: 3000,
  });
  router.push('/');
}

function editProject(project: Project) {
  editingProject.value = project;
  projectForm.value = {
    name: project.name,
    description: project.description || '',
  };
  showCreateDialog.value = true;
}

function closeDialog() {
  showCreateDialog.value = false;
  editingProject.value = null;
  projectForm.value = { name: '', description: '' };
  formErrors.value = { name: '' };
}

async function saveProject() {
  if (!projectForm.value.name.trim()) {
    formErrors.value.name = 'Project name is required';
    return;
  }
  
  isSaving.value = true;
  try {
    if (editingProject.value) {
      await projectStore.updateProject.mutateAsync({
        id: editingProject.value.id,
        data: projectForm.value,
      });
      toast.add({
        severity: 'success',
        summary: 'Project Updated',
        detail: 'Changes saved successfully',
        life: 3000,
      });
    } else {
      await projectStore.createProject.mutateAsync(projectForm.value);
      toast.add({
        severity: 'success',
        summary: 'Project Created',
        detail: 'New project created successfully',
        life: 3000,
      });
    }
    closeDialog();
  } catch (error) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: 'Failed to save project',
      life: 3000,
    });
  } finally {
    isSaving.value = false;
  }
}

function confirmDelete(project: Project) {
  confirm.require({
    message: `Are you sure you want to delete "${project.name}"?`,
    header: 'Delete Confirmation',
    icon: 'pi pi-exclamation-triangle',
    acceptClass: 'p-button-danger',
    accept: async () => {
      try {
        await projectStore.deleteProject.mutateAsync(project.id);
        toast.add({
          severity: 'success',
          summary: 'Deleted',
          detail: 'Project deleted successfully',
          life: 3000,
        });
      } catch (error) {
        toast.add({
          severity: 'error',
          summary: 'Error',
          detail: 'Failed to delete project',
          life: 3000,
        });
      }
    },
  });
}

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
</script>

<style scoped>
.projects-page {
  max-width: 1200px;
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

.project-name-cell {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.action-buttons {
  display: flex;
  gap: 0.25rem;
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
