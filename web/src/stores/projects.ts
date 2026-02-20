import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { useQuery, useMutation, useQueryClient } from '@tanstack/vue-query';
import { projectApi } from '@/services/api';
import type { Project } from '@/types';

export const useProjectStore = defineStore('projects', () => {
  // State
  const currentProjectId = ref<string | null>(localStorage.getItem('currentProjectId'));
  
  // Query Client
  const queryClient = useQueryClient();
  
  // Queries
  const { data: projects, isLoading: isLoadingProjects } = useQuery({
    queryKey: ['projects'],
    queryFn: projectApi.getAll,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
  
  const { data: currentProject, error: currentProjectError } = useQuery({
    queryKey: ['projects', currentProjectId],
    queryFn: () => projectApi.getById(currentProjectId.value!),
    enabled: () => !!currentProjectId.value,
  });
  
  // Clear localStorage if project not found
  if (currentProjectError) {
    console.log('[ProjectStore] Project not found, clearing localStorage');
    currentProjectId.value = null;
    localStorage.removeItem('currentProjectId');
  }
  
  // Mutations
  const createProject = useMutation({
    mutationFn: projectApi.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
  });
  
  const updateProject = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Project> }) => 
      projectApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
  });
  
  const deleteProject = useMutation({
    mutationFn: projectApi.delete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      if (currentProjectId.value) {
        setCurrentProject(null);
      }
    },
  });
  
  // Actions
  function setCurrentProject(id: string | null) {
    currentProjectId.value = id;
    if (id) {
      localStorage.setItem('currentProjectId', id);
    } else {
      localStorage.removeItem('currentProjectId');
    }
  }
  
  // Getters
  const projectCount = computed(() => projects.value?.length ?? 0);
  
  const getProjectById = computed(() => (id: string) => 
    projects.value?.find((p: Project) => p.id === id)
  );
  
  return {
    // State
    projects,
    currentProject,
    currentProjectId,
    isLoadingProjects,
    
    // Actions
    setCurrentProject,
    createProject,
    updateProject,
    deleteProject,
    
    // Getters
    projectCount,
    getProjectById,
  };
});
