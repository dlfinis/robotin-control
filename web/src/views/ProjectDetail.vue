<template>
  <div class="project-detail-page" v-if="project">
    <!-- Header -->
    <div class="page-header">
      <div class="header-left">
        <Button icon="pi pi-arrow-left" text rounded @click="goBack" />
        <div class="project-title">
          <h1>{{ project.name }}</h1>
          <Tag :value="project.status" :severity="getStatusSeverity(project.status)" />
        </div>
      </div>
      <div class="header-actions">
        <Button 
          icon="pi pi-pencil" 
          label="Edit"
          text
          @click="showEditDialog = true"
        />
        <Button 
          icon="pi pi-upload" 
          label="Add Document"
          @click="showUploadDialog = true"
        />
        <Button 
          icon="pi pi-ellipsis-v" 
          text
          @click="toggleMenu"
        />
        <Menu ref="menuRef" :model="menuItems" popup />
      </div>
    </div>
    
    <!-- Tabs -->
    <Tabs v-model:value="activeTab" class="project-tabs">
      <TabList>
        <Tab value="0">Overview</Tab>
        <Tab value="1">Documents</Tab>
        <Tab value="2">Knowledge Graph</Tab>
        <Tab value="3">Decisions</Tab>
        <Tab value="4">Settings</Tab>
      </TabList>
      <TabPanels>
        <TabPanel value="0">
        <div class="overview-grid">
          <!-- Description -->
          <Card class="description-card">
            <template #title>Description</template>
            <template #content>
              <p v-if="project.description">{{ project.description }}</p>
              <p v-else class="empty-text">No description provided</p>
            </template>
          </Card>
          
          <!-- Stats -->
          <Card class="stats-card">
            <template #title>Statistics</template>
            <template #content>
              <div class="stats-grid">
                <div class="stat-box">
                  <i class="pi pi-file"></i>
                  <span class="stat-number">{{ stats?.documentCount || 0 }}</span>
                  <span class="stat-label">Documents</span>
                </div>
                <div class="stat-box">
                  <i class="pi pi-th-large"></i>
                  <span class="stat-number">{{ stats?.chunkCount || 0 }}</span>
                  <span class="stat-label">Chunks</span>
                </div>
                <div class="stat-box">
                  <i class="pi pi-comments"></i>
                  <span class="stat-number">{{ stats?.queryCount || 0 }}</span>
                  <span class="stat-label">Queries</span>
                </div>
                <div class="stat-box">
                  <i class="pi pi-database"></i>
                  <span class="stat-number">{{ formatBytes(stats?.storageSize || 0) }}</span>
                  <span class="stat-label">Storage</span>
                </div>
              </div>
            </template>
          </Card>
          
          <!-- Phase -->
          <Card class="phase-card">
            <template #title>Project Phase</template>
            <template #content>
              <div class="phase-display">
                <Tag 
                  :value="project.phase || 'planning'" 
                  severity="info"
                  class="phase-tag"
                />
                <Button 
                  icon="pi pi-pencil" 
                  text
                  class="edit-phase-btn"
                  @click="showPhaseDialog = true"
                />
              </div>
            </template>
          </Card>
          
          <!-- Objectives -->
          <Card class="objectives-card">
            <template #title>
              <div class="card-title-with-action">
                <span>Objectives</span>
                <Button 
                  icon="pi pi-plus" 
                  text
                  rounded
                  @click="showAddObjective = true"
                />
              </div>
            </template>
            <template #content>
              <ul v-if="project.objectives?.length" class="objectives-list">
                <li v-for="(obj, idx) in project.objectives" :key="idx" class="objective-item">
                  <Checkbox :modelValue="true" :binary="true" disabled />
                  <span>{{ obj }}</span>
                  <Button 
                    icon="pi pi-times" 
                    text
                    class="remove-btn"
                    @click="removeObjective(idx as number)"
                  />
                </li>
              </ul>
              <p v-else class="empty-text">No objectives defined</p>
            </template>
          </Card>
          
          <!-- Recent Activity -->
          <Card class="activity-card">
            <template #title>Recent Activity</template>
            <template #content>
              <div v-if="recentActivity.length" class="activity-list">
                <div 
                  v-for="activity in recentActivity" 
                  :key="activity.id"
                  class="activity-item"
                >
                  <div class="activity-icon" :class="activity.type">
                    <i :class="getActivityIcon(activity.type)"></i>
                  </div>
                  <div class="activity-content">
                    <p class="activity-text">{{ activity.description }}</p>
                    <span class="activity-time">{{ formatDate(activity.timestamp) }}</span>
                  </div>
                </div>
              </div>
              <p v-else class="empty-text">No recent activity</p>
            </template>
          </Card>
          
          <!-- Decisions -->
          <Card class="decisions-card">
            <template #title>
              <div class="card-title-with-action">
                <span>Decisions</span>
                <Button 
                  icon="pi pi-plus" 
                  text
                  rounded
                  @click="showAddDecision = true"
                />
              </div>
            </template>
            <template #content>
              <div v-if="decisions.length" class="decisions-list">
                <div 
                  v-for="decision in decisions" 
                  :key="decision.id"
                  class="decision-item"
                  :class="decision.status"
                >
                  <div class="decision-header">
                    <Badge :value="decision.status" :severity="getDecisionSeverity(decision.status)" />
                    <span class="decision-date">{{ formatDate(decision.date) }}</span>
                  </div>
                  <p class="decision-text">{{ decision.description }}</p>
                  <span class="decision-author">by {{ decision.author }}</span>
                </div>
              </div>
              <p v-else class="empty-text">No decisions recorded</p>
            </template>
          </Card>
        </div>
        </TabPanel>
        
        <TabPanel value="1">
        <div class="documents-section">
          <DataTable 
            :value="documents" 
            :loading="isLoadingDocs"
            stripedRows
            paginator
            :rows="10"
          >
            <Column field="name" header="Name">
              <template #body="{ data }">
                <div class="doc-name-cell">
                  <i :class="getDocumentIcon(data.type)"></i>
                  <span>{{ data.name }}</span>
                </div>
              </template>
            </Column>
            <Column field="type" header="Type">
              <template #body="{ data }">
                <Tag :value="data.type" severity="secondary" />
              </template>
            </Column>
            <Column field="status" header="Status">
              <template #body="{ data }">
                <Tag :value="data.status" :severity="getStatusSeverity(data.status)" />
              </template>
            </Column>
            <Column field="chunkCount" header="Chunks" style="width: 100px" />
            <Column field="createdAt" header="Added">
              <template #body="{ data }">
                {{ formatDate(data.createdAt) }}
              </template>
            </Column>
            <Column style="width: 100px">
              <template #body="{ data }">
                <Button 
                  icon="pi pi-ellipsis-v" 
                  text
                  rounded
                  @click="showDocMenu($event, data)"
                />
              </template>
            </Column>
          </DataTable>
        </div>
        </TabPanel>
        
        <TabPanel value="4">
        <Card class="settings-card">
          <template #title>Project Settings</template>
          <template #content>
            <div class="settings-form">
              <div class="field">
                <label>Project Name</label>
                <InputText v-model="editForm.name" class="w-full" />
              </div>
              <div class="field">
                <label>Description</label>
                <Textarea v-model="editForm.description" rows="4" class="w-full" />
              </div>
              <div class="field">
                <label>Status</label>
                <Select 
                  v-model="editForm.status"
                  :options="statusOptions"
                  optionLabel="label"
                  optionValue="value"
                  class="w-full"
                />
              </div>
              <div class="field">
                <label>Phase</label>
                <Select 
                  v-model="editForm.phase"
                  :options="phaseOptions"
                  optionLabel="label"
                  optionValue="value"
                  class="w-full"
                />
              </div>
              <div class="form-actions">
                <Button label="Save Changes" @click="saveSettings" />
              </div>
            </div>
          </template>
        </Card>
        
        <Card class="danger-zone">
          <template #title>Danger Zone</template>
          <template #content>
            <div class="danger-actions">
              <div class="danger-item">
                <div>
                  <h4>Reindex All Documents</h4>
                  <p>Rebuild all embeddings and reprocess documents</p>
                </div>
                <Button 
                  label="Reindex" 
                  severity="warning"
                  @click="confirmReindex"
                />
              </div>
              <div class="danger-item">
                <div>
                  <h4>Delete Project</h4>
                  <p>Permanently delete this project and all its data</p>
                </div>
                <Button 
                  label="Delete" 
                  severity="danger"
                  @click="confirmDelete"
                />
              </div>
            </div>
          </template>
        </Card>
        </TabPanel>
      </TabPanels>
    </Tabs>
    
    <!-- Edit Dialog -->
    <Dialog v-model:visible="showEditDialog" header="Edit Project" modal>
      <div class="edit-form">
        <div class="field">
          <label>Name</label>
          <InputText v-model="editForm.name" class="w-full" />
        </div>
        <div class="field">
          <label>Description</label>
          <Textarea v-model="editForm.description" rows="4" class="w-full" />
        </div>
      </div>
      <template #footer>
        <Button label="Cancel" text @click="showEditDialog = false" />
        <Button label="Save" @click="saveEdit" />
      </template>
    </Dialog>
    
    <!-- Upload Dialog -->
    <Dialog v-model:visible="showUploadDialog" header="Upload Document" modal>
      <FileUpload 
        :url="uploadUrl"
        :multiple="true"
        accept="*/*"
        :maxFileSize="100000000"
        @upload="onUploadComplete"
        class="upload-component"
      />
    </Dialog>
    
    <ConfirmDialog />
    <Toast />
  </div>
  
  <div v-else class="loading-state">
    <ProgressSpinner />
    <p>Loading project...</p>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import { useConfirm } from 'primevue/useconfirm';
import { useToast } from 'primevue/usetoast';
import Button from 'primevue/button';
import Tabs from 'primevue/tabs';
import TabList from 'primevue/tablist';
import Tab from 'primevue/tab';
import TabPanels from 'primevue/tabpanels';
import TabPanel from 'primevue/tabpanel';
import Card from 'primevue/card';
import Tag from 'primevue/tag';
import Badge from 'primevue/badge';
import Checkbox from 'primevue/checkbox';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
import Select from 'primevue/select';
import FileUpload from 'primevue/fileupload';
import Menu from 'primevue/menu';
import ProgressSpinner from 'primevue/progressspinner';
import ConfirmDialog from 'primevue/confirmdialog';
import Toast from 'primevue/toast';
import { projectApi, documentApi } from '@/services/api';
import type { Document } from '@/types';

const route = useRoute();
const router = useRouter();
const confirm = useConfirm();
const toast = useToast();
const queryClient = useQueryClient();

const projectId = computed(() => route.params.id as string);
const activeTab = ref('0');
const showEditDialog = ref(false);
const showUploadDialog = ref(false);
const showPhaseDialog = ref(false);
const showAddObjective = ref(false);
const showAddDecision = ref(false);
const menuRef = ref();

const statusOptions = [
  { label: 'Active', value: 'active' },
  { label: 'Archived', value: 'archived' },
  { label: 'Completed', value: 'completed' },
];

const phaseOptions = [
  { label: 'Planning', value: 'planning' },
  { label: 'Design', value: 'design' },
  { label: 'Development', value: 'development' },
  { label: 'Testing', value: 'testing' },
  { label: 'Deployment', value: 'deployment' },
  { label: 'Maintenance', value: 'maintenance' },
];

// Fetch project
const { data: project } = useQuery({
  queryKey: ['project', projectId],
  queryFn: () => projectApi.getById(projectId.value),
});

// Fetch documents
const { data: documents, isLoading: isLoadingDocs } = useQuery({
  queryKey: ['documents', projectId],
  queryFn: () => documentApi.getAll(projectId.value),
  enabled: () => !!projectId.value,
});

// Fetch stats
const { data: stats } = useQuery({
  queryKey: ['project-stats', projectId],
  queryFn: () => projectApi.getStats(projectId.value),
  enabled: () => !!projectId.value,
});

// Edit form
const editForm = ref({
  name: '',
  description: '',
  status: 'active',
  phase: 'planning',
});

watch(project, (p) => {
  if (p) {
    editForm.value = {
      name: p.name,
      description: p.description || '',
      status: p.status,
      phase: p.phase || 'planning',
    };
  }
}, { immediate: true });

// Mock data for demo
const recentActivity = ref([
  { id: '1', type: 'document_added', description: 'Added architecture.md', timestamp: new Date().toISOString() },
  { id: '2', type: 'query_made', description: 'Query: "How does auth work?"', timestamp: new Date(Date.now() - 3600000).toISOString() },
  { id: '3', type: 'decision_made', description: 'Decision: Use PostgreSQL', timestamp: new Date(Date.now() - 86400000).toISOString() },
]);

const decisions = ref([
  { id: '1', description: 'Use PostgreSQL as primary database', status: 'accepted', date: new Date().toISOString(), author: 'team' },
  { id: '2', description: 'Implement JWT authentication', status: 'accepted', date: new Date().toISOString(), author: 'architect' },
]);

// Menu
const menuItems = [
  {
    label: 'Export Data',
    icon: 'pi pi-download',
    command: () => exportProject(),
  },
  {
    label: 'Duplicate',
    icon: 'pi pi-copy',
    command: () => duplicateProject(),
  },
  {
    separator: true,
  },
  {
    label: 'Archive',
    icon: 'pi pi-box',
    command: () => archiveProject(),
  },
];

function toggleMenu(event: Event) {
  menuRef.value?.toggle(event);
}

function goBack() {
  router.push('/projects');
}

function getStatusSeverity(status: string): string {
  const map: Record<string, string> = {
    active: 'success',
    archived: 'secondary',
    completed: 'info',
    pending: 'warning',
    processing: 'warning',
    indexed: 'success',
    error: 'danger',
  };
  return map[status] || 'secondary';
}

function getDecisionSeverity(status: string): string {
  const map: Record<string, string> = {
    accepted: 'success',
    rejected: 'danger',
    proposed: 'warning',
    superseded: 'secondary',
  };
  return map[status] || 'secondary';
}

function getActivityIcon(type: string): string {
  const map: Record<string, string> = {
    document_added: 'pi pi-file',
    query_made: 'pi pi-search',
    project_created: 'pi pi-folder',
    decision_made: 'pi pi-check-circle',
  };
  return map[type] || 'pi pi-info-circle';
}

function getDocumentIcon(type: string): string {
  const map: Record<string, string> = {
    txt: 'pi pi-file',
    pdf: 'pi pi-file-pdf',
    docx: 'pi pi-file-word',
    json: 'pi pi-code',
    yaml: 'pi pi-code',
    code: 'pi pi-code',
  };
  return map[type] || 'pi pi-file';
}

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString();
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

const uploadUrl = computed(() => `/api/projects/${projectId.value}/documents`);

function onUploadComplete() {
  showUploadDialog.value = false;
  queryClient.invalidateQueries({ queryKey: ['documents', projectId] });
  toast.add({ severity: 'success', summary: 'Uploaded', detail: 'Document uploaded successfully' });
}

function showDocMenu(_event: Event, doc: Document) {
  // Show context menu for document
  console.log('Doc menu:', doc);
}

function saveEdit() {
  // TODO: Implement save
  showEditDialog.value = false;
}

function saveSettings() {
  // TODO: Implement save
  toast.add({ severity: 'success', summary: 'Saved', detail: 'Settings saved successfully' });
}

function removeObjective(_idx: number) {
  // TODO: Implement remove
}

function exportProject() {
  // TODO: Implement export
}

function duplicateProject() {
  // TODO: Implement duplicate
}

function archiveProject() {
  // TODO: Implement archive
}

function confirmReindex() {
  confirm.require({
    message: 'This will reprocess all documents. Continue?',
    header: 'Reindex All Documents',
    icon: 'pi pi-exclamation-triangle',
    accept: () => {
      toast.add({ severity: 'info', summary: 'Reindexing', detail: 'Documents are being reindexed' });
    },
  });
}

function confirmDelete() {
  confirm.require({
    message: 'This will permanently delete the project and all its data. This cannot be undone.',
    header: 'Delete Project',
    icon: 'pi pi-exclamation-triangle',
    acceptClass: 'p-button-danger',
    accept: () => {
      // TODO: Implement delete
      router.push('/projects');
    },
  });
}
</script>

<style scoped>
.project-detail-page {
  height: calc(100vh - 60px);
  overflow-y: auto;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  border-bottom: 1px solid var(--surface-border);
  background-color: var(--surface-card);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.project-title {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.project-title h1 {
  margin: 0;
  font-size: 1.5rem;
}

.header-actions {
  display: flex;
  gap: 0.5rem;
}

.project-tabs :deep(.p-tabview-panels) {
  padding: 1rem;
}

.overview-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(400px, 1fr));
  gap: 1rem;
}

.card-title-with-action {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1rem;
}

.stat-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 1rem;
  background-color: var(--surface-ground);
  border-radius: 0.5rem;
}

.stat-box i {
  font-size: 1.5rem;
  color: var(--primary-color);
  margin-bottom: 0.5rem;
}

.stat-number {
  font-size: 1.5rem;
  font-weight: 600;
}

.stat-label {
  font-size: 0.875rem;
  color: var(--text-color-secondary);
}

.phase-display {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.phase-tag {
  font-size: 1rem;
  padding: 0.5rem 1rem;
}

.objectives-list {
  list-style: none;
  padding: 0;
  margin: 0;
}

.objective-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0;
  border-bottom: 1px solid var(--surface-border);
}

.objective-item:last-child {
  border-bottom: none;
}

.objective-item span {
  flex: 1;
}

.remove-btn {
  opacity: 0;
}

.objective-item:hover .remove-btn {
  opacity: 1;
}

.empty-text {
  color: var(--text-color-secondary);
  font-style: italic;
}

.activity-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.activity-item {
  display: flex;
  gap: 0.75rem;
}

.activity-icon {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--surface-ground);
}

.activity-icon.document_added {
  background-color: var(--blue-100);
  color: var(--blue-600);
}

.activity-icon.query_made {
  background-color: var(--green-100);
  color: var(--green-600);
}

.activity-icon.decision_made {
  background-color: var(--purple-100);
  color: var(--purple-600);
}

.activity-content {
  flex: 1;
}

.activity-text {
  margin: 0;
}

.activity-time {
  font-size: 0.75rem;
  color: var(--text-color-secondary);
}

.decisions-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.decision-item {
  padding: 1rem;
  background-color: var(--surface-ground);
  border-radius: 0.5rem;
  border-left: 4px solid transparent;
}

.decision-item.accepted {
  border-left-color: var(--green-500);
}

.decision-item.rejected {
  border-left-color: var(--red-500);
}

.decision-item.proposed {
  border-left-color: var(--orange-500);
}

.decision-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
}

.decision-date {
  font-size: 0.75rem;
  color: var(--text-color-secondary);
}

.decision-text {
  margin: 0 0 0.5rem 0;
}

.decision-author {
  font-size: 0.75rem;
  color: var(--text-color-secondary);
}

.documents-section {
  padding: 1rem;
}

.doc-name-cell {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.settings-card {
  max-width: 600px;
  margin-bottom: 2rem;
}

.settings-form .field {
  margin-bottom: 1.5rem;
}

.settings-form label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 500;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 2rem;
}

.danger-zone {
  max-width: 600px;
  border: 1px solid var(--red-200);
}

.danger-zone :deep(.p-card-title) {
  color: var(--red-600);
}

.danger-actions {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.danger-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  background-color: var(--red-50);
  border-radius: 0.5rem;
}

.danger-item h4 {
  margin: 0 0 0.25rem 0;
}

.danger-item p {
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-color-secondary);
}

.loading-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: calc(100vh - 60px);
  gap: 1rem;
  color: var(--text-color-secondary);
}

.upload-component :deep(.p-fileupload-content) {
  min-height: 200px;
}
</style>
