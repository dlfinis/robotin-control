import { createRouter, createWebHistory } from 'vue-router';
import { useProjectStore } from '@/stores/projects';

export const routes = [
  {
    path: '/',
    component: () => import('@/layouts/AppLayout.vue'),
    children: [
      {
        path: '',
        name: 'dashboard',
        component: () => import('@/views/Dashboard.vue'),
        meta: { title: 'Dashboard', icon: 'pi pi-home' },
      },
      {
        path: 'projects',
        name: 'projects',
        component: () => import('@/views/Projects.vue'),
        meta: { title: 'Projects', icon: 'pi pi-folder' },
      },
      {
        path: 'projects/:id',
        name: 'project-detail',
        component: () => import('@/views/ProjectDetail.vue'),
        meta: { title: 'Project Details', hideInNav: true },
      },
      {
        path: 'documents',
        name: 'documents',
        component: () => import('@/views/Documents.vue'),
        meta: { title: 'Documents', icon: 'pi pi-file' },
      },
      {
        path: 'query',
        name: 'query',
        component: () => import('@/views/Query.vue'),
        meta: { title: 'Query', icon: 'pi pi-comments' },
      },
      {
        path: 'logs',
        name: 'logs',
        component: () => import('@/views/Logs.vue'),
        meta: { title: 'Processing Logs', icon: 'pi pi-terminal' },
      },
      {
        path: 'memory',
        name: 'memory',
        component: () => import('@/views/Memory.vue'),
        meta: { title: 'Context Memory', icon: 'pi pi-history' },
      },
      {
        path: 'graph',
        name: 'graph',
        component: () => import('@/views/KnowledgeGraph.vue'),
        meta: { title: 'Knowledge Graph', icon: 'pi pi-share-alt' },
      },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/views/NotFound.vue'),
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

// Navigation guard to ensure project is selected
router.beforeEach((to, _from, next) => {
  const projectStore = useProjectStore();
  
  // Allow navigation to dashboard and projects without selected project
  if (to.name === 'dashboard' || to.name === 'projects' || to.name === 'not-found') {
    next();
    return;
  }
  
  // For other routes, check if project is selected
  if (!projectStore.currentProject && to.name !== 'projects') {
    next({ name: 'projects' });
    return;
  }
  
  next();
});

export default router;
