/**
 * Visual Processing Engine Usage Examples
 * Demonstrates production usage patterns for the multimodal LLM integration
 */

import { VisualProcessingManager, ProcessingConfigBuilder, VisualAsset } from '../visual-processing/index.js';

/**
 * Example 1: Basic Setup and Single Asset Processing
 */
export async function basicUsageExample(): Promise<void> {
  // Create configuration using the builder pattern
  const config = ProcessingConfigBuilder
    .create()
    .withProvider('claude-4.6-sonnet', process.env.ANTHROPIC_API_KEY!, {
      timeout: 30000,
      modelVersion: 'claude-sonnet-4-6'
    })
    .withCaching('memory', {
      ttl: 3600000, // 1 hour cache
      maxSize: 1000
    })
    .withProcessingLimits({
      maxConcurrentRequests: 5,
      defaultTimeout: 30000,
      retryAttempts: 3,
      batchSize: 10
    })
    .withFeatures({
      enableTextExtraction: true,
      enableStructureAnalysis: true,
      enableRelationshipDetection: true,
      enableSemanticEmbedding: true
    })
    .withPerformanceSettings({
      targetProcessingTime: 2500, // 2.5 seconds
      enableMetrics: true,
      enableProfiling: true
    })
    .build();

  // Initialize the processing manager
  const manager = new VisualProcessingManager(config);
  await manager.initialize();

  try {
    // Create a visual asset
    const asset: VisualAsset = {
      id: 'example_flowchart_001',
      filePath: '/uploads/process-diagram.png',
      fileName: 'process-diagram.png',
      mimeType: 'image/png',
      size: 2048 * 1024, // 2MB
      uploadedAt: new Date(),
      metadata: {
        uploadedBy: 'user123',
        project: 'workflow-automation'
      }
    };

    // Process the asset with automatic classification
    const result = await manager.processVisualAsset(asset, {
      // Optional: override classification
      // analysisType: 'flowchart',

      // Optional: set priority
      priority: 'high',

      // Processing options
      extractText: true,
      analyzeStructure: true,
      identifyRelationships: true,
      generateSummary: true,

      // Performance options
      maxTokens: 4000,
      temperature: 0.1
    });

    // Use the results
    if (result.analysis) {
      console.log('Processing successful:', {
        analysisType: result.analysis.analysisType,
        elementsFound: result.analysis.elements.length,
        relationshipsFound: result.analysis.relationships.length,
        extractedText: result.analysis.extractedText,
        summary: result.analysis.summary,
        keyTopics: result.analysis.keyTopics,
        qualityScore: result.analysis.qualityScore,
        processingTime: result.metrics.processingTime
      });

      // The semantic embedding is ready for AgentDB storage
      const embedding = result.analysis.semanticEmbedding;
      console.log('Semantic embedding dimensions:', embedding.length);
    } else if (result.error) {
      console.error('Processing failed:', result.error);
    }

  } finally {
    await manager.shutdown();
  }
}

/**
 * Example 2: Batch Processing Multiple Assets
 */
export async function batchProcessingExample(): Promise<void> {
  const config = ProcessingConfigBuilder
    .create()
    .withProvider('claude-4.6-sonnet', process.env.ANTHROPIC_API_KEY!)
    .withCaching('memory')
    .withProcessingLimits({ maxConcurrentRequests: 3, batchSize: 5 })
    .build();

  const manager = new VisualProcessingManager(config);
  await manager.initialize();

  try {
    // Create multiple assets for batch processing
    const assets: VisualAsset[] = [
      {
        id: 'batch_001',
        filePath: '/uploads/ui-mockup.png',
        fileName: 'mobile-app-mockup.png',
        mimeType: 'image/png',
        size: 1024 * 1024,
        uploadedAt: new Date()
      },
      {
        id: 'batch_002',
        filePath: '/uploads/flow-diagram.jpg',
        fileName: 'user-journey-flow.jpg',
        mimeType: 'image/jpeg',
        size: 512 * 1024,
        uploadedAt: new Date()
      },
      {
        id: 'batch_003',
        filePath: '/uploads/architecture.svg',
        fileName: 'system-architecture.svg',
        mimeType: 'image/svg+xml',
        size: 256 * 1024,
        uploadedAt: new Date()
      }
    ];

    // Batch process all assets
    const results = await manager.batchProcessAssets(assets, {
      extractText: true,
      analyzeStructure: true,
      identifyRelationships: true
    });

    // Process results
    for (const result of results) {
      if (result.analysis) {
        console.log(`Asset ${result.analysis.assetId}:`, {
          type: result.analysis.analysisType,
          confidence: result.classification?.confidence,
          processingTime: result.metrics.processingTime,
          cacheHit: result.metrics.cacheHit,
          optimizationApplied: result.optimizationApplied
        });
      }
    }

    // Get overall metrics
    const metrics = manager.getMetrics();
    console.log('Batch processing metrics:', {
      totalRequests: metrics.requests.total,
      successRate: metrics.requests.successful / metrics.requests.total,
      averageProcessingTime: metrics.requests.averageTime,
      cacheHitRate: metrics.cache.hitRate
    });

  } finally {
    await manager.shutdown();
  }
}

/**
 * Example 3: Advanced Processing with Custom Options
 */
export async function advancedProcessingExample(): Promise<void> {
  const config = ProcessingConfigBuilder
    .create()
    .withProvider('claude-4.6-sonnet', process.env.ANTHROPIC_API_KEY!, {
      timeout: 45000 // Longer timeout for complex processing
    })
    .withCaching('memory', {
      ttl: 7200000, // 2 hour cache for expensive operations
      maxSize: 500
    })
    .withProcessingLimits({
      maxConcurrentRequests: 2, // Conservative for complex processing
      retryAttempts: 5,
      batchSize: 3
    })
    .withPerformanceSettings({
      targetProcessingTime: 4000, // Allow more time for complex assets
      enableMetrics: true,
      enableProfiling: true
    })
    .build();

  const manager = new VisualProcessingManager(config);
  await manager.initialize();

  try {
    const complexAsset: VisualAsset = {
      id: 'complex_technical_diagram',
      filePath: '/uploads/detailed-architecture.pdf',
      fileName: 'enterprise-architecture-v2.pdf',
      mimeType: 'application/pdf',
      size: 15 * 1024 * 1024, // 15MB PDF
      uploadedAt: new Date(),
      metadata: {
        pages: 12,
        category: 'technical-documentation',
        complexity: 'very-high'
      }
    };

    // Process with specific requirements for technical diagrams
    const result = await manager.processVisualAsset(complexAsset, {
      analysisType: 'technical-diagram',
      priority: 'high',

      // Enhanced analysis for technical content
      extractText: true,
      analyzeStructure: true,
      identifyRelationships: true,
      generateSummary: true,

      // High-quality processing
      maxTokens: 8000,
      temperature: 0.05, // Low temperature for technical accuracy

      // Don't use cache for one-off complex processing
      bypassCache: false
    });

    if (result.analysis) {
      // Enhanced result processing for technical diagrams
      console.log('Technical diagram analysis:', {
        classification: result.classification,
        elements: result.analysis.elements.map(el => ({
          type: el.type,
          content: el.content.substring(0, 100) + '...',
          confidence: el.confidence
        })),

        relationships: result.analysis.relationships.map(rel => ({
          type: rel.relationshipType,
          confidence: rel.confidence,
          description: rel.description
        })),

        technicalConcepts: result.analysis.keyTopics,

        // Quality metrics
        qualityScore: result.analysis.qualityScore,
        processingMetrics: result.metrics,

        // Optimization details
        hintsApplied: result.processingHints
      });

      // The semantic embedding can be stored in AgentDB with technical metadata
      const technicalMetadata = {
        analysisType: result.analysis.analysisType,
        complexity: result.classification?.estimatedComplexity,
        keyTopics: result.analysis.keyTopics,
        qualityScore: result.analysis.qualityScore,
        processingTimestamp: new Date().toISOString()
      };

      console.log('Ready for AgentDB storage:', {
        embeddingDimensions: result.analysis.semanticEmbedding.length,
        metadata: technicalMetadata
      });
    }

  } finally {
    await manager.shutdown();
  }
}

/**
 * Example 4: Health Monitoring and Error Handling
 */
export async function monitoringExample(): Promise<void> {
  const config = ProcessingConfigBuilder
    .create()
    .withProvider('claude-4.6-sonnet', process.env.ANTHROPIC_API_KEY!)
    .withCaching('memory')
    .withProcessingLimits({ maxConcurrentRequests: 10 })
    .withPerformanceSettings({ enableMetrics: true, enableProfiling: true })
    .build();

  const manager = new VisualProcessingManager(config);
  await manager.initialize();

  try {
    // Continuous health monitoring
    const healthCheck = async () => {
      const health = await manager.healthCheck();
      console.log('Health status:', health);

      if (!health.healthy) {
        console.error('System unhealthy:', health.details);
      }
    };

    // Check health before processing
    await healthCheck();

    // Get current status
    const status = manager.getStatus();
    console.log('Processing status:', {
      isHealthy: status.isHealthy,
      activeRequests: status.activeRequests,
      queuedRequests: status.queuedRequests,
      config: status.config
    });

    // Example asset with potential issues
    const problematicAsset: VisualAsset = {
      id: 'potential_issue',
      filePath: '/uploads/very-large-image.png',
      fileName: 'massive-diagram.png',
      mimeType: 'image/png',
      size: 40 * 1024 * 1024, // 40MB - near size limit
      uploadedAt: new Date()
    };

    try {
      const result = await manager.processVisualAsset(problematicAsset, {
        priority: 'low', // Use low priority for risky assets
        maxTokens: 2000 // Limit token usage
      });

      console.log('Large asset processed successfully');

    } catch (error) {
      console.error('Processing error handled:', error);

      // Get updated metrics to see error counts
      const metrics = manager.getMetrics();
      console.log('Error metrics:', metrics.errors);
    }

    // Final health check
    await healthCheck();

  } finally {
    await manager.shutdown();
  }
}

/**
 * Example 5: Integration with AgentDB (Conceptual)
 */
export async function agentDbIntegrationExample(): Promise<void> {
  // This example shows how the processed results would integrate with AgentDB
  // The actual AgentDB integration would be handled by Agent C (AgentDB Integration)

  const config = ProcessingConfigBuilder
    .create()
    .withProvider('claude-4.6-sonnet', process.env.ANTHROPIC_API_KEY!)
    .withCaching('memory')
    .build();

  const manager = new VisualProcessingManager(config);
  await manager.initialize();

  try {
    const asset: VisualAsset = {
      id: 'agentdb_example',
      filePath: '/uploads/workflow.png',
      fileName: 'agent-workflow.png',
      mimeType: 'image/png',
      size: 1024 * 1024,
      uploadedAt: new Date()
    };

    const result = await manager.processVisualAsset(asset);

    if (result.analysis) {
      // Prepare data for AgentDB storage
      const agentDbPayload = {
        // Semantic vector for HNSW indexing
        embedding: result.analysis.semanticEmbedding,

        // Searchable metadata
        metadata: {
          assetId: result.analysis.assetId,
          analysisType: result.analysis.analysisType,
          summary: result.analysis.summary,
          keyTopics: result.analysis.keyTopics,
          extractedText: result.analysis.extractedText.join(' '),
          qualityScore: result.analysis.qualityScore,

          // Original asset info
          fileName: asset.fileName,
          mimeType: asset.mimeType,
          uploadedAt: asset.uploadedAt.toISOString(),

          // Processing metadata
          processedAt: new Date().toISOString(),
          processingTime: result.metrics.processingTime,
          modelUsed: result.analysis.modelUsed
        },

        // Namespace for organization
        namespace: 'visual-contexts',

        // TTL for automatic cleanup (optional)
        ttl: 30 * 24 * 60 * 60 * 1000 // 30 days
      };

      console.log('AgentDB storage payload prepared:', {
        embeddingLength: agentDbPayload.embedding.length,
        metadataKeys: Object.keys(agentDbPayload.metadata),
        namespace: agentDbPayload.namespace
      });

      // In the actual plugin, this would be:
      // await agentDb.store(agentDbPayload);

      // Example of how agents would query this data:
      const exampleQuery = {
        query: 'workflow process diagram',
        namespace: 'visual-contexts',
        limit: 10,
        threshold: 0.8
      };

      console.log('Agents could query with:', exampleQuery);
    }

  } finally {
    await manager.shutdown();
  }
}

// Export all examples for easy testing
export const examples = {
  basic: basicUsageExample,
  batch: batchProcessingExample,
  advanced: advancedProcessingExample,
  monitoring: monitoringExample,
  agentDb: agentDbIntegrationExample
};

// Helper function to run a specific example
export async function runExample(exampleName: keyof typeof examples): Promise<void> {
  console.log(`\n=== Running ${exampleName} example ===`);
  try {
    await examples[exampleName]();
    console.log(`=== ${exampleName} example completed successfully ===\n`);
  } catch (error) {
    console.error(`=== ${exampleName} example failed:`, error, '===\n');
    throw error;
  }
}

// Run all examples (for development/testing)
export async function runAllExamples(): Promise<void> {
  for (const [name, exampleFn] of Object.entries(examples)) {
    await runExample(name as keyof typeof examples);
  }
}