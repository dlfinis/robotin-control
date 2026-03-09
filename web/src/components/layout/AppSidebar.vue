<template>
  <aside class="sidebar" :class="{ open }">
    <nav class="sidebar-nav">
      <template v-for="route in navRoutes" :key="route.name">
        <!-- Disabled route - use div instead of router-link -->
        <div
          v-if="isRouteDisabled(route)"
          class="nav-item disabled"
          @click="handleDisabledClick(route)"
        >
          <i :class="route.meta?.icon"></i>
          <span class="nav-label">{{ route.meta?.title }}</span>
          <i 
            class="pi pi-lock disabled-icon"
            v-tooltip="'Select a project to access'"
          ></i>
        </div>
        
        <!-- Enabled route - use router-link -->
        <router-link
          v-else
          :to="{ name: route.name }"
          class="nav-item"
          :class="{ active: $route.name === route.name }"
          @click="$emit('close')"
        >
          <i :class="route.meta?.icon"></i>
          <span class="nav-label">{{ route.meta?.title }}</span>
        </router-link>
      </template>
    </nav>
    
    <div class="sidebar-footer">
      <div class="project-selector" v-if="projectStore.currentProject">
        <i class="pi pi-folder"></i>
        <span class="project-name">{{ projectStore.currentProject.name }}</span>
      </div>
      <div v-else class="no-project">
        <i class="pi pi-exclamation-circle"></i>
        <span>No project selected</span>
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { routes } from '@/router';
import { useProjectStore } from '@/stores/projects';
import { useToast } from 'primevue/usetoast';

defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  close: [];
}>();

const $route = useRoute();
const router = useRouter();
const projectStore = useProjectStore();
const toast = useToast();

// Routes that require a project to be selected
const projectRequiredRoutes = ['Query', 'Memory', 'KnowledgeGraph', 'Documents'];

const navRoutes = computed(() => {
  const appRoute = routes.find(r => r.path === '/');
  if (!appRoute?.children) return [];
  
  return appRoute.children.filter(
    (r: any) => r.meta?.icon && !r.meta?.hideInNav
  );
});

function isRouteDisabled(route: any): boolean {
  return projectRequiredRoutes.includes(route.name) && !projectStore.currentProject;
}

function handleDisabledClick(_route: any) {
  toast.add({
    severity: 'warn',
    summary: 'Project Required',
    detail: 'Please select or create a project to access this feature',
    life: 3000,
  });
  
  // Navigate to projects page
  router.push('/projects');
  emit('close');
}
</script>

<style scoped>
.sidebar {
  width: 240px;
  background-color: var(--surface-card);
  border-right: 1px solid var(--surface-border);
  display: flex;
  flex-direction: column;
  transition: transform 0.3s ease, width 0.3s ease;
}

.sidebar-nav {
  flex: 1;
  padding: 1rem 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  border-radius: 0.5rem;
  color: var(--text-color);
  text-decoration: none;
  transition: background-color 0.2s, color 0.2s, opacity 0.2s;
  cursor: pointer;
}

.nav-item:hover:not(.disabled) {
  background-color: var(--surface-hover);
}

.nav-item.active {
  background-color: var(--primary-color);
  color: var(--primary-color-text);
}

.nav-item.disabled {
  opacity: 0.5;
  cursor: not-allowed;
  color: var(--text-color-secondary);
}

.nav-item.disabled:hover {
  background-color: var(--surface-hover);
}

.nav-item i {
  font-size: 1.25rem;
  width: 1.5rem;
  text-align: center;
}

.nav-label {
  font-size: 0.9375rem;
  font-weight: 500;
  flex: 1;
}

.disabled-icon {
  font-size: 0.875rem !important;
  color: var(--orange-500);
}

.sidebar-footer {
  padding: 1rem;
  border-top: 2px solid var(--surface-border);
  background-color: var(--surface-card);
  flex-shrink: 0;
}

.project-selector {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem;
  background-color: var(--surface-ground);
  border-radius: 0.5rem;
}

.project-selector i {
  color: var(--primary-color);
}

.project-name {
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.no-project {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem;
  color: var(--text-color-secondary);
  font-size: 0.875rem;
  background-color: var(--orange-50);
  border-radius: 0.5rem;
  border: 1px dashed var(--orange-200);
}

.no-project i {
  color: var(--orange-500);
}

/* Mobile responsive */
@media (max-width: 768px) {
  .sidebar {
    position: fixed;
    left: 0;
    top: 60px;
    bottom: 0;
    z-index: 100;
    transform: translateX(-100%);
  }
  
  .sidebar.open {
    transform: translateX(0);
  }
}
</style>
