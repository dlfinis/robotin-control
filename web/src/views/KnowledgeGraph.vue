<template>
  <div class="graph-page">
    <div class="page-header">
      <div class="header-title">
        <h1 class="page-title">Knowledge Graph</h1>
        <p v-if="projectStore.currentProject" class="page-subtitle">
          {{ projectStore.currentProject.name }}
        </p>
        <p v-else class="page-subtitle">No project selected</p>
      </div>
      <div class="header-actions">
        <Button 
          icon="pi pi-refresh" 
          text 
          @click="refreshGraph"
          :loading="isLoading"
          v-tooltip="'Refresh graph'"
        />
        <Button 
          icon="pi pi-download" 
          text 
          @click="exportGraph"
          v-tooltip="'Export JSON'"
        />
      </div>
    </div>
    
    <!-- Filters -->
    <div class="filters-bar">
      <div class="filter-group">
        <label>Node Types</label>
        <div class="toggle-filters">
          <ToggleButton 
            v-for="type in nodeTypes" 
            :key="type.value"
            v-model="activeNodeTypes[type.value]"
            :onLabel="type.label"
            :offLabel="type.label"
            class="type-toggle"
            :class="`type-${type.value}`"
          />
        </div>
      </div>
      
      <div class="filter-group search-group">
        <span class="p-input-icon-left">
          <i class="pi pi-search"></i>
          <InputText v-model="searchQuery" placeholder="Find node..." />
        </span>
      </div>
    </div>
    
    <!-- Legend -->
    <div class="legend-bar">
      <div v-for="type in nodeTypes" :key="type.value" class="legend-item">
        <span class="legend-dot" :style="{ backgroundColor: type.color }"></span>
        <span class="legend-label">{{ type.label }}</span>
      </div>
      <div class="legend-divider"></div>
      <div class="legend-item">
        <span class="legend-line solid"></span>
        <span class="legend-label">Contains</span>
      </div>
      <div class="legend-item">
        <span class="legend-line dashed"></span>
        <span class="legend-label">Related</span>
      </div>
    </div>
    
    <!-- Graph Container -->
    <div class="graph-container">
      <div ref="graphRef" class="cytoscape-graph"></div>
      
      <!-- Node Details Panel -->
      <div v-if="selectedNode" class="node-panel">
        <div class="panel-header">
          <h3>Node Details</h3>
          <Button icon="pi pi-times" text rounded @click="selectedNode = null" />
        </div>
        
        <div class="node-info">
          <div class="info-row">
            <span class="info-label">Type</span>
            <Tag :value="selectedNode.data.type" :severity="getNodeSeverity(selectedNode.data.type)" />
          </div>
          <div class="info-row">
            <span class="info-label">Label</span>
            <span class="info-value">{{ selectedNode.data.label }}</span>
          </div>
          <div v-if="selectedNode.data.documentName" class="info-row">
            <span class="info-label">Document</span>
            <span class="info-value">{{ selectedNode.data.documentName }}</span>
          </div>
          <div v-if="selectedNode.data.content" class="info-row content-row">
            <span class="info-label">Content Preview</span>
            <p class="node-content">{{ selectedNode.data.content }}</p>
          </div>
        </div>
        
        <div class="panel-actions">
          <Button 
            v-if="selectedNode.data.documentId"
            label="View Document" 
            icon="pi pi-file"
            text
            @click="openDocument(selectedNode.data.documentId)"
          />
          <Button 
            label="Highlight Neighbors" 
            icon="pi pi-sitemap"
            text
            @click="highlightNeighbors(selectedNode.id)"
          />
        </div>
      </div>
      
      <!-- Empty State -->
      <div v-if="!isLoading && elements.nodes.length === 0" class="graph-empty">
        <i class="pi pi-share-alt empty-icon"></i>
        <h3>No graph data</h3>
        <p v-if="!projectStore.currentProject">Select a project to view its knowledge graph</p>
        <p v-else>Upload documents to build the knowledge graph</p>
        <Button 
          v-if="!projectStore.currentProject"
          label="Go to Projects"
          icon="pi pi-arrow-right"
          @click="$router.push('/projects')"
          class="mt-3"
        />
      </div>
    </div>
    
    <!-- Graph Stats -->
    <div class="graph-stats">
      <div class="stat-item">
        <span class="stat-value">{{ filteredElements.nodes.length }}</span>
        <span class="stat-label">Nodes</span>
      </div>
      <div class="stat-item">
        <span class="stat-value">{{ filteredElements.edges.length }}</span>
        <span class="stat-label">Edges</span>
      </div>
      <div class="stat-item">
        <span class="stat-value">{{ projectDocuments.length }}</span>
        <span class="stat-label">Documents</span>
      </div>
      <div class="stat-item">
        <span class="stat-value">{{ totalChunks }}</span>
        <span class="stat-label">Chunks</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue';
import { useRouter } from 'vue-router';
import cytoscape from 'cytoscape';
import Button from 'primevue/button';
import ToggleButton from 'primevue/togglebutton';
import InputText from 'primevue/inputtext';
import Tag from 'primevue/tag';
import { useProjectStore } from '@/stores/projects';
import { projectApi, documentApi } from '@/services/direct-api';

const router = useRouter();
const projectStore = useProjectStore();

// Refs
const graphRef = ref<HTMLElement>();
const cy = ref<cytoscape.Core | null>(null);
const isLoading = ref(false);
const selectedNode = ref<any>(null);
const searchQuery = ref('');

// Real data from project
const projectDocuments = ref<any[]>([]);
const documentChunks = ref<Map<string, any[]>>(new Map());
const totalChunks = computed(() => 
  Array.from(documentChunks.value.values()).reduce((sum, chunks) => sum + chunks.length, 0)
);

// Node type filters
const nodeTypes = [
  { value: 'document', label: 'Documents', color: '#3B82F6' },
  { value: 'chunk', label: 'Chunks', color: '#10B981' },
];

const activeNodeTypes = ref<Record<string, boolean>>({
  document: true,
  chunk: true,
});

// Graph data
const elements = ref<{ nodes: any[]; edges: any[] }>({ nodes: [], edges: [] });

// Generate graph data from real project documents
async function generateGraphData() {
  if (!projectStore.currentProject) {
    elements.value = { nodes: [], edges: [] };
    return;
  }
  
  isLoading.value = true;
  
  try {
    // Fetch documents for current project
    const docs = await projectApi.getDocuments(projectStore.currentProject.id);
    projectDocuments.value = docs;
    
    const nodes: any[] = [];
    const edges: any[] = [];
    
    // Add document nodes
    for (const doc of docs) {
      nodes.push({
        data: {
          id: doc.id,
          label: doc.name,
          type: 'document',
          documentName: doc.name,
          documentId: doc.id,
          content: doc.contentPreview,
        },
      });
      
      // Fetch chunks for this document
      try {
        const chunks = await documentApi.getChunks(doc.id);
        documentChunks.value.set(doc.id, chunks);
        
        // Add chunk nodes and edges
        for (let i = 0; i < chunks.length; i++) {
          const chunk = chunks[i];
          const chunkId = chunk.id;
          
          nodes.push({
            data: {
              id: chunkId,
              label: `Chunk ${i + 1}`,
              type: 'chunk',
              documentId: doc.id,
              documentName: doc.name,
              content: chunk.content,
            },
          });
          
          edges.push({
            data: {
              id: `edge-${doc.id}-${chunkId}`,
              source: doc.id,
              target: chunkId,
              type: 'contains',
            },
          });
        }
      } catch (err) {
        console.error(`Failed to fetch chunks for document ${doc.id}:`, err);
      }
    }
    
    // Add semantic relationships between chunks based on shared keywords
    const chunkNodes = nodes.filter(n => n.data.type === 'chunk');
    const relationships = findSemanticRelationships(chunkNodes);
    
    for (const rel of relationships) {
      edges.push({
        data: {
          id: `edge-related-${rel.source}-${rel.target}`,
          source: rel.source,
          target: rel.target,
          type: 'related',
          strength: rel.strength,
        },
      });
    }
    
    elements.value = { nodes, edges };
  } catch (err) {
    console.error('Failed to fetch project documents:', err);
    elements.value = { nodes: [], edges: [] };
  } finally {
    isLoading.value = false;
  }
}

// Find semantic relationships between chunks based on shared keywords
function findSemanticRelationships(chunks: any[]): Array<{source: string, target: string, strength: number}> {
  const relationships: Array<{source: string, target: string, strength: number}> = [];
  const MIN_SHARED_WORDS = 3;
  const MAX_RELATIONSHIPS_PER_CHUNK = 3;
  
  // Extract keywords from each chunk (simple approach: significant words)
  const chunkKeywords = chunks.map(chunk => {
    const content = chunk.data.content?.toLowerCase() || '';
    // Extract words longer than 4 chars, filter common stop words
    const stopWords = new Set(['este', 'esta', 'esto', 'para', 'porque', 'como', 'cuando', 'donde', 'sobre', 'entre', 'desde', 'hasta', 'segun', 'mediante', 'durante', 'contra', 'hacia', 'traves', 'tambien', 'entonces', 'porque', 'porqué', 'qué', 'cual', 'cuales', 'donde', 'cuando', 'this', 'that', 'with', 'from', 'they', 'have', 'been', 'were', 'said', 'each', 'which', 'their', 'time', 'will', 'about', 'if', 'can', 'than', 'them']);
    const words = content
      .replace(/[^\wáéíóúñü]/g, ' ')
      .split(/\s+/)
      .filter((w: string) => w.length > 4 && !stopWords.has(w) && !/^\d+$/.test(w));
    return {
      id: chunk.data.id,
      words: new Set(words),
      docId: chunk.data.documentId,
    };
  });
  
  // Find relationships
  for (let i = 0; i < chunkKeywords.length; i++) {
    const chunkA = chunkKeywords[i];
    const related: Array<{target: string, strength: number}> = [];
    
    for (let j = i + 1; j < chunkKeywords.length; j++) {
      const chunkB = chunkKeywords[j];
      
      // Skip if same document (already connected via 'contains')
      if (chunkA.docId === chunkB.docId) continue;
      
      // Find shared words
      const sharedWords = [...chunkA.words].filter(w => chunkB.words.has(w));
      
      if (sharedWords.length >= MIN_SHARED_WORDS) {
        const strength = Math.min(sharedWords.length / 10, 1); // Normalize to 0-1
        related.push({ target: chunkB.id, strength });
      }
    }
    
    // Keep only top relationships for this chunk
    related
      .sort((a, b) => b.strength - a.strength)
      .slice(0, MAX_RELATIONSHIPS_PER_CHUNK)
      .forEach(rel => {
        relationships.push({
          source: chunkA.id,
          target: rel.target,
          strength: rel.strength,
        });
      });
  }
  
  return relationships;
}

// Initialize Cytoscape
function initGraph() {
  if (!graphRef.value) return;
  
  cy.value = cytoscape({
    container: graphRef.value,
    elements: elements.value,
    style: [
      {
        selector: 'node',
        style: {
          'background-color': '#3B82F6',
          'label': 'data(label)',
          'width': 40 as any,
          'height': 40 as any,
          'font-size': '12px',
          'text-valign': 'bottom',
          'text-halign': 'center',
          'text-margin-y': 8,
          'color': '#374151',
          'text-background-color': '#ffffff',
          'text-background-opacity': 0.8,
          'text-background-padding': 3 as any,
          'text-background-shape': 'roundrectangle',
        },
      },
      {
        selector: 'node[type="document"]',
        style: {
          'background-color': '#3B82F6',
          'shape': 'roundrectangle',
          'width': 80 as any,
          'height': 50 as any,
        },
      },
      {
        selector: 'node[type="chunk"]',
        style: {
          'background-color': '#10B981',
          'shape': 'ellipse',
          'width': 25 as any,
          'height': 25 as any,
        },
      },
      {
        selector: 'node:selected',
        style: {
          'border-width': 3,
          'border-color': '#EF4444',
        },
      },
      {
        selector: 'edge',
        style: {
          'width': 2,
          'line-color': '#9CA3AF',
          'target-arrow-color': '#9CA3AF',
          'target-arrow-shape': 'triangle',
          'curve-style': 'bezier',
          'label': 'data(type)',
          'font-size': '10px',
          'color': '#6B7280',
          'text-background-color': '#ffffff',
          'text-background-opacity': 0.8,
          'text-background-padding': 2 as any,
        },
      },
      {
        selector: 'edge[type="contains"]',
        style: {
          'line-style': 'solid',
          'line-color': '#3B82F6',
          'target-arrow-color': '#3B82F6',
        },
      },
      {
        selector: 'edge[type="related"]',
        style: {
          'line-style': 'dashed',
          'line-color': '#10B981',
          'target-arrow-color': '#10B981',
          'width': 1,
        },
      },
      {
        selector: '.highlighted',
        style: {
          'background-color': '#EF4444',
          'line-color': '#EF4444',
          'target-arrow-color': '#EF4444',
          'transition-property': 'background-color, line-color, target-arrow-color',
          'transition-duration': 0.3 as any,
        },
      },
      {
        selector: '.dimmed',
        style: {
          'opacity': 0.2,
        },
      },
    ],
    layout: {
      name: 'cose',
      padding: 50,
      nodeRepulsion: 400000,
      edgeElasticity: 100,
      gravity: 80,
      numIter: 1000,
      initialTemp: 200,
      coolingFactor: 0.95,
      minTemp: 1.0,
    } as any,
  });
  
  // Event handlers
  cy.value.on('tap', 'node', (evt) => {
    selectedNode.value = evt.target.data();
    selectedNode.value.id = evt.target.id();
  });
  
  cy.value.on('tap', (evt) => {
    if (evt.target === cy.value) {
      selectedNode.value = null;
      cy.value?.elements().removeClass('dimmed highlighted');
    }
  });
}

// Filter nodes based on active types and search
const filteredElements = computed(() => {
  const activeTypes = Object.entries(activeNodeTypes.value)
    .filter(([, active]) => active)
    .map(([type]) => type);
  
  const filteredNodes = elements.value.nodes.filter((node) => {
    const typeMatch = activeTypes.includes(node.data.type);
    const searchMatch = !searchQuery.value || 
      node.data.label.toLowerCase().includes(searchQuery.value.toLowerCase()) ||
      (node.data.content && node.data.content.toLowerCase().includes(searchQuery.value.toLowerCase()));
    return typeMatch && searchMatch;
  });
  
  const nodeIds = new Set(filteredNodes.map((n) => n.data.id));
  const filteredEdges = elements.value.edges.filter(
    (e) => nodeIds.has(e.data.source) && nodeIds.has(e.data.target)
  );
  
  return { nodes: filteredNodes, edges: filteredEdges };
});

// Update graph when filters change
watch(filteredElements, (newElements) => {
  if (!cy.value) return;
  
  cy.value.elements().remove();
  cy.value.add(newElements);
  
  const layout = cy.value.layout({
    name: 'cose',
    padding: 50,
    nodeRepulsion: 400000,
    edgeElasticity: 100,
    gravity: 80,
    numIter: 100,
    animate: true,
    animationDuration: 500,
  } as any);
  
  layout.run();
});

// Watch for project changes
watch(() => projectStore.currentProjectId, async () => {
  await generateGraphData();
  if (cy.value) {
    cy.value.elements().remove();
    cy.value.add(filteredElements.value);
    const layout = cy.value.layout({ name: 'cose', padding: 50 } as any);
    layout.run();
  }
}, { immediate: true });

// Actions
async function refreshGraph() {
  await generateGraphData();
  nextTick(() => {
    if (cy.value) {
      cy.value.elements().remove();
      cy.value.add(filteredElements.value);
      const layout = cy.value.layout({ name: 'cose', padding: 50 } as any);
      layout.run();
    }
  });
}

function exportGraph() {
  const data = {
    project: projectStore.currentProject?.name,
    nodes: elements.value.nodes.map((n) => n.data),
    edges: elements.value.edges.map((e) => e.data),
    exportedAt: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `knowledge-graph-${projectStore.currentProject?.name || 'export'}-${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function highlightNeighbors(nodeId: string) {
  if (!cy.value) return;
  
  const node = cy.value.getElementById(nodeId);
  const neighborhood = node.neighborhood().add(node);
  
  cy.value.elements().addClass('dimmed');
  neighborhood.removeClass('dimmed').addClass('highlighted');
}

function openDocument(_docId: string) {
  router.push(`/projects/${projectStore.currentProjectId}/documents`);
}

function getNodeSeverity(type: string): string {
  const map: Record<string, string> = {
    document: 'info',
    chunk: 'success',
  };
  return map[type] || 'secondary';
}

// Lifecycle
onMounted(() => {
  nextTick(() => {
    initGraph();
  });
});

onUnmounted(() => {
  cy.value?.destroy();
});
</script>

<style scoped>
.graph-page {
  display: flex;
  flex-direction: column;
  height: calc(100vh - 60px);
  overflow: hidden;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  border-bottom: 1px solid var(--surface-border);
}

.header-title {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.page-title {
  font-size: 1.5rem;
  font-weight: 600;
  margin: 0;
}

.page-subtitle {
  margin: 0;
  color: var(--text-color-secondary);
  font-size: 0.875rem;
}

.header-actions {
  display: flex;
  gap: 0.5rem;
}

.filters-bar {
  display: flex;
  align-items: center;
  gap: 2rem;
  padding: 0.75rem 1.5rem;
  background-color: var(--surface-ground);
  border-bottom: 1px solid var(--surface-border);
  flex-wrap: wrap;
}

.filter-group {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.filter-group label {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-color-secondary);
}

.toggle-filters {
  display: flex;
  gap: 0.5rem;
}

.type-toggle {
  font-size: 0.75rem;
}

.type-toggle.type-document.p-highlight {
  background-color: #3B82F6 !important;
  border-color: #3B82F6 !important;
}

.type-toggle.type-chunk.p-highlight {
  background-color: #10B981 !important;
  border-color: #10B981 !important;
}

.search-group {
  margin-left: auto;
}

.legend-bar {
  display: flex;
  gap: 1.5rem;
  padding: 0.5rem 1.5rem;
  background-color: var(--surface-ground);
  border-bottom: 1px solid var(--surface-border);
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
}

.legend-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
}

.legend-divider {
  width: 1px;
  height: 20px;
  background-color: var(--surface-border);
  margin: 0 0.5rem;
}

.legend-line {
  width: 20px;
  height: 2px;
  background-color: var(--text-color-secondary);
}

.legend-line.solid {
  background-color: #3B82F6;
}

.legend-line.dashed {
  background-color: #10B981;
  background-image: linear-gradient(to right, #10B981 50%, transparent 50%);
  background-size: 8px 2px;
}

.graph-container {
  flex: 1;
  position: relative;
  overflow: hidden;
}

.cytoscape-graph {
  width: 100%;
  height: 100%;
}

.node-panel {
  position: absolute;
  top: 1rem;
  right: 1rem;
  width: 320px;
  background-color: var(--surface-card);
  border: 1px solid var(--surface-border);
  border-radius: 0.5rem;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
  max-height: calc(100% - 2rem);
  overflow-y: auto;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  border-bottom: 1px solid var(--surface-border);
}

.panel-header h3 {
  margin: 0;
  font-size: 1rem;
}

.node-info {
  padding: 1rem;
}

.info-row {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-bottom: 1rem;
}

.info-row:last-child {
  margin-bottom: 0;
}

.info-label {
  font-size: 0.75rem;
  color: var(--text-color-secondary);
  text-transform: uppercase;
}

.info-value {
  font-weight: 500;
}

.content-row {
  margin-top: 0.5rem;
}

.node-content {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.5;
  color: var(--text-color-secondary);
}

.panel-actions {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 1rem;
  border-top: 1px solid var(--surface-border);
}

.graph-empty {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  text-align: center;
  color: var(--text-color-secondary);
  padding: 2rem;
}

.empty-icon {
  font-size: 4rem;
  margin-bottom: 1rem;
  opacity: 0.5;
}

.mt-3 {
  margin-top: 1rem;
}

.graph-stats {
  display: flex;
  gap: 2rem;
  padding: 0.75rem 1.5rem;
  background-color: var(--surface-ground);
  border-top: 1px solid var(--surface-border);
}

.stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.stat-value {
  font-size: 1.25rem;
  font-weight: 600;
}

.stat-label {
  font-size: 0.75rem;
  color: var(--text-color-secondary);
}
</style>
