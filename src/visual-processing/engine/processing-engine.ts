/**
 * Visual Processing Engine
 * Core engine for coordinating multimodal LLM processing with caching and error handling
 */

import { EventEmitter } from 'events';
import pQueue from 'p-queue';
import pRetry from 'p-retry';

import {
  ProcessingEngineConfig,
  VisionProvider,
  VisionCache,
  ProcessingRequest,
  ProcessingResult,
  VisualAsset,
  VisualAnalysisType,
  VisionRequestOptions,
  ProcessingStatus,
  ProcessingPriority,
  EngineMetrics,
  ProcessingError
} from '../types.js';

export class VisualProcessingEngine extends EventEmitter {
  private processingQueue: pQueue;
  private activeRequests = new Map<string, ProcessingRequest>();
  private metrics: EngineMetrics;

  constructor(
    private visionProvider: VisionProvider,
    private cache: VisionCache,
    private config: ProcessingEngineConfig
  ) {
    super();

    // Initialize processing queue with concurrency limits
    this.processingQueue = new pQueue({
      concurrency: config.processing.maxConcurrentRequests,
      timeout: config.processing.defaultTimeout,
      throwOnTimeout: true
    });

    // Initialize metrics
    this.metrics = {
      requests: {
        total: 0,
        successful: 0,
        failed: 0,
        averageTime: 0
      },
      cache: { hits: 0, misses: 0, hitRate: 0, size: 0, memoryUsage: 0 },
      performance: {
        p95ProcessingTime: 0,
        p99ProcessingTime: 0,
        throughputPerSecond: 0
      },
      errors: {
        byType: {},
        rateLimitHits: 0,
        timeouts: 0
      }
    };

    // Set up event listeners for debugging
    this.setupEventHandlers();
  }

  /**
   * Process a visual asset with optional priority and custom options
   */
  async processAsset(
    asset: VisualAsset,
    analysisType: VisualAnalysisType,
    options: ProcessAssetOptions = {}
  ): Promise<ProcessingResult> {
    // Check cache first if enabled
    if (this.config.cache.enabled) {
      const cached = await this.cache.get(asset.id);
      if (cached && !options.bypassCache) {
        return {
          requestId: `cached_${asset.id}`,
          analysis: cached,
          metrics: {
            processingTime: 0,
            apiLatency: 0,
            tokensUsed: 0,
            retries: 0,
            cacheHit: true
          }
        };
      }
    }

    // Create processing request
    const request = this.createProcessingRequest(asset, analysisType, options);

    // Add to active requests tracking
    this.activeRequests.set(request.id, request);

    // Update metrics
    this.metrics.requests.total++;

    try {
      // Queue the processing task
      const result = await this.processingQueue.add(
        () => this.executeProcessing(request),
        {
          priority: this.getPriorityWeight(request.priority)
        }
      );

      this.metrics.requests.successful++;
      return result;

    } catch (error) {
      this.metrics.requests.failed++;
      this.handleProcessingError(error as Error, request);

      return {
        requestId: request.id,
        error: this.createProcessingError(error as Error),
        metrics: {
          processingTime: Date.now() - request.createdAt.getTime(),
          apiLatency: 0,
          tokensUsed: 0,
          retries: request.retryCount,
          cacheHit: false
        }
      };

    } finally {
      this.activeRequests.delete(request.id);
    }
  }

  /**
   * Batch process multiple assets concurrently
   */
  async batchProcessAssets(
    assets: Array<{
      asset: VisualAsset;
      analysisType: VisualAnalysisType;
      options?: ProcessAssetOptions;
    }>
  ): Promise<ProcessingResult[]> {
    const batchId = `batch_${Date.now()}_${Math.random().toString(36).slice(2)}`;

    this.emit('batchStart', { batchId, assetCount: assets.length });

    try {
      // Process assets in chunks to respect rate limits
      const chunkSize = this.config.processing.batchSize;
      const results: ProcessingResult[] = [];

      for (let i = 0; i < assets.length; i += chunkSize) {
        const chunk = assets.slice(i, i + chunkSize);

        const chunkResults = await Promise.allSettled(
          chunk.map(({ asset, analysisType, options }) =>
            this.processAsset(asset, analysisType, options)
          )
        );

        // Convert settled results to ProcessingResult array
        for (const settled of chunkResults) {
          if (settled.status === 'fulfilled') {
            results.push(settled.value);
          } else {
            results.push({
              requestId: `failed_${Date.now()}`,
              error: this.createProcessingError(settled.reason),
              metrics: {
                processingTime: 0,
                apiLatency: 0,
                tokensUsed: 0,
                retries: 0,
                cacheHit: false
              }
            });
          }
        }

        // Rate limiting delay between chunks
        if (i + chunkSize < assets.length) {
          await this.delay(1000);
        }
      }

      this.emit('batchComplete', { batchId, results: results.length });
      return results;

    } catch (error) {
      this.emit('batchError', { batchId, error });
      throw error;
    }
  }

  /**
   * Get current engine status and metrics
   */
  getStatus(): EngineStatus {
    return {
      isHealthy: this.processingQueue.size < this.config.processing.maxConcurrentRequests,
      activeRequests: this.activeRequests.size,
      queuedRequests: this.processingQueue.size,
      isPaused: this.processingQueue.isPaused,
      metrics: this.getMetrics(),
      config: {
        maxConcurrentRequests: this.config.processing.maxConcurrentRequests,
        cacheEnabled: this.config.cache.enabled,
        providerName: this.visionProvider.name
      }
    };
  }

  /**
   * Get comprehensive metrics
   */
  getMetrics(): EngineMetrics {
    // Update cache metrics
    this.metrics.cache = this.cache.getMetrics();

    // Update average processing time
    if (this.metrics.requests.successful > 0) {
      // This would be calculated from stored processing times in production
      this.metrics.requests.averageTime = this.calculateAverageProcessingTime();
    }

    return { ...this.metrics };
  }

  /**
   * Health check for the engine
   */
  async healthCheck(): Promise<HealthCheckResult> {
    const checks: Record<string, boolean> = {};

    try {
      // Check vision provider availability
      checks.visionProvider = await this.visionProvider.isAvailable();

      // Check cache functionality
      if (this.config.cache.enabled) {
        try {
          const testKey = 'health_check';
          const testData: any = { test: true, timestamp: Date.now() };
          await this.cache.set(testKey, testData as any, 1000);
          const retrieved = await this.cache.get(testKey);
          checks.cache = retrieved !== null;
          await this.cache.invalidate(testKey);
        } catch {
          checks.cache = false;
        }
      } else {
        checks.cache = true; // N/A when disabled
      }

      // Check queue health
      checks.processingQueue = !this.processingQueue.isPaused &&
        this.processingQueue.size < this.config.processing.maxConcurrentRequests * 2;

      const isHealthy = Object.values(checks).every(Boolean);

      return {
        healthy: isHealthy,
        checks,
        timestamp: new Date(),
        uptime: process.uptime()
      };

    } catch (error) {
      return {
        healthy: false,
        checks,
        error: (error as Error).message,
        timestamp: new Date(),
        uptime: process.uptime()
      };
    }
  }

  /**
   * Pause processing (emergency brake)
   */
  pause(): void {
    this.processingQueue.pause();
    this.emit('enginePaused');
  }

  /**
   * Resume processing
   */
  resume(): void {
    this.processingQueue.start();
    this.emit('engineResumed');
  }

  /**
   * Graceful shutdown
   */
  async shutdown(): Promise<void> {
    this.emit('engineShutdown');

    // Pause new requests
    this.processingQueue.pause();

    // Wait for active requests to complete
    await this.processingQueue.onIdle();

    // Clear cache if needed
    if (this.config.cache.enabled) {
      await this.cache.clear();
    }

    this.emit('engineShutdownComplete');
  }

  // Private helper methods

  private createProcessingRequest(
    asset: VisualAsset,
    analysisType: VisualAnalysisType,
    options: ProcessAssetOptions
  ): ProcessingRequest {
    return {
      id: `req_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      asset,
      analysisType,
      priority: options.priority || 'normal',
      options: {
        maxTokens: options.maxTokens || this.config.provider.timeout,
        temperature: options.temperature || 0.1,
        extractText: options.extractText ?? this.config.features.enableTextExtraction,
        analyzeStructure: options.analyzeStructure ?? this.config.features.enableStructureAnalysis,
        identifyRelationships: options.identifyRelationships ?? this.config.features.enableRelationshipDetection,
        generateSummary: options.generateSummary ?? true,
        ...options.customOptions
      },
      createdAt: new Date(),
      status: 'pending',
      retryCount: 0,
      maxRetries: this.config.processing.retryAttempts
    };
  }

  private async executeProcessing(request: ProcessingRequest): Promise<ProcessingResult> {
    const startTime = Date.now();

    try {
      request.status = 'processing';

      // Execute with retry logic
      const analysis = await pRetry(
        async () => {
          const visionRequest = {
            asset: request.asset,
            analysisType: request.analysisType,
            options: request.options
          };

          return await this.visionProvider.analyze(visionRequest);
        },
        {
          retries: request.maxRetries,
          factor: 2,
          minTimeout: this.config.processing.retryDelay,
          onFailedAttempt: (error) => {
            request.retryCount++;
            this.emit('processingRetry', { requestId: request.id, attempt: request.retryCount });
          }
        }
      );

      // Cache the result if enabled
      if (this.config.cache.enabled && analysis) {
        await this.cache.set(
          request.asset.id,
          analysis,
          this.config.cache.ttl
        );
      }

      request.status = 'completed';

      const processingTime = Date.now() - startTime;

      this.emit('processingComplete', {
        requestId: request.id,
        processingTime,
        tokensUsed: analysis.semanticEmbedding?.length || 0
      });

      return {
        requestId: request.id,
        analysis,
        metrics: {
          processingTime,
          apiLatency: analysis.processingTime,
          tokensUsed: analysis.semanticEmbedding?.length || 0,
          retries: request.retryCount,
          cacheHit: false
        }
      };

    } catch (error) {
      request.status = 'failed';
      throw error;
    }
  }

  private getPriorityWeight(priority: ProcessingPriority): number {
    const weights = {
      critical: 10,
      high: 5,
      normal: 0,
      low: -5
    };
    return weights[priority];
  }

  private handleProcessingError(error: Error, request: ProcessingRequest): void {
    const errorType = this.categorizeError(error);

    if (!this.metrics.errors.byType[errorType]) {
      this.metrics.errors.byType[errorType] = 0;
    }
    this.metrics.errors.byType[errorType]++;

    // Track specific error types
    if (errorType === 'RATE_LIMIT') {
      this.metrics.errors.rateLimitHits++;
    } else if (errorType === 'TIMEOUT') {
      this.metrics.errors.timeouts++;
    }

    this.emit('processingError', {
      requestId: request.id,
      error: errorType,
      message: error.message
    });
  }

  private categorizeError(error: Error): string {
    if (error.message.includes('rate limit')) {
      return 'RATE_LIMIT';
    } else if (error.message.includes('timeout')) {
      return 'TIMEOUT';
    } else if (error.message.includes('network')) {
      return 'NETWORK';
    } else if (error.message.includes('invalid')) {
      return 'INVALID_INPUT';
    }
    return 'UNKNOWN';
  }

  private createProcessingError(error: Error): ProcessingError {
    return {
      code: this.categorizeError(error),
      message: error.message,
      details: { stack: error.stack },
      retryable: !error.message.includes('invalid')
    };
  }

  private calculateAverageProcessingTime(): number {
    // In production, this would use stored timing data
    // For now, return a reasonable default
    return 2500; // 2.5 seconds
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private setupEventHandlers(): void {
    this.on('processingComplete', ({ requestId, processingTime }) => {
      if (this.config.performance.enableProfiling) {
        console.log(`[ProcessingEngine] Request ${requestId} completed in ${processingTime}ms`);
      }
    });

    this.on('processingError', ({ requestId, error, message }) => {
      console.error(`[ProcessingEngine] Request ${requestId} failed: ${error} - ${message}`);
    });

    this.on('processingRetry', ({ requestId, attempt }) => {
      console.warn(`[ProcessingEngine] Request ${requestId} retry attempt ${attempt}`);
    });
  }
}

// Supporting interfaces and types

interface ProcessAssetOptions extends VisionRequestOptions {
  priority?: ProcessingPriority;
  bypassCache?: boolean;
  customOptions?: Record<string, any>;
}

interface EngineStatus {
  isHealthy: boolean;
  activeRequests: number;
  queuedRequests: number;
  isPaused: boolean;
  metrics: EngineMetrics;
  config: {
    maxConcurrentRequests: number;
    cacheEnabled: boolean;
    providerName: string;
  };
}

interface HealthCheckResult {
  healthy: boolean;
  checks: Record<string, boolean>;
  error?: string;
  timestamp: Date;
  uptime: number;
}