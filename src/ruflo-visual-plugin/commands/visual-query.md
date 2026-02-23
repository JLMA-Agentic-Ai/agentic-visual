# Visual Query Command

**Command**: `/visual-engine:query`
**Aliases**: `/visual-engine:search`, `/visual-engine:find`
**Category**: Visual Intelligence
**Version**: 1.0.0

## Description

Search visual contexts using semantic similarity and HNSW indexing. Query previously analyzed visual assets to find relevant diagrams, mockups, and other visual information that can inform current tasks.

## Usage

```
/visual-engine:query [options] "<search-query>"
```

## Arguments

- `search-query` - Natural language description of what you're looking for
  - Semantic search: `"user authentication flow"`
  - Asset type: `"ui mockups for dashboard"`
  - Entity search: `"API Gateway components"`
  - Mixed query: `"database schemas and ER diagrams"`

## Options

- `--type <asset-type>` - Filter by asset type: diagram, flowchart, ui-mockup, screenshot, document, chart
- `--confidence <threshold>` - Minimum confidence threshold (0.0-1.0, default: 0.6)
- `--limit <count>` - Maximum results to return (default: 5, max: 20)
- `--threshold <similarity>` - HNSW similarity threshold (0.0-1.0, default: 0.7)
- `--format <output>` - Output format: summary, detailed, json, links (default: summary)
- `--session <session-id>` - Search within specific session context
- `--recent <days>` - Only include assets from last N days
- `--include-meta` - Include processing metadata in results
- `--sort <criteria>` - Sort by: relevance, confidence, recency, name (default: relevance)

## Examples

### Basic Semantic Search

```
/visual-engine:query "user interface login screen"
```

**Output:**
```
🔍 Visual Query Results (3 matches)

1. ⭐ login-wireframe.png (relevance: 0.92)
   Type: ui-mockup | Confidence: 0.89
   Elements: Login form, username field, password field, remember me checkbox
   Key Insights: Clean minimal design, validation indicators

2. ⭐ auth-flow-diagram.svg (relevance: 0.87)
   Type: flowchart | Confidence: 0.82
   Elements: User action, validation, JWT generation, redirect
   Key Insights: OAuth integration, error handling paths

3. ⭐ mobile-login-mockup.png (relevance: 0.78)
   Type: ui-mockup | Confidence: 0.91
   Elements: Mobile login form, biometric option, social login
   Key Insights: Mobile-first approach, accessibility features
```

### Filtered Search by Asset Type

```
/visual-engine:query --type flowchart --limit 3 "data processing pipeline"
```

**Output:**
```
🔍 Flowchart Query Results (3 matches)

1. ⭐ data-ingestion-flow.svg (relevance: 0.94)
   Process Steps: 8 | Decision Points: 3 | Confidence: 0.88
   Flow: Raw Data → Validation → Transform → Store → Index
   Key Processes: Error handling, data quality checks

2. ⭐ etl-pipeline-diagram.png (relevance: 0.91)
   Process Steps: 12 | Decision Points: 5 | Confidence: 0.85
   Flow: Extract → Clean → Validate → Transform → Load → Verify
   Key Processes: Batch processing, real-time streams

3. ⭐ analytics-workflow.drawio (relevance: 0.86)
   Process Steps: 6 | Decision Points: 2 | Confidence: 0.79
   Flow: Collect → Aggregate → Analyze → Visualize → Report
   Key Processes: Real-time analytics, dashboard updates
```

### Detailed JSON Output

```
/visual-engine:query --format json --include-meta "system architecture"
```

**Output:**
```json
{
  "query": "system architecture",
  "results": [
    {
      "assetId": "visual-asset-abc123def456",
      "relevanceScore": 0.93,
      "assetInfo": {
        "fileName": "microservices-arch.png",
        "assetType": "diagram",
        "confidence": 0.87,
        "processingDate": "2024-02-20T14:30:00Z"
      },
      "analysis": {
        "extractedElements": [
          {
            "type": "service",
            "text": "User Service",
            "properties": {"technology": "Node.js", "database": "PostgreSQL"}
          },
          {
            "type": "service",
            "text": "Payment Service",
            "properties": {"technology": "Java", "database": "MySQL"}
          }
        ],
        "relationships": [
          {
            "from": "API Gateway",
            "to": "User Service",
            "type": "routes_to",
            "confidence": 0.92
          }
        ],
        "textContent": "Microservices Architecture API Gateway Load Balancer Service Mesh",
        "structuralInfo": {
          "services": 8,
          "databases": 4,
          "connections": 12,
          "patterns": ["microservices", "event-driven"]
        }
      },
      "metadata": {
        "processingTime": 3.2,
        "llmModel": "claude-3-5-sonnet-20241022",
        "sessionId": "session-789",
        "accessCount": 5,
        "lastAccessed": "2024-02-22T15:20:00Z"
      }
    }
  ],
  "queryMetadata": {
    "searchTime": 0.15,
    "totalMatches": 1,
    "averageRelevance": 0.93,
    "searchStrategy": "hnsw_vector",
    "timestamp": "2024-02-22T20:45:30Z"
  }
}
```

### Recent Assets Only

```
/visual-engine:query --recent 7 --sort recency "database schema"
```

**Output:**
```
🔍 Recent Visual Query Results (last 7 days)

1. 🆕 user-schema-v3.png (uploaded: 1 day ago)
   Type: diagram | Confidence: 0.91
   Tables: users, profiles, permissions, sessions
   Changes: Added GDPR compliance fields, indexed email

2. 🆕 api-schema-design.svg (uploaded: 3 days ago)
   Type: diagram | Confidence: 0.86
   Endpoints: 15 | Resources: 8 | Relations: 12
   Features: GraphQL schema, type definitions

3. 🆕 db-migration-plan.pdf (uploaded: 5 days ago)
   Type: document | Confidence: 0.78
   Content: Migration strategy, rollback procedures
   Scope: 23 table modifications, 8 new indexes
```

### Complex Multi-Criteria Search

```
/visual-engine:query --type ui-mockup --confidence 0.8 --threshold 0.75 --limit 2 "mobile dashboard analytics charts"
```

**Output:**
```
🔍 High-Quality UI Mockup Results (2 matches)

1. ⭐ mobile-analytics-dashboard.png (relevance: 0.89, confidence: 0.94)
   Screen Elements: Header nav, 4 chart widgets, filter panel
   Interactions: Touch gestures, drill-down capability
   Design System: Material Design, responsive grid

2. ⭐ tablet-dashboard-layout.sketch (relevance: 0.83, confidence: 0.87)
   Screen Elements: Side navigation, 6 chart types, data tables
   Interactions: Hover states, modal overlays
   Design System: Custom design tokens, dark mode
```

### Link Format for Quick Access

```
/visual-engine:query --format links "error handling patterns"
```

**Output:**
```
🔗 Visual Asset Links

• [Error Flow Diagram] visual-asset-error123 → error-handling-flow.svg
• [Exception Hierarchy] visual-asset-except456 → exception-class-diagram.png
• [Retry Logic Flowchart] visual-asset-retry789 → retry-mechanism.drawio

Use /visual-engine:analyze visual-asset-{id} to view detailed analysis
```

## Advanced Query Techniques

### Entity-Based Search
```
/visual-engine:query "JWT OAuth2 authentication"
```
Searches for assets containing specific technical entities.

### Relationship Search
```
/visual-engine:query "API connects to database"
```
Finds assets showing specific relationship patterns.

### Negative Search
```
/visual-engine:query "user interface NOT mobile"
```
Excludes assets with specific characteristics.

### Similarity Search
```
/visual-engine:query --similar-to visual-asset-abc123 --limit 5
```
Finds assets similar to a specific asset ID.

## Query Performance

- **HNSW Vector Search**: ~10-50ms for semantic queries
- **Text Index Search**: ~5-20ms for keyword queries
- **Combined Search**: ~20-100ms for complex queries
- **Cache Hit**: ~1-5ms for recently searched queries

## Search Strategies

The plugin automatically selects the optimal search strategy:

1. **Pure Semantic**: Uses HNSW vector search for natural language queries
2. **Keyword-Based**: Uses text indices for specific technical terms
3. **Hybrid**: Combines both approaches for complex queries
4. **Similarity**: Uses vector distance for asset-to-asset comparison

## Understanding Results

### Relevance Score (0.0-1.0)
- `0.9-1.0`: Excellent match, highly relevant
- `0.7-0.9`: Good match, relevant with some context
- `0.5-0.7`: Fair match, may be tangentially related
- `<0.5`: Poor match, likely not relevant

### Confidence Score (0.0-1.0)
- `0.9-1.0`: High-quality analysis, reliable results
- `0.7-0.9`: Good analysis, minor uncertainties
- `0.5-0.7`: Fair analysis, some elements unclear
- `<0.5`: Low-quality analysis, manual review recommended

## Error Handling

### No Results Found
```
🔍 No Visual Matches Found

Query: "blockchain architecture"
Suggestions:
• Try broader terms: "distributed system architecture"
• Check spelling and terminology
• Use /visual-engine:analyze to add relevant assets
• Lower --threshold to 0.5 for more results
```

### Query Too Broad
```
⚠️ Query Too Broad (247 matches)

Query: "diagram"
Suggestions:
• Be more specific: "network diagram" or "database diagram"
• Use --type filter to narrow results
• Increase --threshold to 0.8 for higher precision
```

## Integration with Agent Tasks

Visual query results can automatically enhance agent context:

```javascript
// Automatic context injection
const visualContext = await context.query("user authentication flow");
// Agent receives visual context without explicit query
```

## Storage and Privacy

- Queries are logged for performance optimization
- No sensitive file content is stored in query logs
- Query history automatically expires after 24 hours
- All data respects AgentDB encryption and access controls

## See Also

- `/visual-engine:analyze` - Analyze new visual assets
- `/visual-engine:status` - View plugin health and metrics
- `/visual-engine:config` - Configure search parameters