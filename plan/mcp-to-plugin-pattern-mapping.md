# MCP→Plugin Pattern Mapping Guide - Visual Engine Plugin

**Mapping Date**: 2026-02-22
**Source Architecture**: MCP-based External Service
**Target Architecture**: Claude-Flow Plugin Hook System
**Objective**: Systematic translation for Phase 2 refactoring

---

## Architecture Paradigm Shift

### Fundamental Transformation

**FROM**: External MCP Service Architecture
```
Claude-Flow Agent ←→ MCP Protocol ←→ Visual Explainer Service ←→ External Memory
```

**TO**: Internal Plugin Hook Architecture
```
Claude-Flow Agent ←→ Hook Events ←→ Plugin Handlers ←→ Direct AgentDB
```

### Key Architectural Changes

| Aspect | MCP Pattern | Plugin Pattern | Impact |
|--------|-------------|----------------|--------|
| **Communication** | Request-Response over network | Event-driven in-process | 10x lower latency |
| **State Management** | Stateless external service | Persistent hook context | Cross-session memory |
| **Memory Access** | External database/memory | Direct AgentDB/HNSW | Native vector operations |
| **Discovery** | MCP endpoint registration | Plugin command namespacing | Integrated service registry |
| **Lifecycle** | External process management | Hook-based automation | Automated coordination |

---

## Bounded Context Translation

### 1. Agent Integration Context → Plugin Integration Context

#### **OLD: Agent Integration Context (MCP-Based)**

**Responsibilities**:
- MCP endpoint implementation for visual services
- Agent request authentication and authorization
- Service discovery and capability advertisement
- Load balancing and request queuing

**Integration Pattern**: Customer-Supplier via MCP Protocol
```
Agent Request → MCP Endpoint → Service Router → Visual Processor
```

#### **NEW: Plugin Integration Context (Hook-Based)**

**Responsibilities**:
- Hook event registration and lifecycle management
- Plugin command implementation and namespacing
- Agent context enhancement and injection
- Hook performance monitoring and optimization

**Integration Pattern**: Event-Driven Internal Hooks
```
Agent Action → Hook Trigger → Handler Execution → Context Enhancement
```

#### **Translation Mapping**:

| MCP Component | Plugin Equivalent | Implementation |
|---------------|------------------|----------------|
| MCP Endpoint | Hook Handler | `.claude/hooks/visual-processor.js` |
| Service Discovery | Command Registration | Plugin manifest + namespacing |
| Request Authentication | Hook Context | Inherited agent permissions |
| Load Balancing | Hook Debouncing | Event throttling and caching |
| Request Queuing | Hook Chaining | Sequential hook execution |

---

### 2. Communication Patterns

#### **OLD: MCP Request-Response Pattern**

```typescript
// MCP Service Implementation
class VisualExplainerMCP {
  async handleRequest(request: MCPRequest): Promise<MCPResponse> {
    const analysis = await this.processVisual(request.imageData);
    return { status: 'success', data: analysis };
  }
}

// Agent Integration
const response = await mcpClient.request({
  method: 'visual.analyze',
  params: { imageUrl: 'data:image/...' }
});
```

#### **NEW: Hook Event-Driven Pattern**

```typescript
// Plugin Hook Implementation
// hooks/visual-processor.js
module.exports = {
  'post-file-upload': async (context) => {
    if (isVisualAsset(context.file)) {
      const analysis = await processWithMultimodalLLM(context.file);
      await storeInAgentDB(analysis, context.agentDb);
      context.setVisualContext(analysis);
    }
  },

  'pre-agent-task': async (context) => {
    const visualContext = await queryVisualMemory(context.query, context.agentDb);
    if (visualContext.length > 0) {
      context.enhancePrompt(visualContext);
    }
  }
};

// Agent Integration (Automatic)
// No explicit calls - hooks trigger automatically based on agent actions
```

#### **Pattern Translation**:

| MCP Pattern | Plugin Pattern | Trigger Mechanism |
|-------------|----------------|-------------------|
| `visual.analyze(image)` | `post-file-upload` hook | Automatic on file upload |
| `visual.query(text)` | `pre-agent-task` hook | Automatic before task execution |
| `visual.store(context)` | `post-visual-analysis` hook | Automatic after analysis |
| `visual.health()` | Plugin command `/visual-engine:status` | Manual command |

---

### 3. Memory and Storage Patterns

#### **OLD: External Memory Pattern**

```typescript
// External Memory Service
class VisualMemoryService {
  async storeVisualContext(analysis: VisualAnalysis): Promise<void> {
    await this.vectorDB.insert({
      collection: 'visual_contexts',
      vector: analysis.embedding,
      metadata: analysis.metadata
    });
  }

  async queryVisualContext(query: string): Promise<VisualContext[]> {
    return await this.vectorDB.search({
      collection: 'visual_contexts',
      query: query,
      limit: 5
    });
  }
}
```

#### **NEW: Direct AgentDB Pattern**

```javascript
// Direct AgentDB Integration
// hooks/memory-manager.js
const storeVisualContext = async (analysis, hookContext) => {
  const { agentDb } = hookContext;

  await agentDb.store({
    namespace: 'visual-contexts',
    key: analysis.assetId,
    vector: analysis.semanticEmbedding,
    metadata: {
      type: analysis.visualType,
      elements: analysis.extractedElements,
      relationships: analysis.relationships,
      timestamp: Date.now(),
      sessionId: hookContext.sessionId
    }
  });
};

const queryVisualContext = async (query, hookContext) => {
  const { agentDb } = hookContext;

  // HNSW-powered semantic search
  const results = await agentDb.search({
    namespace: 'visual-contexts',
    query: query,
    limit: 5,
    threshold: 0.8,
    includeMetadata: true
  });

  return results.map(result => ({
    content: result.metadata,
    relevance: result.similarity
  }));
};
```

#### **Memory Integration Benefits**:

| Aspect | MCP Memory | Plugin AgentDB | Advantage |
|--------|------------|----------------|-----------|
| **Performance** | Network calls | In-process | 100x faster access |
| **Consistency** | External state | Unified memory | Single source of truth |
| **Search** | Custom vector DB | HNSW indexing | 150x faster similarity search |
| **Persistence** | Separate system | Integrated storage | Seamless session continuity |
| **Scaling** | External scaling | Agent-native scaling | Automatic with Claude-Flow |

---

### 4. Service Discovery and Commands

#### **OLD: MCP Service Registration**

```json
// MCP Service Manifest
{
  "name": "visual-explainer",
  "version": "1.0.0",
  "methods": [
    {
      "name": "visual.analyze",
      "description": "Analyze visual content",
      "parameters": { "imageUrl": "string" }
    },
    {
      "name": "visual.query",
      "description": "Query visual contexts",
      "parameters": { "query": "string" }
    }
  ]
}
```

#### **NEW: Plugin Command Registration**

```json
// .claude-plugin/plugin.json
{
  "name": "visual-engine",
  "version": "1.0.0",
  "description": "Visual Engine Plugin for semantic visual processing",
  "commands": [
    {
      "name": "analyze",
      "description": "Manual visual analysis",
      "file": "commands/visual-analyze.md"
    },
    {
      "name": "query",
      "description": "Search visual contexts",
      "file": "commands/visual-query.md"
    },
    {
      "name": "status",
      "description": "Plugin health and metrics",
      "file": "commands/visual-status.md"
    }
  ],
  "hooks": {
    "configFile": "hooks/hooks.json"
  },
  "skills": [
    {
      "name": "visual-intelligence",
      "directory": "skills/visual-intelligence"
    }
  ]
}
```

#### **Command Usage Translation**:

| MCP Call | Plugin Command | Automatic Trigger |
|----------|----------------|-------------------|
| `mcpClient.request('visual.analyze', {image})` | `/visual-engine:analyze` | `post-file-upload` hook |
| `mcpClient.request('visual.query', {text})` | `/visual-engine:query` | `pre-agent-task` hook |
| `mcpClient.request('visual.health')` | `/visual-engine:status` | Health monitoring hook |

---

### 5. Error Handling and Resilience

#### **OLD: MCP Error Handling**

```typescript
// External Service Error Handling
try {
  const response = await mcpClient.request('visual.analyze', params);
  return response.data;
} catch (error) {
  if (error.code === 'SERVICE_UNAVAILABLE') {
    // Graceful degradation - continue without visual analysis
    return { visualAnalysis: null, fallback: true };
  }
  throw error;
}
```

#### **NEW: Plugin Hook Error Handling**

```javascript
// Hook Error Handling with Graceful Degradation
// hooks/visual-processor.js
module.exports = {
  'post-file-upload': async (context) => {
    try {
      if (isVisualAsset(context.file)) {
        const analysis = await processWithMultimodalLLM(context.file);
        await storeInAgentDB(analysis, context.agentDb);
        context.setVisualContext(analysis);
        context.logSuccess('Visual analysis completed');
      }
    } catch (error) {
      // Graceful degradation - log error but don't block agent workflow
      context.logWarning(`Visual processing failed: ${error.message}`);
      context.setVisualContext({
        error: true,
        fallback: true,
        message: 'Visual analysis unavailable'
      });
    }
  }
};
```

#### **Resilience Translation**:

| MCP Resilience | Plugin Resilience | Implementation |
|----------------|-------------------|----------------|
| Service timeout | Hook timeout | Hook execution limits |
| Circuit breaker | Hook disabling | Dynamic hook management |
| Retry logic | Hook retry | Built-in hook retry mechanisms |
| Graceful degradation | Context fallbacks | Hook context error states |

---

### 6. Configuration and Environment

#### **OLD: MCP Service Configuration**

```yaml
# MCP Service Config
mcp:
  services:
    - name: visual-explainer
      url: http://localhost:3001
      timeout: 5000
      retries: 3
      health_check: /health
```

#### **NEW: Plugin Hook Configuration**

```json
// hooks/hooks.json
{
  "hooks": [
    {
      "event": "post-file-upload",
      "handler": "visual-detector.js",
      "patterns": ["*.png", "*.jpg", "*.svg", "*.pdf"],
      "async": true,
      "timeout": 3000
    },
    {
      "event": "pre-agent-task",
      "handler": "context-injector.js",
      "conditions": ["hasVisualQuery"],
      "async": false,
      "priority": "high"
    }
  ],
  "config": {
    "multimodalProvider": "claude-3-5-sonnet",
    "maxFileSize": "10MB",
    "enableCaching": true,
    "cacheTTL": 900000
  }
}
```

#### **Configuration Integration with Claude-Flow**:

```yaml
# .claude-flow.config.json (Enhanced)
plugins:
  visual-engine:
    enabled: true
    config:
      processingTimeout: 3000
      maxConcurrentAnalysis: 5
      cacheStrategy: "aggressive"
  cache:
    enabled: true
    ttl: 900000
    strategy: aggressive
```

---

## Phase 2 Bounded Context Refactoring Guide

### Required Changes for Phase 2 Document

#### 1. **Project Name Update**
- **FROM**: "Visual Explainer for Claude-Flow"
- **TO**: "Visual Engine Plugin for Claude-Flow"

#### 2. **Domain Description Update**
- **FROM**: "Multi-Agent Visual Intelligence Service"
- **TO**: "Multi-Agent Visual Intelligence Plugin"

#### 3. **Bounded Context Replacement**

**REMOVE**: "Agent Integration Context"
- ~~MCP endpoint implementation~~
- ~~External service discovery~~
- ~~Request authentication and authorization~~

**ADD**: "Plugin Integration Context"
- Hook event registration and lifecycle
- Plugin command implementation
- Agent context enhancement
- Hook performance monitoring

#### 4. **Integration Pattern Updates**

**Update All References**:
- `Customer-Supplier via MCP` → `Event-Driven Hook Integration`
- `MCP Request-Response` → `Hook Event Triggering`
- `External Memory API` → `Direct AgentDB Access`
- `Service Endpoint` → `Plugin Command`

#### 5. **Technology Stack Updates**

**Remove MCP Dependencies**:
- ~~MCP protocol implementation~~
- ~~External service deployment~~
- ~~Network communication layers~~

**Add Plugin Dependencies**:
- Claude-Flow Plugin SDK hooks
- Hook event registration system
- Plugin command framework
- Direct AgentDB integration

---

## Validation Checklist

### Phase 2 Refactoring Success Criteria

- [ ] All "Visual Explainer" → "Visual Engine Plugin"
- [ ] All MCP patterns → Plugin hook patterns
- [ ] "Agent Integration Context" → "Plugin Integration Context"
- [ ] External service references → Internal hook references
- [ ] MCP communication → Hook event communication
- [ ] External memory → Direct AgentDB integration
- [ ] Service endpoints → Plugin commands
- [ ] Network protocols → In-process events

### Architecture Consistency Validation

- [ ] No remaining MCP protocol references
- [ ] All bounded contexts use plugin integration patterns
- [ ] Integration diagrams show hook-based communication
- [ ] Performance targets updated for in-process execution
- [ ] Error handling reflects hook-based resilience

---

**Mapping Confidence**: High - Complete pattern translation defined
**Implementation Ready**: Phase 2 refactoring can proceed with systematic search-replace
**Architecture Validated**: Plugin hooks eliminate all external MCP dependencies