# Alfrederix Phase 2: Enhanced Chunking & Retrieval

## Overview

Phase 2 introduces hierarchical parent-child chunking and hybrid retrieval (BM25 + Vector) to significantly improve retrieval quality and context preservation.

## Architecture Components

### 1. Parent-Child Chunking Service

```
┌─────────────────────────────────────────────────────────────┐
│                    Document Structure                        │
├─────────────────────────────────────────────────────────────┤
│  H1: Introduction                                           │
│    ├── H2: Background                                       │
│    │     └── Child chunks: [C1, C2, C3]                    │
│    ├── H2: Problem Statement                                │
│    │     └── Child chunks: [C4, C5]                        │
│    └── H2: Solution                                         │
│          └── H3: Implementation                             │
│                └── Child chunks: [C6, C7, C8]              │
└─────────────────────────────────────────────────────────────┘
```

**Key Features:**
- Parse headers (H1, H2, H3) to create hierarchy
- Parent chunks: Full section content for context
- Child chunks: 200-400 tokens for precise retrieval
- Bidirectional parent-child references

**Data Model:**
```typescript
interface HierarchicalChunk {
  id: string;
  content: string;
  level: 1 | 2 | 3;  // H1, H2, H3
  parentId?: string;
  childIds: string[];
  header: string;
  headerPath: string; // "Parent > Child > Grandchild"
  position: number;
}
```

### 2. Hybrid Retrieval (BM25 + Vector)

**Algorithm: Reciprocal Rank Fusion (RRF)**
```
RRF_score(d) = Σ 1/(k + rank_i(d))

Where:
- k = 60 (constant, prevents dominance of top ranks)
- rank_i(d) = rank of document d in method i
```

**Flow:**
```
Query → [Embedding + Tokenization]
         ↓
    ┌────┴────┐
    ↓         ↓
Vector      BM25
Search      Index
    ↓         ↓
Results    Results
    └────┬────┘
         ↓
    RRF Fusion
         ↓
    Re-ranked
    Results
```

### 3. BM25 Implementation

**Index Structure:**
```typescript
interface BM25Index {
  // Term frequency per document
  termFrequency: Map<string, Map<string, number>>;
  
  // Document frequency per term
  documentFrequency: Map<string, number>;
  
  // Document lengths
  docLengths: Map<string, number>;
  avgDocLength: number;
  
  // BM25 parameters
  k1: number;  // Term saturation (default: 1.5)
  b: number;   // Length normalization (default: 0.75)
}
```

**Formula:**
```
BM25(q, d) = Σ IDF(q_i) * [f(q_i,d) * (k1 + 1)] / [f(q_i,d) + k1 * (1 - b + b * |d|/avgdl)]

IDF(q_i) = log((N - n(q_i) + 0.5) / (n(q_i) + 0.5))
```

### 4. Cohere Re-ranking

**API Integration:**
- Endpoint: `https://api.cohere.com/v1/rerank`
- Model: `rerank-english-v2.0` or `rerank-multilingual-v2.0`
- Top-n re-ranking of fused results

**Flow:**
```
Fused Results → Cohere Rerank → Final Ranking
     (50)           (top 10)        (10)
```

## Implementation Plan

### Phase 2.1: Parent-Child Chunking
1. Create `ParentChildChunkingService`
2. Implement header parsing
3. Create hierarchical chunk structure
4. Update embedding storage with parent refs

### Phase 2.2: BM25 Index
1. Create `BM25Index` class
2. Implement tokenization and indexing
3. Add persistence (SQLite)
4. Build search functionality

### Phase 2.3: Hybrid Retrieval Service
1. Create `HybridRetrievalService`
2. Implement RRF fusion
3. Integrate BM25 + Vector
4. Add retrieval options

### Phase 2.4: Cohere Re-ranking
1. Create `CohereReranker` client
2. Integrate with hybrid retrieval
3. Add configuration options

### Phase 2.5: API Integration
1. Update `/api/query` with hybrid mode
2. Add `/api/retrieve/hybrid` endpoint
3. Update retrieval options

## Benefits

| Metric | Before | After | Improvement |
|--------|--------|-------|-------------|
| Context Preservation | Low | High | Parent chunks provide context |
| Keyword Matching | None | BM25 | Exact match capabilities |
| Semantic Search | Vector only | + BM25 | Handles exact terms better |
| Result Quality | Good | Excellent | RRF + Re-ranking |
| Multi-hop Queries | Limited | Improved | Hierarchical structure |

## Configuration

```typescript
interface HybridRetrievalConfig {
  // Chunking
  parentChunkSize: number;      // 800 tokens
  childChunkSize: number;       // 200 tokens
  preserveHierarchy: boolean;   // true
  
  // BM25
  bm25K1: number;              // 1.5
  bm25B: number;               // 0.75
  
  // Fusion
  rrfK: number;                // 60
  vectorWeight: number;        // 1.0
  bm25Weight: number;          // 1.0
  
  // Re-ranking
  useCohereRerank: boolean;    // true
  cohereTopN: number;          // 10
}
```

## Files to Create

```
src/core/chunking/
├── parent-child-chunker.ts      # Hierarchical chunking service
└── header-parser.ts              # Header extraction utility

src/core/retrieval/
├── bm25-index.ts                 # BM25 implementation
├── hybrid-retrieval.service.ts   # Hybrid retrieval service
└── reciprocal-rank-fusion.ts     # RRF algorithm

src/core/reranking/
└── cohere-reranker.ts            # Cohere re-ranking client

src/api/routes/
└── retrieval.ts                  # New retrieval endpoints
```

## Testing Strategy

1. **Unit Tests**: Each component in isolation
2. **Integration Tests**: Full hybrid retrieval flow
3. **Quality Tests**: Compare retrieval quality vs baseline
4. **Performance Tests**: Measure latency impact
