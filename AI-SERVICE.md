# AI Service Documentation

Complete documentation for the AI Service layer in Alfrederix (RAG 2.0).

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [AI Service](#ai-service)
- [Unified AI Client](#unified-ai-client)
- [Model Registry](#model-registry)
- [Streaming](#streaming)
- [Agent Mode](#agent-mode)
- [Multi-modal Processing](#multi-modal-processing)
- [Feedback System](#feedback-system)
- [Configuration](#configuration)

## Overview

The AI Service provides a unified interface for interacting with multiple AI providers (DeepSeek, Kimi, Mistral, OpenAI, Groq, Anthropic). It supports:

- **Multi-provider fallback**: Automatic failover between providers
- **Intelligent model selection**: Select best model based on task and cost
- **Streaming responses**: Real-time SSE streaming for chat
- **Agent mode**: Autonomous document analysis with tool use
- **Vision capabilities**: Multi-modal PDF processing with image analysis

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         AI Service Layer                         │
├─────────────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌──────────────┐  ┌─────────────────────────┐ │
│  │  AIService  │  │ModelRegistry │  │  UnifiedAIClient        │ │
│  │  (Main)     │──│  (17 models) │──│  (OpenAI-compatible)    │ │
│  └─────────────┘  └──────────────┘  └─────────────────────────┘ │
├─────────────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌──────────────┐  ┌─────────────────────────┐ │
│  │AgentMode    │  │ Streaming    │  │  VisionService          │ │
│  │(Tools)      │  │ Handler      │  │  (Image Analysis)       │ │
│  └─────────────┘  └──────────────┘  └─────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                              │
        ┌─────────────────────┼─────────────────────┐
        ▼                     ▼                     ▼
   ┌─────────┐          ┌─────────┐          ┌─────────┐
   │DeepSeek │          │  Kimi   │          │ OpenAI  │
   └─────────┘          └─────────┘          └─────────┘
   ┌─────────┐          ┌─────────┐          ┌─────────┐
   │ Mistral │          │  Groq   │          │Anthropic│
   └─────────┘          └─────────┘          └─────────┘
```

## AI Service

The `AIService` is the main entry point for AI interactions.

### Usage

```typescript
import { getAIService } from "@/core/ai";

const aiService = getAIService();
await aiService.initialize();

// Simple chat
const response = await aiService.chat([
  { role: "user", content: "Hello!" }
]);

// With options
const response = await aiService.chat(messages, {
  provider: "openai",
  model: "gpt-4o",
  temperature: 0.7,
  maxTokens: 2000
});

// Streaming
const stream = await aiService.chat(messages, { stream: true });
for await (const chunk of stream) {
  process.stdout.write(chunk.content);
}
```

### Configuration

Providers are loaded from environment variables:

```bash
# New unified format (recommended)
AI_PROVIDER_1_NAME=deepseek
AI_PROVIDER_1_KEY=sk-...
AI_PROVIDER_1_MODEL=deepseek-chat
AI_PROVIDER_1_URL=https://api.deepseek.com/v1

# Legacy format (still supported)
DEEPSEEK_API_KEY=sk-...
```

## Unified AI Client

The `UnifiedAIClient` provides a generic OpenAI-compatible HTTP client that works with any provider.

### Supported Providers

| Provider | API URL | Auth Header |
|----------|---------|-------------|
| DeepSeek | `https://api.deepseek.com/v1` | `Authorization: Bearer` |
| Kimi | `https://api.moonshot.cn/v1` | `Authorization: Bearer` |
| Mistral | `https://api.mistral.ai/v1` | `Authorization: Bearer` |
| OpenAI | `https://api.openai.com/v1` | `Authorization: Bearer` |
| Groq | `https://api.groq.com/openai/v1` | `Authorization: Bearer` |
| Anthropic | `https://api.anthropic.com/v1` | `x-api-key` |

### Features

- **Automatic retries**: 3 retries with exponential backoff
- **Timeout handling**: Configurable request timeout
- **Provider-specific formats**: Handles different API shapes

## Model Registry

The `ModelRegistry` contains 17 pre-configured models with capabilities and pricing.

### Available Models

| Model | Provider | Capabilities | Input $/1M | Output $/1M |
|-------|----------|--------------|------------|-------------|
| deepseek-chat | DeepSeek | chat, fast | 0.27 | 1.10 |
| deepseek-reasoner | DeepSeek | chat, reasoning | 0.55 | 2.19 |
| kimi-k2.5 | Kimi | chat, reasoning, vision | 0.50 | 2.00 |
| gpt-4o | OpenAI | chat, vision, function-calling | 2.50 | 10.00 |
| gpt-4o-mini | OpenAI | chat, vision, fast | 0.15 | 0.60 |
| claude-3.5-sonnet | Anthropic | chat, reasoning, vision | 3.00 | 15.00 |
| mistral-large | Mistral | chat, function-calling | 2.00 | 6.00 |

### Model Selection

```typescript
const model = aiService.findBestModel({
  task: "vision",      // chat, reasoning, vision
  maxCost: 5.0,        // max $/1M tokens
  provider: "openai"   // optional provider preference
});
```

## Streaming

Real-time streaming responses via Server-Sent Events (SSE).

### Usage

```typescript
// Using the streaming handler
import { getStreamingHandler } from "@/core/ai/streaming-handler";

const handler = getStreamingHandler();

// Create stream
const stream = handler.createStream({
  messages,
  model,
  provider,
  temperature
});

// Or use the AIService
const stream = await aiService.chat(messages, { stream: true });
```

### API Endpoint

```http
POST /api/ai/stream
Content-Type: application/json

{
  "messages": [{"role": "user", "content": "Hello"}],
  "model": "gpt-4o",
  "stream": true
}
```

Response:
```
data: {"content": "Hello", "done": false}
data: {"content": "!", "done": false}
data: {"content": "", "done": true, "usage": {...}}
```

## Agent Mode

Autonomous agent for deep document analysis with tool use capabilities.

### Features

- **Multi-step reasoning**: Plan, retrieve, analyze, synthesize
- **Tool system**: Calculator, retrieval, analysis, document tools
- **Streaming support**: Real-time progress updates
- **Safety controls**: Max iterations, timeout protection

### Usage

```typescript
import { getAgentMode } from "@/core/agent";

const agent = getAgentMode();

const result = await agent.analyze({
  query: "Analyze the sales performance from Q4",
  projectId: "project-123",
  maxIterations: 10,
  stream: true
});
```

### Available Tools

| Tool | Description |
|------|-------------|
| `retrieve` | Search documents using hybrid retrieval |
| `analyze` | Deep document analysis with summaries |
| `calculate` | Mathematical operations and statistics |
| `document` | Get document details and metadata |

### API Endpoint

```http
POST /api/agent/analyze
Content-Type: application/json

{
  "query": "Analyze the quarterly report",
  "projectId": "project-123",
  "maxIterations": 10,
  "stream": false
}
```

## Multi-modal Processing

Process PDFs with embedded images using vision models.

### Architecture

```
PDF Document
    │
    ├──► Text Extraction (pdf-parse)
    │
    ├──► Image Extraction (sharp)
    │      └── Extract JPEG/PNG/GIF/BMP
    │
    ├──► Vision Analysis (GPT-4o/Claude)
    │      └── Generate image descriptions
    │
    └──► Combined Content
           └── Text + Image Descriptions
```

### Usage

```typescript
import { MultimodalProcessor } from "@/core/multimodal/multimodal-processor";

const processor = new MultimodalProcessor();

const result = await processor.processPDF(pdfBuffer, {
  extractImages: true,
  analyzeImages: true,
  visionModel: "gpt-4o",
  maxImages: 20
});

// Result includes:
// - textContent: Extracted text
// - imageDescriptions: AI-generated descriptions
// - metadata: Page count, image count, etc.
```

### API Endpoint

```http
POST /api/multimodal/process
Content-Type: multipart/form-data

file: <pdf-file>
extractImages: true
analyzeImages: true
visionModel: "gpt-4o"
```

Response:
```json
{
  "success": true,
  "data": {
    "textContent": "...",
    "imageDescriptions": [
      { "page": 1, "description": "Bar chart showing..." }
    ],
    "metadata": {
      "pageCount": 10,
      "imageCount": 5,
      "totalTokens": 5000
    }
  }
}
```

## Feedback System

Collect and analyze user feedback for continuous improvement.

### Features

- **Rating collection**: Thumbs up/down with optional comments
- **Issue categorization**: hallucination, incomplete, inaccurate, outdated
- **Suggestion tracking**: Store improvement suggestions
- **Analytics**: Generate satisfaction reports
- **Auto-optimization**: Suggest model/chunking improvements

### Usage

```typescript
import { getFeedbackService } from "@/core/feedback";

const feedbackService = getFeedbackService();

// Submit feedback
await feedbackService.submitFeedback({
  queryId: "query-123",
  projectId: "project-456",
  query: "What is AI?",
  response: "AI is...",
  rating: "negative",
  issues: ["hallucination"],
  comment: "The answer was incorrect"
});

// Get analytics
const stats = await feedbackService.getFeedbackStats({
  projectId: "project-456",
  days: 30
});
```

### API Endpoints

```http
# Submit feedback
POST /api/feedback
{
  "queryId": "query-123",
  "projectId": "project-456",
  "rating": "positive" | "negative",
  "issues": ["hallucination", "incomplete"],
  "comment": "..."
}

# Get entries
GET /api/feedback?projectId=xxx&limit=50

# Get stats
GET /api/feedback/stats?projectId=xxx&days=30

# Export report
GET /api/feedback/export?format=markdown
```

## Configuration

### Environment Variables

```bash
# AI Providers (up to 5)
AI_PROVIDER_1_NAME=deepseek
AI_PROVIDER_1_KEY=sk-...
AI_PROVIDER_1_MODEL=deepseek-chat
AI_PROVIDER_1_URL=https://api.deepseek.com/v1

AI_PROVIDER_2_NAME=openai
AI_PROVIDER_2_KEY=sk-...
AI_PROVIDER_2_MODEL=gpt-4o
AI_PROVIDER_2_URL=https://api.openai.com/v1

# Default settings
DEFAULT_AI_PROVIDER=deepseek
DEFAULT_AI_MODEL=deepseek-chat
DEFAULT_TEMPERATURE=0.7
DEFAULT_MAX_TOKENS=2000

# Vision (for multi-modal)
VISION_PROVIDER=openai
VISION_MODEL=gpt-4o
```

### Runtime Configuration

```typescript
// Update configuration at runtime
import { getConfig } from "@/config";

const config = getConfig();
config.ai.defaultProvider = "openai";
config.ai.defaultModel = "gpt-4o";
```

## API Routes Summary

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/ai/chat` | POST | Standard chat completion |
| `/api/ai/stream` | POST | Streaming chat (SSE) |
| `/api/ai/models` | GET | List available models |
| `/api/ai/feedback` | POST | Submit feedback |
| `/api/agent/analyze` | POST | Agent mode analysis |
| `/api/agent/stream` | POST | Streaming agent analysis |
| `/api/multimodal/process` | POST | Process PDF with images |
| `/api/feedback` | POST | Submit feedback |
| `/api/feedback` | GET | List feedback entries |
| `/api/feedback/stats` | GET | Feedback statistics |
| `/api/feedback/export` | GET | Export feedback report |

## Error Handling

All AI services use structured error handling:

```typescript
try {
  const response = await aiService.chat(messages);
} catch (error) {
  if (error instanceof AIProviderError) {
    // Provider-specific error
    console.error(`Provider ${error.provider}: ${error.message}`);
  } else if (error instanceof ModelNotFoundError) {
    // Model not available
    console.error(`Model not found: ${error.model}`);
  }
}
```

## Testing

Run AI service tests:

```bash
# Unit tests
bun test tests/unit/ai

# Integration tests
bun test tests/integration/ai
```
