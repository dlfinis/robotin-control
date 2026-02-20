<template>
  <div class="app-layout">
    <AppHeader 
      :sidebar-open="sidebarOpen" 
      @toggle-sidebar="sidebarOpen = !sidebarOpen"
      @settings-changed="onSettingsChanged"
    />
    
    <div class="app-body">
      <AppSidebar 
        :open="sidebarOpen"
        @close="sidebarOpen = false"
      />
      
      <main class="app-main" :class="{ 'sidebar-closed': !sidebarOpen }">
        <router-view v-slot="{ Component }">
          <transition name="fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </main>
    </div>
    
    <Toast position="bottom-right" />
    <ConfirmDialog />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import Toast from 'primevue/toast';
import ConfirmDialog from 'primevue/confirmdialog';
import AppHeader from '@/components/layout/AppHeader.vue';
import AppSidebar from '@/components/layout/AppSidebar.vue';
import { updateApiBaseUrl } from '@/services/api/client';

const sidebarOpen = ref(true);

function onSettingsChanged(settings: any) {
  // Update API client base URL when settings change
  updateApiBaseUrl();
  console.log('[AppLayout] Settings updated:', settings);
}
</script>

<style scoped>
.app-layout {
  display: flex;
  flex-direction: column;
  height: 100vh;
  overflow: hidden;
}

.app-body {
  display: flex;
  flex: 1;
  overflow: hidden;
}

.app-main {
  flex: 1;
  overflow: hidden;
  transition: margin-left 0.3s ease;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
