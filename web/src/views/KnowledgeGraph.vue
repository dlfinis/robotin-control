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
        <label>Show</label>
        <div class="toggle-filters">
          <ToggleButton 
            v-model="showDocuments"
            onLabel="Documents"
            offLabel="Documents"
            class="type-toggle type-document"
          />
          <ToggleButton 
            v-model="showTopics"
            onLabel="All Topics"
            offLabel="Main Topics"
            class="type-toggle type-topic"
            v-tooltip="showTopics ? 'Showing all topics' : 'Only topics in 2+ docs'"
          />
          <ToggleButton 
            v-model="showConnections"
            onLabel="Connections"
            offLabel="Connections"
            class="type-toggle type-connection"
          />
        </div>
      </div>
      
      <div class="filter-group search-group">
        <span class="p-input-icon-left">
          <i class="pi pi-search"></i>
          <InputText v-model="searchQuery" placeholder="Find document or topic..." />
        </span>
      </div>
    </div>
    
    <!-- Legend -->
    <div class="legend-bar">
      <div class="legend-item">
        <span class="legend-dot document"></span>
        <span class="legend-label">Document</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot topic"></span>
        <span class="legend-label">Topic</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot entity"></span>
        <span class="legend-label">Entity</span>
      </div>
      <div class="legend-divider"></div>
      <div class="legend-item">
        <span class="legend-line contains"></span>
        <span class="legend-label">Contains</span>
      </div>
      <div class="legend-item">
        <span class="legend-line related"></span>
        <span class="legend-label">Related</span>
      </div>
      <div class="legend-item">
        <span class="legend-line inferred"></span>
        <span class="legend-label">Inferred</span>
      </div>
    </div>
    
    <!-- Graph Container -->
    <div class="graph-container">
      <div ref="graphRef" class="cytoscape-graph"></div>
      
      <!-- Node Details Panel -->
      <div v-if="selectedNode" class="node-panel">
        <div class="panel-header">
          <h3>{{ selectedNode.data.type === 'document' ? '📄 Document' : '🏷️ Topic' }}</h3>
          <Button icon="pi pi-times" text rounded @click="selectedNode = null" />
        </div>
        
        <div class="node-info">
          <div class="info-row title-row">
            <span class="info-value title">{{ selectedNode.data.label }}</span>
          </div>
          
          <div v-if="selectedNode.data.type === 'document'" class="info-row">
            <span class="info-label">Topics ({{ selectedNode.data.allTopics?.length || 0 }})</span>
            <div class="topics-list">
              <Tag 
                v-for="topic in (selectedNode.data.allTopics || selectedNode.data.topTopics || [])" 
                :key="topic"
                :value="topic"
                :severity="topic === selectedNode.data.allTopics?.[0] ? 'success' : 'info'"
                class="topic-tag"
              />
            </div>
          </div>
          
          <div v-if="selectedNode.data.type === 'topic'" class="info-row">
            <span class="info-label">Appears in</span>
            <span class="info-value">{{ selectedNode.data.documentCount }} document(s)</span>
          </div>
          
          <div v-if="selectedNode.data.preview" class="info-row content-row">
            <span class="info-label">Content Preview</span>
            <div class="content-preview">
              <p>{{ selectedNode.data.preview }}</p>
              <div v-if="selectedNode.data.hasMoreContent" class="content-hint">
                <i class="pi pi-info-circle"></i>
                <span>Click "View Full Content" to see more</span>
              </div>
            </div>
          </div>
          
          <div v-if="selectedNode.data.chunkCount" class="info-row">
            <span class="info-label">Chunks</span>
            <span class="info-value">{{ selectedNode.data.chunkCount }} segments indexed</span>
          </div>
        </div>
        
        <div class="panel-actions">
          <Button 
            v-if="selectedNode.data.type === 'document' && selectedNode.data.documentId"
            label="View Full Content" 
            icon="pi pi-file"
            @click="openDocument(selectedNode.data.documentId)"
          />
          <Button 
            v-if="selectedNode.data.type === 'topic'"
            label="Find Related Docs" 
            icon="pi pi-search"
            text
            @click="highlightTopicDocs(selectedNode.id)"
          />
          <Button 
            label="Highlight Connections" 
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
        <span class="stat-value">{{ stats.documents }}</span>
        <span class="stat-label">Documents</span>
      </div>
      <div class="stat-item">
        <span class="stat-value">{{ stats.topics }}</span>
        <span class="stat-label">Topics</span>
      </div>
      <div class="stat-item">
        <span class="stat-value">{{ stats.entities }}</span>
        <span class="stat-label">Entities</span>
      </div>
      <div class="stat-item">
        <span class="stat-value">{{ stats.connections }}</span>
        <span class="stat-label">Connections</span>
      </div>
      <div class="stat-item">
        <span class="stat-value">{{ stats.chunks }}</span>
        <span class="stat-label">Chunks</span>
      </div>
    </div>
    
    <!-- Reasoning Paths Panel -->
    <div v-if="showReasoningPanel && reasoningPaths.length > 0" class="reasoning-panel">
      <div class="reasoning-header">
        <h3><i class="pi pi-sitemap"></i> Reasoning Paths</h3>
        <Button icon="pi pi-times" text rounded @click="showReasoningPanel = false" />
      </div>
      <ReasoningPaths
        :paths="reasoningPaths"
        :show-feedback-button="true"
        @feedback="onReasoningFeedback"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, nextTick, useTemplateRef } from 'vue';
import { useRouter } from 'vue-router';
import cytoscape from 'cytoscape';
import Button from 'primevue/button';
import ToggleButton from 'primevue/togglebutton';
import InputText from 'primevue/inputtext';
import Tag from 'primevue/tag';
import { useProjectStore } from '@/stores/projects';
import { projectApi, documentApi, knowledgeApi } from '@/services/direct-api';
import ReasoningPaths from '@/components/ReasoningPaths.vue';

const router = useRouter();
const projectStore = useProjectStore();

// Refs - Vue 3.5+ useTemplateRef for template refs
const graphRef = useTemplateRef<HTMLElement>('graphRef');
const cy = ref<cytoscape.Core | null>(null);
const isLoading = ref(false);
const selectedNode = ref<any>(null);
const searchQuery = ref('');

// Filters
const showDocuments = ref(true);
const showTopics = ref(true);
const showConnections = ref(true);

// Data
const projectDocuments = ref<any[]>([]);
const documentChunks = ref<Map<string, any[]>>(new Map());

// Stats
const stats = computed(() => {
  const docNodes = elements.value.nodes.filter(n => n.data.type === 'document');
  const topicNodes = elements.value.nodes.filter(n => n.data.type === 'topic');
  const entityNodes = elements.value.nodes.filter(n => n.data.type === 'entity');
  const totalChunks = Array.from(documentChunks.value.values()).reduce((sum, chunks) => sum + chunks.length, 0);
  
  return {
    documents: docNodes.length,
    topics: topicNodes.length,
    entities: entityNodes.length,
    connections: elements.value.edges.length,
    chunks: totalChunks,
  };
});

// Reasoning paths from knowledge system
const reasoningPaths = ref<any[]>([]);
const showReasoningPanel = ref(false);

// Load knowledge graph from backend
async function loadKnowledgeGraph() {
  if (!projectStore.currentProject) return;
  
  try {
    const graph = await knowledgeApi.getGraph(projectStore.currentProject.id);
    
    if (graph && graph.nodes && graph.nodes.length > 0) {
      // Convert backend graph format to Cytoscape format
      const nodes = graph.nodes.map((n: any) => ({
        data: {
          id: n.id,
          label: n.label || n.name || n.id,
          type: n.type || 'entity',
          ...n.metadata,
        },
      }));
      
      const edges = graph.edges.map((e: any) => ({
        data: {
          id: e.id || `${e.source}-${e.target}`,
          source: e.source,
          target: e.target,
          type: e.type || 'relates_to',
          label: e.label,
          ...e.metadata,
        },
      }));
      
      elements.value = { nodes, edges };
    }
  } catch (err) {
    console.log('No saved knowledge graph found, generating from documents...');
    // Fall back to generating from documents
    await generateGraphData();
  }
}

// Save knowledge graph to backend
async function saveKnowledgeGraph() {
  if (!projectStore.currentProject || elements.value.nodes.length === 0) return;
  
  try {
    const graph = {
      nodes: elements.value.nodes.map(n => ({
        id: n.data.id,
        label: n.data.label,
        type: n.data.type,
        metadata: {
          documentId: n.data.documentId,
          allTopics: n.data.allTopics,
          chunkCount: n.data.chunkCount,
        },
      })),
      edges: elements.value.edges.map(e => ({
        source: e.data.source,
        target: e.data.target,
        type: e.data.type,
        metadata: {
          sharedTopics: e.data.sharedTopics,
        },
      })),
      generatedAt: new Date().toISOString(),
    };
    
    await knowledgeApi.saveGraph(projectStore.currentProject.id, graph);
  } catch (err) {
    console.error('Failed to save knowledge graph:', err);
  }
}

// Query knowledge system for reasoning paths (available for future use)
// @ts-expect-error - Function available for future use
async function _queryKnowledgeSystem(query: string) {
  if (!projectStore.currentProject) return;
  
  isLoading.value = true;
  
  try {
    const result = await knowledgeApi.query({
      query,
      context: { projectId: projectStore.currentProject.id },
      options: { includePaths: true, maxDepth: 3 },
    });
    
    if (result.reasoningPaths) {
      reasoningPaths.value = result.reasoningPaths;
      showReasoningPanel.value = true;
    }
    
    return result;
  } catch (err) {
    console.error('Knowledge query failed:', err);
  } finally {
    isLoading.value = false;
  }
}

// Graph data
const elements = ref<{ nodes: any[]; edges: any[] }>({ nodes: [], edges: [] });

// Extract main topics from document content (limited to most important)
function extractMainTopics(content: string, maxTopics: number = 5): string[] {
  if (!content) return [];
  
  const stopWords = new Set([
    'este', 'esta', 'esto', 'para', 'porque', 'como', 'cuando', 'donde', 'sobre', 
    'entre', 'desde', 'hasta', 'segun', 'mediante', 'durante', 'contra', 'hacia', 
    'traves', 'tambien', 'entonces', 'porque', 'porqué', 'qué', 'cual', 'cuales',
    'this', 'that', 'with', 'from', 'they', 'have', 'been', 'were', 'said', 'each', 
    'which', 'their', 'time', 'will', 'about', 'than', 'them', 'than', 'only', 'other',
    'after', 'first', 'well', 'also', 'any', 'may', 'say', 'what', 'all', 'use',
    'make', 'when', 'can', 'like', 'time', 'just', 'him', 'know', 'take', 'people',
    'year', 'good', 'some', 'could', 'them', 'see', 'other', 'than', 'then', 'now',
    'look', 'only', 'come', 'its', 'over', 'think', 'also', 'back', 'after', 'use',
    'two', 'how', 'our', 'work', 'first', 'well', 'way', 'even', 'new', 'want',
    'because', 'any', 'these', 'give', 'day', 'most', 'us', 'is', 'are', 'was',
    'were', 'been', 'have', 'has', 'had', 'the', 'and', 'for', 'you', 'she',
    'but', 'not', 'his', 'her', 'had', 'did', 'get', 'got', 'one', 'two',
    'los', 'las', 'del', 'una', 'uno', 'que', 'con', 'por', 'los', 'las',
    'sus', 'mas', 'muy', 'pero', 'sino', 'asi', 'aun', 'sin', 'son', 'fue',
    'ser', 'hay', 'cada', 'mismo', 'misma', 'todos', 'todas', 'parte', 'gran',
    'puede', 'partir', 'debe', 'hace', 'hacer', 'parte', 'vez', 'veces',
    'donde', 'quien', 'cuyo', 'cuya', 'cuyos', 'cuyas'
  ]);
  
  // Clean and extract words
  const words = content
    .toLowerCase()
    .replace(/[^\wáéíóúñü\s]/g, ' ')
    .split(/\s+/)
    .filter((w: string) => 
      w.length > 5 && 
      !stopWords.has(w) && 
      !/^\d+$/.test(w)
    );
  
  // Count frequency
  const frequency = new Map<string, number>();
  for (const word of words) {
    frequency.set(word, (frequency.get(word) || 0) + 1);
  }
  
  // Return top topics
  return [...frequency.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxTopics)
    .map(([word]) => word.charAt(0).toUpperCase() + word.slice(1));
}

// Generate a clean preview of content
function generatePreview(content: string, maxLength: number = 200): { text: string; hasMore: boolean } {
  if (!content) return { text: '', hasMore: false };
  
  // Take first sentence or first N chars
  const firstSentence = content.split(/[.!?]/)[0].trim();
  const preview = firstSentence.length > maxLength 
    ? firstSentence.slice(0, maxLength) + '...'
    : firstSentence;
    
  return {
    text: preview,
    hasMore: content.length > preview.length
  };
}

// Generate graph data
async function generateGraphData() {
  if (!projectStore.currentProject) {
    elements.value = { nodes: [], edges: [] };
    return;
  }
  
  isLoading.value = true;
  
  try {
    const docs = await projectApi.getDocuments(projectStore.currentProject.id);
    projectDocuments.value = docs;
    
    const nodes: any[] = [];
    const edges: any[] = [];
    const topicMap = new Map<string, { id: string; docs: string[]; count: number }>();
    
    // Process each document
    for (const doc of docs) {
      // Fetch chunks
      let chunks: any[] = [];
      try {
        chunks = await documentApi.getChunks(doc.id);
        documentChunks.value.set(doc.id, chunks);
      } catch (err) {
        console.error(`Failed to fetch chunks for ${doc.id}:`, err);
      }
      
      // Combine all chunk content for topic extraction
      const fullContent = chunks.map(c => c.content).join(' ');
      const topics = extractMainTopics(fullContent, 5);
      const preview = generatePreview(fullContent, 250);
      
      // Add document node
      nodes.push({
        data: {
          id: doc.id,
          label: doc.name.replace(/\.[^/.]+$/, ''), // Remove extension
          type: 'document',
          documentId: doc.id,
          documentName: doc.name,
          allTopics: topics, // Store all topics for the panel
          topTopics: topics.slice(0, 3),
          preview: preview.text,
          hasMoreContent: preview.hasMore,
          chunkCount: chunks.length,
        },
      });
      
      // Collect topics across documents
      for (const topic of topics) {
        const topicKey = topic.toLowerCase();
        if (!topicMap.has(topicKey)) {
          topicMap.set(topicKey, {
            id: `topic-${topicKey}`,
            docs: [doc.id],
            count: 1,
          });
        } else {
          const existing = topicMap.get(topicKey)!;
          if (!existing.docs.includes(doc.id)) {
            existing.docs.push(doc.id);
            existing.count++;
          }
        }
      }
    }
    
    // Add topic nodes
    for (const [topicName, topicData] of topicMap) {
      // If showTopics is true, show ALL topics
      // If false, only show topics that appear in 2+ docs
      const shouldShow = showTopics.value || topicData.docs.length >= 2;
      
      if (shouldShow) {
        nodes.push({
          data: {
            id: topicData.id,
            label: topicName.charAt(0).toUpperCase() + topicName.slice(1),
            type: 'topic',
            documentCount: topicData.docs.length,
            isShared: topicData.docs.length >= 2,
          },
        });
        
        // Connect topic to documents
        for (const docId of topicData.docs) {
          edges.push({
            data: {
              id: `edge-${docId}-${topicData.id}`,
              source: docId,
              target: topicData.id,
              type: 'contains',
            },
          });
        }
      }
    }
    
    // Add relationships between documents that share topics
    const docNodes = nodes.filter(n => n.data.type === 'document');
    for (let i = 0; i < docNodes.length; i++) {
      for (let j = i + 1; j < docNodes.length; j++) {
        const docA = docNodes[i];
        const docB = docNodes[j];
        
        // Find shared topics
        const topicsA = new Set(docA.data.topTopics.map((t: string) => t.toLowerCase()));
        const sharedTopics = docB.data.topTopics.filter((t: string) => topicsA.has(t.toLowerCase()));
        
        if (sharedTopics.length >= 2) {
          edges.push({
            data: {
              id: `edge-related-${docA.data.id}-${docB.data.id}`,
              source: docA.data.id,
              target: docB.data.id,
              type: 'related',
              sharedTopics: sharedTopics.length,
            },
          });
        }
      }
    }
    
    elements.value = { nodes, edges };
  } catch (err) {
    console.error('Failed to generate graph:', err);
    elements.value = { nodes: [], edges: [] };
  } finally {
    isLoading.value = false;
  }
}

// Initialize Cytoscape
function initGraph() {
  if (!graphRef.value) return;
  
  cy.value = cytoscape({
    container: graphRef.value,
    elements: [],
    style: [
      {
        selector: 'node',
        style: {
          'background-color': '#3B82F6',
          'label': 'data(label)',
          'font-size': '13px',
          'font-weight': 600,
          'text-valign': 'center',
          'text-halign': 'center',
          'color': '#ffffff',
          'text-outline-color': '#1E40AF',
          'text-outline-width': 2,
          'text-wrap': 'wrap',
          'text-max-width': '140px',
          'transition-property': 'background-color, border-color, opacity',
          'transition-duration': 0.3 as any,
        },
      },
      {
        selector: 'node[type="document"]',
        style: {
          'background-color': '#3B82F6',
          'shape': 'roundrectangle',
          'width': 160 as any,
          'height': 60 as any,
          'border-width': 3,
          'border-color': '#1D4ED8',
          'font-size': '14px',
        },
      },
      {
        selector: 'node[type="topic"]',
        style: {
          'background-color': '#10B981',
          'shape': 'ellipse',
          'width': 100 as any,
          'height': 40 as any,
          'border-width': 2,
          'border-color': '#059669',
          'font-size': '11px',
          'text-outline-color': '#047857',
        },
      },
      {
        selector: 'node[type="entity"]',
        style: {
          'background-color': '#8B5CF6',
          'shape': 'hexagon',
          'width': 90 as any,
          'height': 90 as any,
          'border-width': 2,
          'border-color': '#7C3AED',
          'font-size': '11px',
          'text-outline-color': '#6D28D9',
        },
      },
      {
        selector: 'node:selected',
        style: {
          'border-color': '#EF4444',
          'border-width': 4,
        },
      },
      {
        selector: 'edge',
        style: {
          'width': 2,
          'line-color': '#9CA3AF',
          'target-arrow-color': '#9CA3AF',
          'target-arrow-shape': 'chevron',
          'arrow-scale': 1.2,
          'curve-style': 'bezier',
          'transition-property': 'line-color, width, opacity',
          'transition-duration': 0.3 as any,
        },
      },
      {
        selector: 'edge[type="contains"]',
        style: {
          'line-color': '#10B981',
          'target-arrow-color': '#10B981',
          'width': 2,
          'line-style': 'solid',
        },
      },
      {
        selector: 'edge[type="related"]',
        style: {
          'line-color': '#6B7280',
          'target-arrow-color': '#6B7280',
          'width': 1.5,
          'line-style': 'dashed',
          'opacity': 0.6,
        },
      },
      {
        selector: 'edge[type="inferred"]',
        style: {
          'line-color': '#8B5CF6',
          'target-arrow-color': '#8B5CF6',
          'width': 2,
          'line-style': 'dotted',
          'opacity': 0.7,
        },
      },
      {
        selector: '.highlighted',
        style: {
          'opacity': 1,
          'z-index': 999,
        },
      },
      {
        selector: '.dimmed',
        style: {
          'opacity': 0.15,
        },
      },
    ],
    layout: {
      name: 'cose',
      padding: 80,
      nodeRepulsion: 800000,
      edgeElasticity: 200,
      gravity: 100,
      numIter: 2000,
      initialTemp: 300,
      coolingFactor: 0.95,
      minTemp: 1,
      componentSpacing: 150,
      nodeOverlap: 20,
      idealEdgeLength: 120,
    } as any,
    wheelSensitivity: 0.3,
    minZoom: 0.3,
    maxZoom: 3,
  });
  
  // Event handlers
  cy.value.on('tap', 'node', (evt) => {
    selectedNode.value = {
      id: evt.target.id(),
      data: evt.target.data(),
    };
  });
  
  cy.value.on('tap', (evt) => {
    if (evt.target === cy.value) {
      selectedNode.value = null;
      cy.value?.elements().removeClass('dimmed highlighted');
    }
  });
  

}

// Filter elements based on user selection
const filteredElements = computed(() => {
  let nodes = elements.value.nodes.filter((node) => {
    // Only filter by document visibility - topics are filtered in generateGraphData
    if (node.data.type === 'document' && !showDocuments.value) return false;
    
    // Search filter
    if (searchQuery.value) {
      const query = searchQuery.value.toLowerCase();
      const labelMatch = node.data.label.toLowerCase().includes(query);
      const topicMatch = node.data.topTopics?.some((t: string) => t.toLowerCase().includes(query));
      return labelMatch || topicMatch;
    }
    
    return true;
  });
  
  // Get connected nodes
  const nodeIds = new Set(nodes.map(n => n.data.id));
  
  // If showing connections, include connected nodes
  if (showConnections.value) {
    const connectedIds = new Set(nodeIds);
    for (const edge of elements.value.edges) {
      if (nodeIds.has(edge.data.source) || nodeIds.has(edge.data.target)) {
        connectedIds.add(edge.data.source);
        connectedIds.add(edge.data.target);
      }
    }
    
    // Add missing nodes
    for (const node of elements.value.nodes) {
      if (connectedIds.has(node.data.id) && !nodeIds.has(node.data.id)) {
        // Only add if type is enabled
        if ((node.data.type === 'document' && showDocuments.value) ||
            (node.data.type === 'topic' && showTopics.value)) {
          nodes.push(node);
        }
      }
    }
  }
  
  // Filter edges
  const finalNodeIds = new Set(nodes.map(n => n.data.id));
  const edges = elements.value.edges.filter(
    e => finalNodeIds.has(e.data.source) && finalNodeIds.has(e.data.target)
  );
  
  return { nodes, edges };
});

// Update graph when data changes
watch(filteredElements, (newElements) => {
  if (!cy.value) return;
  
  cy.value.elements().remove();
  cy.value.add(newElements);
  
  // Apply layout with animation
  const layout = cy.value.layout({
    name: 'cose',
    padding: 80,
    nodeRepulsion: 800000,
    edgeElasticity: 200,
    gravity: 100,
    numIter: 500,
    animate: true,
    animationDuration: 600,
    animationEasing: 'ease-out',
  } as any);
  
  layout.run();
}, { deep: true });

// Watch for project changes
watch(() => projectStore.currentProjectId, async () => {
  await loadKnowledgeGraph();
}, { immediate: true });

// Watch for showTopics changes to regenerate graph
watch(showTopics, async () => {
  await generateGraphData();
});

// Actions
async function refreshGraph() {
  await generateGraphData();
  await saveKnowledgeGraph();
}

function exportGraph() {
  const data = {
    project: projectStore.currentProject?.name,
    exportedAt: new Date().toISOString(),
    nodes: elements.value.nodes.map(n => n.data),
    edges: elements.value.edges.map(e => e.data),
  };
  
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `knowledge-graph-${projectStore.currentProject?.name || 'export'}.json`;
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

function highlightTopicDocs(topicId: string) {
  if (!cy.value) return;
  
  const topic = cy.value.getElementById(topicId);
  const connectedDocs = topic.neighborhood('node[type="document"]');
  
  cy.value.elements().addClass('dimmed');
  topic.removeClass('dimmed').addClass('highlighted');
  connectedDocs.removeClass('dimmed').addClass('highlighted');
}

function openDocument(docId: string) {
  router.push(`/documents?highlight=${docId}`);
}

function onReasoningFeedback(feedback: { inferenceId: string; type: string }) {
  console.log('Reasoning feedback received:', feedback);
}

// Lifecycle
onMounted(() => {
  nextTick(() => initGraph());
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
  background-color: var(--surface-card);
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

.type-toggle.type-topic.p-highlight {
  background-color: #10B981 !important;
  border-color: #10B981 !important;
}

.type-toggle.type-connection.p-highlight {
  background-color: #6B7280 !important;
  border-color: #6B7280 !important;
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
  font-size: 0.875rem;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.legend-dot {
  width: 14px;
  height: 14px;
  border-radius: 50%;
}

.legend-dot.document {
  background-color: #3B82F6;
  border: 2px solid #1D4ED8;
}

.legend-dot.topic {
  background-color: #10B981;
  border: 2px solid #059669;
}

.legend-dot.entity {
  background-color: #8B5CF6;
  border: 2px solid #7C3AED;
}

.legend-divider {
  width: 1px;
  height: 20px;
  background-color: var(--surface-border);
  margin: 0 0.5rem;
}

.legend-line {
  width: 24px;
  height: 3px;
}

.legend-line.contains {
  background-color: #10B981;
}

.legend-line.related {
  background-color: #6B7280;
  background-image: repeating-linear-gradient(
    to right,
    #6B7280,
    #6B7280 5px,
    transparent 5px,
    transparent 10px
  );
}

.legend-line.inferred {
  background-color: #8B5CF6;
  background-image: repeating-linear-gradient(
    to right,
    #8B5CF6,
    #8B5CF6 3px,
    transparent 3px,
    transparent 6px
  );
}

.graph-container {
  flex: 1;
  position: relative;
  overflow: hidden;
  background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
}

.cytoscape-graph {
  width: 100%;
  height: 100%;
}

.node-panel {
  position: absolute;
  top: 1rem;
  right: 1rem;
  width: 360px;
  max-height: calc(100% - 2rem);
  background-color: var(--surface-card);
  border: 1px solid var(--surface-border);
  border-radius: 0.75rem;
  box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05);
  overflow-y: auto;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  border-bottom: 1px solid var(--surface-border);
  background-color: var(--surface-ground);
  border-radius: 0.75rem 0.75rem 0 0;
}

.panel-header h3 {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}

.node-info {
  padding: 1.25rem;
}

.info-row {
  margin-bottom: 1.25rem;
}

.info-row:last-child {
  margin-bottom: 0;
}

.info-label {
  display: block;
  font-size: 0.75rem;
  color: var(--text-color-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin-bottom: 0.5rem;
}

.info-value {
  font-weight: 500;
  color: var(--text-color);
}

.info-value.title {
  font-size: 1.25rem;
  font-weight: 600;
  line-height: 1.4;
}

.title-row {
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--surface-border);
  margin-bottom: 1rem;
}

.topics-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.topic-tag {
  font-size: 0.75rem;
}

.content-preview {
  background-color: var(--surface-ground);
  padding: 1rem;
  border-radius: 0.5rem;
  border: 1px solid var(--surface-border);
}

.content-preview p {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.6;
  color: var(--text-color);
}

.content-hint {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px dashed var(--surface-border);
  font-size: 0.75rem;
  color: var(--text-color-secondary);
}

.content-hint i {
  color: var(--primary-color);
}

.panel-actions {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 1rem;
  border-top: 1px solid var(--surface-border);
  background-color: var(--surface-ground);
  border-radius: 0 0 0.75rem 0.75rem;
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
  color: var(--primary-color);
}

.stat-label {
  font-size: 0.75rem;
  color: var(--text-color-secondary);
}

.reasoning-panel {
  position: absolute;
  bottom: 80px;
  right: 1rem;
  width: 420px;
  max-height: 500px;
  background-color: var(--surface-card);
  border: 1px solid var(--surface-border);
  border-radius: 0.75rem;
  box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1);
  overflow: hidden;
  z-index: 100;
}

.reasoning-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  background-color: var(--surface-ground);
  border-bottom: 1px solid var(--surface-border);
}

.reasoning-header h3 {
  margin: 0;
  font-size: 1rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.reasoning-header h3 i {
  color: var(--primary-color);
}
</style>
