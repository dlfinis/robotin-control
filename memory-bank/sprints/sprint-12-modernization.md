# Sprint 12: Modernización de Stack Frontend

**Fecha**: 2026-03-04 al 2026-03-11  
**Objetivo**: Actualizar el stack frontend a las últimas versiones estables y adoptar mejores prácticas de Vue 3.5+

---

## Contexto

El proyecto actualmente usa Vue 3.5.28, Vite 5.4.21 y TypeScript 5.9.3. Aunque son versiones recientes, existen mejoras significativas disponibles:

- **Vite 6** está estable con mejor rendimiento
- **Vue 3.5+** introduce nuevas features que simplifican el código
- **Pinia 3.0** tiene mejoras en el ecosistema
- Nuestras configuraciones son básicas y pueden optimizarse

---

## Objetivos del Sprint

### 1. Actualización de Dependencias (Prioridad: Alta)

#### 1.1 Vite 5.4 → 6.x
**Archivos a modificar:**
- `web/package.json`

**Tareas:**
- [ ] Actualizar vite a ^6.0.0
- [ ] Revisar breaking changes en Vite 6
- [ ] Validar build y dev server funcionan
- [ ] Optimizar configuración con nuevas opciones

**Breaking changes a verificar:**
- API de environments (nuevo sistema)
- Cambios en SSR (si aplica)
- Comportamiento de optimizeDeps

#### 1.2 Pinia 2.x → 3.x (Evaluar)
**Archivos a modificar:**
- `web/package.json`
- Stores si hay breaking changes

**Tareas:**
- [ ] Revisar changelog de Pinia 3.0
- [ ] Evaluar esfuerzo de migración
- [ ] Decidir si actualizar o mantener

---

### 2. Adopción de Features Vue 3.5+ (Prioridad: Alta)

#### 2.1 `defineProps` Destructuring
**Archivos a migrar gradualmente:**
- `web/src/components/ReasoningPaths.vue`
- `web/src/components/EnhancedSourcesPanel.vue`
- `web/src/components/PersonalitySelector.vue`
- `web/src/components/dashboard/StatCard.vue`
- `web/src/components/layout/AppHeader.vue`
- `web/src/components/layout/AppSidebar.vue`

**Patrón de migración:**
```typescript
// ANTES
const props = defineProps<{
  paths: ReasoningPath[];
  inferenceId?: string;
  showFeedbackButton?: boolean;
}>();

// DESPUÉS (Vue 3.5+)
const { 
  paths, 
  inferenceId = undefined, 
  showFeedbackButton = false 
} = defineProps<{
  paths: ReasoningPath[];
  inferenceId?: string;
  showFeedbackButton?: boolean;
}>();
```

**Nota:** Las variables destructuradas deben usarse con cuidado en watchers (se necesitan getters).

#### 2.2 `useTemplateRef` en lugar de `ref` para templates
**Archivos a actualizar:**
- `web/src/views/Query.vue` (messagesContainer)
- `web/src/views/KnowledgeGraph.vue` (graphRef)
- `web/src/views/Documents.vue` (uploadRef)

**Ejemplo:**
```typescript
// ANTES
const graphRef = ref<HTMLElement>();

// DESPUÉS
const graphRef = useTemplateRef<HTMLElement>('graphRef');
```

#### 2.3 `useId` para IDs únicos (accesibilidad)
**Usar en:**
- Formularios con labels
- Atributos aria-*
- Componentes que necesitan IDs únicos

**Ejemplo:**
```typescript
const inputId = useId(); // Genera ID SSR-safe
```

---

### 3. Optimización de Configuración Vite (Prioridad: Media)

#### 3.1 Mejoras en `vite.config.ts`
**Archivos:**
- `web/vite.config.ts`

**Optimizaciones:**
```typescript
export default defineConfig({
  plugins: [vue()],
  
  // Target más moderno
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: true,
    
    // Oxc minifier (más rápido que esbuild/Terser)
    minify: 'oxc',
    
    // Code splitting optimizado
    rollupOptions: {
      output: {
        manualChunks: {
          'vue-vendor': ['vue', 'vue-router', 'pinia'],
          'ui-vendor': ['primevue', 'primeicons'],
          'utils': ['marked', 'dompurify', 'axios'],
        },
      },
    },
    
    // Límite para inline de assets
    assetsInlineLimit: 4096,
  },
  
  // Optimizaciones de dependencias
  optimizeDeps: {
    include: ['vue', 'vue-router', 'pinia', 'primevue', 'marked'],
  },
  
  // Server config
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3456',
        changeOrigin: true,
      },
    },
    hmr: {
      overlay: true,
    },
  },
  
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
});
```

#### 3.2 Bundle Analysis
**Agregar:**
- `rollup-plugin-visualizer` para análisis de bundle

---

### 4. Mejoras de Performance en Código (Prioridad: Media)

#### 4.1 Uso de `shallowRef` para objetos grandes
**Identificar y actualizar:**
- Datos del grafo de conocimiento
- Listas grandes de documentos
- Datos de sesiones de chat

**Ejemplo:**
```typescript
// Para objetos que no necesitan deep reactivity
const graphData = shallowRef<GraphData>({ nodes: [], edges: [] });

// Solo el reemplazo completo es reactivo, no las mutaciones internas
graphData.value = newData; // ✅ Reactivo
graphData.value.nodes.push(node); // ❌ No reactivo (intencional)
```

#### 4.2 `v-memo` para listas estáticas
**Usar en:**
- Listas de sesiones que no cambian frecuentemente
- Menús de navegación
- Listas de documentos en vista de grid

---

### 5. Mejoras de Developer Experience (Prioridad: Baja)

#### 5.1 ESLint Config Modernization
**Revisar:**
- Agregar reglas de Vue 3.5+
- Actualizar parser options
- Considerar `eslint-plugin-vue` con recommended-vue3

#### 5.2 TypeScript Strictness
**Evaluar:**
- `exactOptionalPropertyTypes`
- `noUncheckedIndexedAccess`

---

## Cronograma

### Semana 1 (Mar 4-11)

| Día | Tarea | Responsable |
|-----|-------|-------------|
| 1 | Actualizar Vite 6, validar build | Dev |
| 2 | Migrar componentes a `defineProps` destructuring | Dev |
| 3 | Implementar `useTemplateRef` en views principales | Dev |
| 4 | Optimizar vite.config.ts | Dev |
| 5 | Implementar `shallowRef` optimizaciones | Dev |
| 6-7 | Testing, validación, documentación | Dev |

---

## Métricas de Éxito

### Técnicas
- [ ] Build time reducido o mantenido
- [ ] Bundle size no incrementa > 5%
- [ ] Zero errores de TypeScript
- [ ] Zero errores de lint
- [ ] Todos los tests pasan

### Developer Experience
- [ ] HMR funciona igual o mejor
- [ ] Autocompletado mejorado en VS Code
- [ ] Build de producción exitoso

---

## Riesgos y Mitigación

| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|-------------|---------|------------|
| Breaking changes Vite 6 | Media | Alto | Revisar changelog, test exhaustivo |
| Regresión en HMR | Baja | Medio | Validar en dev inmediatamente |
| Problemas con `defineProps` | Baja | Medio | Fallback a sintaxis anterior |
| Incompatibilidad PrimeVue | Baja | Alto | Testear componentes UI |

---

## Definición de "Done"

- [ ] Vite 6 actualizado y funcionando
- [ ] Componentes principales usando `defineProps` destructuring
- [ ] `useTemplateRef` implementado en views
- [ ] Configuración Vite optimizada
- [ ] Build de producción exitoso
- [ ] Todos los tests pasan
- [ ] Code review aprobado
- [ ] Documentación actualizada

---

## Notas

### Decisiones Pendientes

1. **¿Actualizar Pinia a 3.0?**
   - Revisar si hay breaking changes que afecten nuestros stores
   - Evaluar beneficio vs esfuerzo
   - **Decisión**: Evaluar durante el sprint

2. **¿Agregar bundle analyzer?**
   - Útil para monitorear tamaño
   - **Decisión**: Sí, agregar como devDependency

---

*Plan creado: 2026-03-04*  
*Sprint 12: Frontend Modernization*
