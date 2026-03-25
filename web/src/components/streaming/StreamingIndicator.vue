<template>
  <div class="streaming-indicator">
    <div class="dots">
      <span v-for="i in 3" :key="i" :class="['dot', { active: currentDot >= i }]" />
    </div>
    <span v-if="message" class="streaming-message">{{ message }}</span>
    <span v-else class="streaming-message">Thinking</span>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from "vue";

interface Props {
  message?: string;
  interval?: number;
}

const props = withDefaults(defineProps<Props>(), {
  message: "",
  interval: 500,
});

const currentDot = ref(0);
let intervalId: ReturnType<typeof setInterval> | null = null;

onMounted(() => {
  intervalId = setInterval(() => {
    currentDot.value = (currentDot.value % 3) + 1;
  }, props.interval);
});

onUnmounted(() => {
  if (intervalId) {
    clearInterval(intervalId);
  }
});
</script>

<style scoped>
.streaming-indicator {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0;
}

.dots {
  display: flex;
  gap: 0.25rem;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--text-muted);
  opacity: 0.3;
  transition: opacity 0.2s;
}

.dot.active {
  opacity: 1;
  background: var(--primary-color);
}

.streaming-message {
  font-size: 0.875rem;
  color: var(--text-muted);
  font-style: italic;
}
</style>
