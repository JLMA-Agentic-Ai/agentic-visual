/**
 * Visual Processing Engine - Main Entry Point
 * Production-ready multimodal LLM integration for Claude-Flow Visual Engine Plugin
 */

import { ClaudeVisionProvider } from './providers/claude-vision-provider.js';
import { VisionCacheImpl, RedisCacheImpl } from './cache/vision-cache.js';
import { VisualProcessingEngine } from './engine/processing-engine.js';
import { VisualAssetClassifier } from './classifiers/asset-classifier.js';

import {
  ProcessingEngineConfig,
  VisualAsset,
  VisualAnalysisType,
  ProcessingResult,
  EngineMetrics,
  VisionRequestOptions,
  ProcessingPriority
} from './types.js';

export class VisualProcessingManager {
  private engine: VisualProcessingEngine;
  private classifier: VisualAssetClassifier;
  private isInitialized = false;

  constructor(private config: ProcessingEngineConfig) {
    // Initialize components will be called in init()
  }

  /**
   * Initialize the visual processing system
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) {
      throw new Error('Visual processing manager is already initialized');
    }

    try {
      // Initialize vision provider
      const visionProvider = new ClaudeVisionProvider({
        apiKey: this.config.provider.apiKey,
        endpoint: this.config.provider.endpoint,
        timeout: this.config.provider.timeout,
        maxTokens: 4000 // Reasonable default for visual analysis
      });

      // Test provider availability
      const isAvailable = await visionProvider.isAvailable();
      if (!isAvailable) {
        throw new Error('Vision provider is not available');
      }

      // Initialize cache based on strategy
      let cache;
      switch (this.config.cache.strategy) {
        case 'memory':
          cache = new VisionCacheImpl({
            maxSize: this.config.cache.maxSize,
            defaultTtl: this.config.cache.ttl,
            enableMetrics: this.config.performance.enableMetrics
          });
          break;

        case 'redis':
          // In production, Redis client would be provided via dependency injection
          throw new Error('Redis cache strategy not yet implemented');

        case 'hybrid':
          // Combination of memory and Redis
          throw new Error('Hybrid cache strategy not yet implemented');

        default:
          cache = new VisionCacheImpl({
            maxSize: 1000,
            defaultTtl: this.config.cache.ttl,
            enableMetrics: this.config.performance.enableMetrics
          });
      }

      // Initialize processing engine
      this.engine = new VisualProcessingEngine(
        visionProvider,
        cache,
        this.config
      );

      // Initialize asset classifier
      this.classifier = new VisualAssetClassifier({
        enableFileAnalysis: true,
        enableMetadataExtraction: true,
        enableContentHinting: true
      });

      this.isInitialized = true;

      console.log('[VisualProcessingManager] Initialized successfully', {
        provider: visionProvider.name,
        cacheStrategy: this.config.cache.strategy,
        maxConcurrentRequests: this.config.processing.maxConcurrentRequests
      });

    } catch (error) {
      console.error('[VisualProcessingManager] Failed to initialize:', error);
      throw new Error(`Failed to initialize visual processing: ${(error as Error).message}`);
    }
  }

  /**
   * Process a visual asset with intelligent classification and optimization
   */
  async processVisualAsset(
    asset: VisualAsset,
    options: ProcessVisualAssetOptions = {}
  ): Promise<EnhancedProcessingResult> {
    this.ensureInitialized();

    try {
      // Classify the asset first
      const classification = await this.classifier.classify(asset);

      if (!classification.isSupported) {
        throw new Error(`Unsupported asset type: ${asset.mimeType}`);
      }

      // Determine analysis type
      const analysisType = options.analysisType || classification.analysisType;

      // Merge processing options with classification hints
      const processingOptions: VisionRequestOptions = {
        maxTokens: options.maxTokens,
        temperature: options.temperature || 0.1,
        extractText: options.extractText ?? classification.processingHints.extractUIText ?? true,
        analyzeStructure: options.analyzeStructure ?? classification.processingHints.analyzeStructure ?? true,
        identifyRelationships: options.identifyRelationships ?? classification.processingHints.prioritizeRelationships ?? true,
        generateSummary: options.generateSummary ?? true
      };

      // Process the asset
      const result = await this.engine.processAsset(
        asset,
        analysisType,
        {
          priority: options.priority || classification.priority,
          bypassCache: options.bypassCache || false,
          ...processingOptions
        }
      );

      // Return enhanced result with classification data
      return {
        ...result,
        classification,
        optimizationApplied: true,
        processingHints: classification.processingHints
      };

    } catch (error) {
      console.error('[VisualProcessingManager] Processing failed:', {
        assetId: asset.id,
        error: (error as Error).message
      });

      throw new Error(`Visual processing failed: ${(error as Error).message}`);
    }
  }

  /**
   * Batch process multiple visual assets with intelligent optimization
   */
  async batchProcessAssets(
    assets: VisualAsset[],
    options: BatchProcessingOptions = {}
  ): Promise<EnhancedProcessingResult[]> {
    this.ensureInitialized();

    try {
      // Classify all assets first
      const classifications = await this.classifier.batchClassify(assets);

      // Group assets by analysis type for optimal batching
      const groupedAssets = this.groupAssetsByType(assets, classifications);

      const results: EnhancedProcessingResult[] = [];

      // Process each group
      for (const [analysisType, assetGroup] of groupedAssets.entries()) {
        const batchResults = await this.engine.batchProcessAssets(
          assetGroup.map(({ asset, classification }, index) => ({
            asset,
            analysisType: analysisType as VisualAnalysisType,
            options: {
              priority: classification.priority,
              bypassCache: options.bypassCache || false,
              extractText: options.extractText ?? classification.processingHints.extractUIText ?? true,
              analyzeStructure: options.analyzeStructure ?? classification.processingHints.analyzeStructure ?? true,
              identifyRelationships: options.identifyRelationships ?? classification.processingHints.prioritizeRelationships ?? true
            }
          }))
        );

        // Enhance results with classification data
        const enhancedResults = batchResults.map((result, index) => ({
          ...result,
          classification: assetGroup[index].classification,
          optimizationApplied: true,
          processingHints: assetGroup[index].classification.processingHints
        }));

        results.push(...enhancedResults);
      }

      return results;

    } catch (error) {
      console.error('[VisualProcessingManager] Batch processing failed:', error);
      throw new Error(`Batch processing failed: ${(error as Error).message}`);
    }
  }

  /**
   * Get processing engine status and health
   */
  getStatus(): ProcessingManagerStatus {
    this.ensureInitialized();

    const engineStatus = this.engine.getStatus();

    return {
      isInitialized: this.isInitialized,
      isHealthy: engineStatus.isHealthy,
      engineStatus,
      config: {
        provider: this.config.provider.name,
        cacheStrategy: this.config.cache.strategy,
        maxConcurrentRequests: this.config.processing.maxConcurrentRequests,
        featuresEnabled: this.config.features
      }
    };
  }

  /**
   * Get comprehensive metrics
   */
  getMetrics(): EngineMetrics {
    this.ensureInitialized();
    return this.engine.getMetrics();
  }

  /**
   * Perform health check
   */
  async healthCheck(): Promise<{ healthy: boolean; details: any }> {
    if (!this.isInitialized) {
      return {
        healthy: false,
        details: { error: 'Manager not initialized' }
      };
    }

    const healthResult = await this.engine.healthCheck();
    return {
      healthy: healthResult.healthy,
      details: healthResult
    };
  }

  /**
   * Graceful shutdown
   */
  async shutdown(): Promise<void> {
    if (this.isInitialized && this.engine) {
      await this.engine.shutdown();
      this.isInitialized = false;
      console.log('[VisualProcessingManager] Shutdown complete');
    }
  }

  // Private helper methods

  private ensureInitialized(): void {
    if (!this.isInitialized) {
      throw new Error('Visual processing manager is not initialized. Call initialize() first.');
    }
  }

  private groupAssetsByType(
    assets: VisualAsset[],
    classifications: any[]
  ): Map<string, Array<{ asset: VisualAsset; classification: any }>> {
    const groups = new Map();

    assets.forEach((asset, index) => {
      const classification = classifications[index];
      const analysisType = classification.analysisType;

      if (!groups.has(analysisType)) {
        groups.set(analysisType, []);
      }

      groups.get(analysisType).push({ asset, classification });
    });

    return groups;
  }
}

// Factory function for easy instantiation
export function createVisualProcessingManager(config: ProcessingEngineConfig): VisualProcessingManager {
  return new VisualProcessingManager(config);
}

// Configuration builder for common setups
export class ProcessingConfigBuilder {
  private config: Partial<ProcessingEngineConfig> = {};

  static create(): ProcessingConfigBuilder {
    return new ProcessingConfigBuilder();
  }

  withProvider(name: string, apiKey: string, options: Partial<{ endpoint: string; timeout: number; modelVersion: string }> = {}): ProcessingConfigBuilder {
    this.config.provider = {
      name,
      apiKey,
      endpoint: options.endpoint,
      modelVersion: options.modelVersion || 'claude-3-5-sonnet',
      timeout: options.timeout || 30000
    };
    return this;
  }

  withCaching(strategy: 'memory' | 'redis' | 'hybrid', options: Partial<{ ttl: number; maxSize: number }> = {}): ProcessingConfigBuilder {
    this.config.cache = {
      enabled: true,
      strategy,
      ttl: options.ttl || 3600000, // 1 hour
      maxSize: options.maxSize || 1000
    };
    return this;
  }

  withProcessingLimits(options: Partial<{
    maxConcurrentRequests: number;
    defaultTimeout: number;
    retryAttempts: number;
    batchSize: number;
  }> = {}): ProcessingConfigBuilder {
    this.config.processing = {
      maxConcurrentRequests: options.maxConcurrentRequests || 5,
      defaultTimeout: options.defaultTimeout || 30000,
      retryAttempts: options.retryAttempts || 3,
      retryDelay: 1000,
      batchSize: options.batchSize || 10
    };
    return this;
  }

  withFeatures(features: Partial<{
    enableTextExtraction: boolean;
    enableStructureAnalysis: boolean;
    enableRelationshipDetection: boolean;
    enableSemanticEmbedding: boolean;
    enableQualityAssessment: boolean;
  }> = {}): ProcessingConfigBuilder {
    this.config.features = {
      enableTextExtraction: features.enableTextExtraction ?? true,
      enableStructureAnalysis: features.enableStructureAnalysis ?? true,
      enableRelationshipDetection: features.enableRelationshipDetection ?? true,
      enableSemanticEmbedding: features.enableSemanticEmbedding ?? true,
      enableQualityAssessment: features.enableQualityAssessment ?? true
    };
    return this;
  }

  withPerformanceSettings(options: Partial<{
    targetProcessingTime: number;
    enableMetrics: boolean;
    enableProfiling: boolean;
  }> = {}): ProcessingConfigBuilder {
    this.config.performance = {
      targetProcessingTime: options.targetProcessingTime || 2500, // 2.5 seconds
      enableMetrics: options.enableMetrics ?? true,
      enableProfiling: options.enableProfiling ?? false
    };
    return this;
  }

  build(): ProcessingEngineConfig {
    if (!this.config.provider) {
      throw new Error('Provider configuration is required');
    }

    // Apply defaults for missing configuration
    const defaultConfig: ProcessingEngineConfig = {
      provider: this.config.provider,
      processing: {
        maxConcurrentRequests: 5,
        defaultTimeout: 30000,
        retryAttempts: 3,
        retryDelay: 1000,
        batchSize: 10,
        ...this.config.processing
      },
      cache: {
        enabled: true,
        strategy: 'memory',
        ttl: 3600000,
        maxSize: 1000,
        ...this.config.cache
      },
      features: {
        enableTextExtraction: true,
        enableStructureAnalysis: true,
        enableRelationshipDetection: true,
        enableSemanticEmbedding: true,
        enableQualityAssessment: true,
        ...this.config.features
      },
      performance: {
        targetProcessingTime: 2500,
        enableMetrics: true,
        enableProfiling: false,
        ...this.config.performance
      }
    };

    return defaultConfig;
  }
}

// Re-export all types for external use
export * from './types.js';

// Enhanced interfaces for this manager
interface ProcessVisualAssetOptions extends VisionRequestOptions {
  analysisType?: VisualAnalysisType;
  priority?: ProcessingPriority;
  bypassCache?: boolean;
}

interface BatchProcessingOptions extends VisionRequestOptions {
  bypassCache?: boolean;
}

interface EnhancedProcessingResult extends ProcessingResult {
  classification?: any;
  optimizationApplied: boolean;
  processingHints?: any;
}

interface ProcessingManagerStatus {
  isInitialized: boolean;
  isHealthy: boolean;
  engineStatus: any;
  config: {
    provider: string;
    cacheStrategy: string;
    maxConcurrentRequests: number;
    featuresEnabled: any;
  };
}