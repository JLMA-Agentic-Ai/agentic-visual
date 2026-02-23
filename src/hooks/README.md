# Visual Engine Plugin - Hook System

## Overview

The Visual Engine Plugin Hook System provides event-driven visual processing integration with Claude-Flow's agent lifecycle. It enables automatic visual asset processing, context enhancement, and intelligent agent coordination with <0.5ms execution targets.

## Architecture

### Core Components

```
src/hooks/
├── hooks.json                 # Hook configuration and registration
├── index.js                   # Main hook system integration
├── hook-context.js           # Context management with AgentDB access
├── hook-lifecycle.js         # Lifecycle coordination and execution
├── performance-monitor.js    # Performance tracking and optimization
├── handlers/                 # Hook handler implementations
│   ├── post-file-upload.js   # Automatic visual asset processing
│   ├── pre-agent-task.js     # Task context enhancement
│   ├── post-visual-analysis.js # Analysis result storage
│   └── pre-agent-spawn.js    # Agent context enhancement
└── demo.cjs                  # System demonstration
```

### Hook Event Flow

```mermaid
graph TD
    A[File Upload] --> B[post-file-upload Hook]
    B --> C[Visual Processing Engine]
    C --> D[post-visual-analysis Hook]
    D --> E[AgentDB Storage]

    F[Agent Spawn] --> G[pre-agent-spawn Hook]
    G --> H[Enhanced Agent Context]

    I[Agent Task] --> J[pre-agent-task Hook]
    J --> K[Visual Context Injection]
    K --> L[Enhanced Task Execution]
```

## Hook Handlers

### 1. post-file-upload

**Purpose**: Automatically processes visual assets after file upload
**Target**: <0.5ms execution time
**Trigger**: File upload matching visual asset patterns

```javascript
// Triggered on: *.png, *.jpg, *.svg, *.pdf uploads
const result = await hookSystem.triggerHook('post-file-upload', {
  file: {
    path: '/uploads/diagram.png',
    name: 'system-architecture.png',
    mimeType: 'image/png',
    size: 2048576
  }
});
```

**Features**:
- Asset validation and classification
- Duplicate detection and caching
- Non-blocking async processing queue
- Graceful degradation on failures

### 2. pre-agent-task

**Purpose**: Injects visual context before agent task execution
**Target**: <0.3ms execution time
**Trigger**: Agent task initialization with visual relevance

```javascript
const result = await hookSystem.triggerHook('pre-agent-task', {
  agent: { type: 'coder', name: 'frontend-coder' },
  task: {
    description: 'Implement dashboard UI components',
    type: 'implementation'
  }
});
```

**Features**:
- Semantic similarity search (HNSW)
- Agent-specific context filtering
- Visual recommendation generation
- Automatic task instruction enhancement

### 3. post-visual-analysis

**Purpose**: Stores analysis results in AgentDB after processing
**Target**: <0.1ms execution time
**Trigger**: Visual analysis completion

```javascript
const result = await hookSystem.triggerHook('post-visual-analysis', {
  analysis: {
    semanticVectors: [0.1, 0.2, 0.3, 0.4, 0.5],
    insights: ['Contains login form', 'Uses Material Design'],
    elements: ['form', 'input', 'button']
  },
  asset: { id: 'asset_456', fileName: 'login-screen.png' }
});
```

**Features**:
- HNSW-indexed vector storage
- Cross-reference generation
- Metadata preservation
- Persistent context creation

### 4. pre-agent-spawn

**Purpose**: Enhances agent context before spawning
**Target**: <0.2ms execution time
**Trigger**: Agent spawn with visual context availability

```javascript
const result = await hookSystem.triggerHook('pre-agent-spawn', {
  agentSpec: {
    type: 'reviewer',
    name: 'ui-reviewer'
  },
  spawnContext: {
    instructions: 'Validate UI consistency with designs'
  }
});
```

**Features**:
- Context relevance scoring
- Agent capability enhancement
- Visual guidance injection
- Performance trend analysis

## Performance Targets

| Hook | Target | Critical | Purpose |
|------|--------|----------|---------|
| post-file-upload | <0.5ms | <2ms | Asset processing trigger |
| pre-agent-task | <0.3ms | <1ms | Context injection |
| post-visual-analysis | <0.1ms | <0.5ms | Vector storage |
| pre-agent-spawn | <0.2ms | <0.8ms | Agent enhancement |

## Configuration

### hooks.json Structure

```json
{
  "hooks": {
    "hook-name": {
      "priority": 100,
      "timeout": 500,
      "handler": "./handlers/hook-handler.js",
      "patterns": ["*.png", "*.jpg"],
      "conditions": {
        "fileSize": { "max": "50MB" }
      },
      "debounce": {
        "enabled": true,
        "window": 1000,
        "maxPending": 10
      },
      "performance": {
        "targetExecutionTime": "0.5ms",
        "maxExecutionTime": "2ms"
      },
      "recovery": {
        "retries": 2,
        "backoff": "exponential",
        "gracefulDegradation": true
      }
    }
  }
}
```

## Usage

### Initialization

```javascript
import { initializeHookSystem } from './src/hooks/index.js';

const systemContext = {
  agentDB: agentDBInstance,
  session: sessionInstance
};

const hookSystem = await initializeHookSystem(systemContext, {
  performance: { monitoringEnabled: true },
  lifecycle: { maxConcurrentHooks: 10 }
});
```

### Hook Execution

```javascript
// Single hook execution
const result = await hookSystem.triggerHook('post-file-upload', eventData);

// Sequential execution
const results = await hookSystem.executeHookSequence([
  'post-file-upload',
  'post-visual-analysis'
], eventData);

// Parallel execution
const results = await hookSystem.executeHookParallel([
  'pre-agent-spawn',
  'pre-agent-task'
], eventData);
```

### Monitoring

```javascript
// System status
const status = hookSystem.getSystemStatus();
console.log('System Health:', status.health.status);

// Performance metrics
const metrics = hookSystem.getHookPerformanceMetrics('post-file-upload');
console.log('P95 Latency:', metrics.p95);

// Optimization recommendations
const recommendations = hookSystem.getOptimizationRecommendations();
console.log('Suggestions:', recommendations);
```

## Integration with Claude-Flow

### Plugin Registration

```javascript
// Register with Claude-Flow plugin system
const hooks = hookSystem.registerClaudeFlowHooks();

// Claude-Flow will call these handlers automatically
claudeFlow.registerPlugin({
  name: 'visual-engine',
  hooks: hooks
});
```

### Event Mapping

| Claude-Flow Event | Hook Handler | Purpose |
|------------------|--------------|---------|
| file.uploaded | post-file-upload | Process visual assets |
| agent.task.start | pre-agent-task | Enhance task context |
| agent.spawn | pre-agent-spawn | Enhance agent context |
| visual.analysis.complete | post-visual-analysis | Store results |

## Performance Monitoring

### Real-time Metrics

- Execution times with percentiles (P95, P99)
- Success/error rates
- Active execution counts
- Queue depths and processing times

### Health Monitoring

- Circuit breaker status
- Performance trend analysis
- Bottleneck detection
- Recommendation generation

### Alerting

- Critical performance threshold breaches
- High error rates (>10%)
- Circuit breaker trips
- Resource exhaustion warnings

## Error Handling

### Graceful Degradation

- Hook failures don't block agent operations
- Fallback to basic functionality
- Retry logic with exponential backoff
- Circuit breaker protection

### Recovery Strategies

```javascript
{
  "recovery": {
    "retries": 2,
    "backoff": "exponential",  // or "linear"
    "gracefulDegradation": true
  }
}
```

## Testing

### Running Demonstration

```bash
cd /path/to/visual-engine-plugin
node src/hooks/demo.cjs
```

### Unit Testing

```bash
npm test src/hooks/
```

### Performance Testing

```bash
npm run test:performance
```

## Deployment

### Requirements

- Node.js >=18.0.0
- Claude-Flow Core >=3.0.0
- AgentDB with HNSW support
- Memory: 512MB minimum

### Configuration

1. Set environment variables:
   ```bash
   VISUAL_ENGINE_NAMESPACE=visual-engine
   HOOK_PERFORMANCE_MONITORING=true
   MAX_CONCURRENT_HOOKS=10
   ```

2. Configure AgentDB namespaces:
   - `visual-contexts`: Main context storage
   - `visual-processing`: Processing job queue
   - `visual-relationships`: Context relationships

### Health Checks

```bash
curl http://localhost:3000/health/hooks
```

Response:
```json
{
  "status": "healthy",
  "hooks": {
    "post-file-upload": { "status": "healthy", "p95": 0.3 },
    "pre-agent-task": { "status": "healthy", "p95": 0.2 }
  }
}
```

## Troubleshooting

### Common Issues

1. **High Latency**
   - Check AgentDB connection
   - Review hook handler performance
   - Verify system resources

2. **High Error Rate**
   - Check AgentDB namespace permissions
   - Validate input data formats
   - Review circuit breaker status

3. **Memory Leaks**
   - Monitor execution history size
   - Check for unclosed contexts
   - Review performance cache limits

### Debug Mode

```javascript
const hookSystem = new VisualEngineHookSystem({
  debug: true,
  performance: { monitoringEnabled: true }
});
```

## Roadmap

### Phase 1: Core Implementation ✅
- Hook registration system
- Basic handler implementations
- Performance monitoring
- Error handling

### Phase 2: Advanced Features
- Machine learning optimization
- Predictive context loading
- Advanced similarity algorithms
- Multi-modal processing

### Phase 3: Enterprise Features
- Multi-tenant support
- Advanced security controls
- Custom hook development SDK
- Distributed processing

## Contributing

1. Follow hook handler patterns in `handlers/`
2. Maintain <0.5ms performance targets
3. Include comprehensive error handling
4. Add performance monitoring
5. Update configuration documentation

## License

MIT License - see LICENSE file for details.