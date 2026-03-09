<template>
  <div class="not-found">
    <i class="pi pi-exclamation-circle"></i>
    <h1>404 - Page Not Found</h1>
    <p>The page you're looking for doesn't exist.</p>
    <router-link to="/">
      <Button label="Go Home" icon="pi pi-home" />
    </router-link>
  </div>
</template>

<script setup lang="ts">
import Button from 'primevue/button';
</script>

<style scoped>
.not-found {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100vh;
  text-align: center;
  gap: 1rem;
}

.not-found i {
  font-size: 4rem;
  color: var(--text-color-secondary);
}

.not-found h1 {
  margin: 0;
}

.not-found p {
  color: var(--text-color-secondary);
}
</style>
