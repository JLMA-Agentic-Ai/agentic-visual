# Visual Analyze Command

**Command**: `/visual-engine:analyze`
**Aliases**: `/visual-engine:analyse`, `/visual-engine:process`
**Category**: Visual Intelligence
**Version**: 1.0.0

## Description

Manually trigger visual analysis of uploaded assets and store results in AgentDB with HNSW indexing. This command provides on-demand visual processing for assets that may have been missed by automatic hooks or require reprocessing.

## Usage

```
/visual-engine:analyze [options] <file-path-or-pattern>
```

## Arguments

- `file-path-or-pattern` - Path to visual asset(s) to analyze
  - Single file: `/path/to/diagram.png`
  - Multiple files: `/path/to/assets/*.png`
  - Directory: `/path/to/assets/` (analyzes all visual assets)

## Options

- `--force` - Force reanalysis even if asset already processed
- `--model <model>` - Specify multimodal LLM model (default: claude-3-5-sonnet-20241022)
- `--confidence <threshold>` - Minimum confidence threshold (0.0-1.0, default: 0.5)
- `--store` - Store results in AgentDB (default: true)
- `--output <format>` - Output format: json, text, summary (default: summary)
- `--timeout <seconds>` - Processing timeout in seconds (default: 30)
- `--async` - Process asynchronously and return job ID
- `--priority <level>` - Processing priority: low, medium, high (default: medium)

## Examples

### Basic Analysis

```
/visual-engine:analyze ./diagrams/system-architecture.png
```

**Output:**
```
✅ Visual Analysis Complete

Asset ID: visual-asset-abc123def456
File: system-architecture.png
Type: diagram
Confidence: 0.87

Elements Found: 12
- 5 boxes (components)
- 4 arrows (data flows)
- 2 databases
- 1 user interface

Relationships: 8
- API Gateway → User Service
- User Service ↔ Database
- Payment Service → External API
- ...

Stored in AgentDB: visual-contexts namespace
```

### Batch Analysis

```
/visual-engine:analyze --async ./wireframes/*.png
```

**Output:**
```
🔄 Batch Analysis Started

Job ID: visual-job-batch-789xyz
Files Queued: 15
- login-wireframe.png
- dashboard-mockup.png
- settings-screen.png
- ...

Processing Priority: medium
Estimated Time: 45-60 seconds

Use /visual-engine:status visual-job-batch-789xyz to check progress
```

### Force Reanalysis

```
/visual-engine:analyze --force --model claude-3-haiku-20240307 ./flowchart.svg
```

**Output:**
```
🔄 Reanalyzing with claude-3-haiku-20240307...

Previous Analysis: 2024-02-20 14:30 (confidence: 0.65)
New Analysis: 2024-02-22 20:45 (confidence: 0.73)

Improvements Detected:
+ 2 additional process steps identified
+ 1 new decision point found
+ Enhanced relationship mapping

Updated in AgentDB: visual-contexts namespace
```

### JSON Output

```
/visual-engine:analyze --output json ./ui-mockup.png
```

**Output:**
```json
{
  "status": "success",
  "assetId": "visual-asset-def789ghi012",
  "analysis": {
    "assetType": "ui-mockup",
    "fileName": "ui-mockup.png",
    "confidence": 0.82,
    "extractedElements": [
      {
        "type": "button",
        "text": "Login",
        "position": {"x": 150, "y": 320},
        "properties": {"primary": true}
      },
      {
        "type": "input",
        "text": "Username",
        "position": {"x": 150, "y": 250},
        "properties": {"required": true}
      }
    ],
    "relationships": [
      {
        "from": "Username Input",
        "to": "Login Button",
        "type": "validation",
        "confidence": 0.9
      }
    ],
    "textContent": "Login Username Password Remember me Forgot password?",
    "structuralInfo": {
      "layout": "vertical-form",
      "components": 8,
      "interactiveElements": 4
    }
  },
  "storage": {
    "namespace": "visual-contexts",
    "key": "visual-asset-def789ghi012",
    "indexed": true,
    "timestamp": "2024-02-22T20:45:30Z"
  },
  "processingMetadata": {
    "processingTime": 2.8,
    "llmModel": "claude-3-5-sonnet-20241022",
    "tokensUsed": 1250,
    "cacheHit": false
  }
}
```

## Supported File Formats

- **Images**: JPEG, PNG, GIF, WebP, BMP, TIFF
- **Vector Graphics**: SVG, AI, EPS
- **Documents**: PDF
- **Diagrams**: DrawIO (.drawio), Visio (.vsd, .vsdx)

## Processing Pipeline

1. **File Validation** - Check format, size, readability
2. **Asset Classification** - Determine visual asset type
3. **Multimodal Analysis** - Extract elements, text, structure
4. **Relationship Detection** - Identify connections between elements
5. **Semantic Vectorization** - Generate HNSW-compatible embeddings
6. **AgentDB Storage** - Store with metadata and indexing
7. **Context Linking** - Connect with similar assets

## Error Handling

### File Not Found
```
❌ Analysis Failed

Error: File not found - ./missing-diagram.png
Suggestion: Check file path and permissions

Available files in directory:
- architecture-v1.png
- architecture-v2.png
- workflow-draft.svg
```

### Unsupported Format
```
❌ Analysis Failed

Error: Unsupported file format - .docx
Supported formats: PNG, JPEG, SVG, PDF, GIF, WebP

Suggestion: Convert to supported format or use /document:analyze for text documents
```

### Processing Timeout
```
⚠️ Analysis Timeout

File: large-diagram.pdf (15MB)
Timeout: 30 seconds
Suggestion: Use --timeout 60 for larger files or --async for background processing

Partial results available with --force --confidence 0.3
```

## Performance Tips

1. **Large Files**: Use `--async` for files >5MB
2. **Batch Processing**: Process multiple files in one command
3. **Model Selection**: Use `claude-3-haiku-20240307` for faster, lower-cost analysis
4. **Confidence Threshold**: Lower `--confidence` for better recall, higher for precision
5. **Force Reanalysis**: Only use `--force` when necessary to avoid redundant processing

## Integration with Other Commands

### Search Analyzed Assets
```
/visual-engine:query "system architecture database"
```

### Check Analysis Status
```
/visual-engine:status visual-asset-abc123def456
```

### View Plugin Health
```
/visual-engine:status --health
```

## AgentDB Storage Structure

```yaml
Namespace: visual-contexts
Key: visual-asset-{hash}
Vector: [128-dim semantic embedding]
Value:
  assetId: visual-asset-abc123def456
  assetType: diagram
  fileName: system-architecture.png
  extractedElements: [...]
  relationships: [...]
  textContent: "..."
  structuralInfo: {...}
  confidence: 0.87
  processingMetadata:
    processedAt: 2024-02-22T20:45:30Z
    processingTime: 2.8
    llmModel: claude-3-5-sonnet-20241022
```

## Security Considerations

- Files are processed in secure hook context
- No persistent file storage (memory-only processing)
- AgentDB storage is encrypted
- File paths are validated to prevent directory traversal
- Maximum file size: 10MB per asset

## See Also

- `/visual-engine:query` - Search visual contexts
- `/visual-engine:status` - Check plugin health and job status
- `/visual-engine:config` - Configure plugin settings