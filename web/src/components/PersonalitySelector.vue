<template>
  <div class="personality-selector">
    <div class="selector-header" @click="toggleExpanded">
      <div class="current-personality">
        <span class="personality-icon">{{ currentPersonality?.icon || '🎩' }}</span>
        <div class="personality-info">
          <span class="personality-name">{{ currentPersonality?.name || 'Alfred' }}</span>
          <span class="personality-tagline">{{ currentTagline }}</span>
        </div>
      </div>
      <i :class="expanded ? 'pi pi-chevron-up' : 'pi pi-chevron-down'"></i>
    </div>
    
    <div v-show="expanded" class="personality-options">
      <div 
        v-for="preset in presets" 
        :key="preset.type"
        class="personality-option"
        :class="{ active: selectedType === preset.type }"
        :style="{ '--personality-color': preset.color }"
        @click="selectPersonality(preset.type)"
      >
        <div class="option-header">
          <span class="option-icon">{{ preset.icon }}</span>
          <div class="option-info">
            <span class="option-name">{{ preset.name }}</span>
            <p class="option-description">{{ preset.description }}</p>
          </div>
          <i v-if="selectedType === preset.type" class="pi pi-check check-icon"></i>
        </div>
        
        <div class="option-traits">
          <Tag 
            v-for="tag in personalityTags[preset.type]" 
            :key="tag"
            :value="tag"
            class="trait-tag"
            severity="secondary"
          />
        </div>
        
        <blockquote v-if="personalityQuotes[preset.type]" class="option-quote">
          "{{ personalityQuotes[preset.type] }}"
        </blockquote>
        
        <div class="trait-bars">
          <div class="trait-bar">
            <span>Formalidad</span>
            <ProgressBar :value="preset.traits.formality * 10" :showValue="false" class="trait-progress" />
          </div>
          <div class="trait-bar">
            <span>Humor</span>
            <ProgressBar :value="preset.traits.humor * 10" :showValue="false" class="trait-progress" />
          </div>
          <div class="trait-bar">
            <span>Entusiasmo</span>
            <ProgressBar :value="preset.traits.enthusiasm * 10" :showValue="false" class="trait-progress" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import Tag from 'primevue/tag';
import ProgressBar from 'primevue/progressbar';
import { usePersonalityStore, type PersonalityType } from '@/stores/personality';

// Vue 3.5+ defineProps destructuring
const { 
  modelValue, 
  sessionId: _sessionId = undefined 
} = defineProps<{
  modelValue: PersonalityType;
  sessionId?: string;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: PersonalityType): void;
  (e: 'change', value: PersonalityType): void;
}>();

const personalityStore = usePersonalityStore();
const expanded = ref(false);
const selectedType = computed(() => modelValue);

const currentPersonality = computed(() => {
  return personalityStore.presets.find(p => p.type === selectedType.value);
});

const currentTagline = computed(() => {
  const type = selectedType.value;
  if (type === 'alfred') return 'A su servicio, sir/madam';
  if (type === 'tars') return 'Humor setting: 75%';
  if (type === 'guide') return 'Don\'t panic!';
  if (type === 'jarvis') return 'At your command';
  if (type === 'kitt') return 'Probability of success: 94%';
  return 'Personalizado';
});

const presets = computed(() => personalityStore.presets);
const personalityTags = personalityStore.personalityTags;
const personalityQuotes = personalityStore.personalityQuotes;

function toggleExpanded() {
  expanded.value = !expanded.value;
}

function selectPersonality(type: PersonalityType) {
  emit('update:modelValue', type);
  emit('change', type);
  expanded.value = false;
}

// Load personalities on mount
watch(() => personalityStore.presets.length, (len) => {
  if (len === 0) {
    personalityStore.fetchPersonalities(_sessionId);
  }
}, { immediate: true });
</script>

<style scoped>
.personality-selector {
  background: var(--surface-card);
  border-radius: 0.75rem;
  border: 1px solid var(--surface-border);
  overflow: hidden;
}

.selector-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 1rem;
  cursor: pointer;
  transition: background-color 0.2s;
}

.selector-header:hover {
  background-color: var(--surface-hover);
}

.current-personality {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.personality-icon {
  font-size: 1.5rem;
}

.personality-info {
  display: flex;
  flex-direction: column;
}

.personality-name {
  font-weight: 600;
  color: var(--text-color);
}

.personality-tagline {
  font-size: 0.75rem;
  color: var(--text-color-secondary);
  font-style: italic;
}

.personality-options {
  max-height: 60vh;
  overflow-y: auto;
  border-top: 1px solid var(--surface-border);
}

.personality-option {
  padding: 1rem;
  border-bottom: 1px solid var(--surface-border);
  cursor: pointer;
  transition: all 0.2s;
  border-left: 3px solid transparent;
}

.personality-option:hover {
  background-color: var(--surface-hover);
}

.personality-option.active {
  background-color: var(--personality-color, var(--primary-color-soft, rgba(59, 130, 246, 0.1)));
  border-left-color: var(--personality-color, var(--primary-color));
}

.option-header {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  margin-bottom: 0.5rem;
}

.option-icon {
  font-size: 1.75rem;
  flex-shrink: 0;
}

.option-info {
  flex: 1;
  min-width: 0;
}

.option-name {
  font-weight: 600;
  color: var(--text-color);
  display: block;
}

.option-description {
  font-size: 0.8rem;
  color: var(--text-color-secondary);
  margin: 0.25rem 0 0 0;
  line-height: 1.4;
}

.check-icon {
  color: var(--primary-color);
  font-weight: bold;
}

.option-traits {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
  margin-bottom: 0.75rem;
}

.trait-tag {
  font-size: 0.7rem;
  padding: 0.15rem 0.5rem;
}

.option-quote {
  font-size: 0.8rem;
  font-style: italic;
  color: var(--text-color-secondary);
  border-left: 2px solid var(--surface-border);
  padding-left: 0.75rem;
  margin: 0 0 0.75rem 0;
  line-height: 1.4;
}

.trait-bars {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.trait-bar {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.7rem;
  color: var(--text-color-secondary);
}

.trait-bar span {
  width: 4.5rem;
  flex-shrink: 0;
}

.trait-progress {
  flex: 1;
  height: 4px;
}

.trait-progress :deep(.p-progressbar-value) {
  background: var(--personality-color, var(--primary-color));
}
</style>
