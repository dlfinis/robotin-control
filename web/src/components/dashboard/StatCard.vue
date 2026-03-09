<template>
  <Card class="stat-card">
    <template #content>
      <div class="stat-content">
        <div class="stat-icon" :class="`stat-icon--${color}`">
          <i :class="icon"></i>
        </div>
        <div class="stat-info">
          <span class="stat-value">{{ value }}</span>
          <span class="stat-title">{{ title }}</span>
        </div>
      </div>
    </template>
  </Card>
</template>

<script setup lang="ts">
import Card from 'primevue/card';

defineProps<{
  title: string;
  value: number;
  icon: string;
  color: 'blue' | 'green' | 'purple' | 'orange' | 'red';
}>();
</script>

<style scoped>
.stat-card {
  transition: transform 0.2s, box-shadow 0.2s;
}

.stat-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.stat-content {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.5rem;
}

.stat-icon {
  width: 3rem;
  height: 3rem;
  border-radius: 0.75rem;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.25rem;
}

.stat-icon--blue {
  background-color: var(--blue-100);
  color: var(--blue-700);
}

.stat-icon--green {
  background-color: var(--green-100);
  color: var(--green-700);
}

.stat-icon--purple {
  background-color: var(--purple-100);
  color: var(--purple-700);
}

.stat-icon--orange {
  background-color: var(--orange-100);
  color: var(--orange-700);
}

.stat-icon--red {
  background-color: var(--red-100);
  color: var(--red-700);
}

.stat-info {
  display: flex;
  flex-direction: column;
}

.stat-value {
  font-size: 1.875rem;
  font-weight: 700;
  color: var(--text-color);
  line-height: 1;
}

.stat-title {
  font-size: 0.875rem;
  color: var(--text-color-secondary);
  margin-top: 0.25rem;
}
</style>
