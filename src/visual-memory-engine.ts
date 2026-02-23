/**
 * Visual Memory Engine - Main Integration Module
 * Coordinates AgentDB integration, vector storage, semantic search, and memory optimization
 */

import { EventEmitter } from 'events';
import { AgentDBIntegration, VisualContext, SearchQuery, SearchResult } from './agentdb-integration';
import { VectorStorage, VectorStorageConfig, VectorRecord } from './vector-storage';
import { SemanticSearchEngine, SearchConfig } from './semantic-search';
import { MemoryOptimizer, MemoryConfig } from './memory-optimization';

export interface VisualMemoryConfig {
  agentDB: {
    namespace: string;
    maxConnections: number;
    enablePersistence: boolean;
  };
  vectorStorage: Partial<VectorStorageConfig>;
  search: Partial<SearchConfig>;
  memory: Partial<MemoryConfig>;
  performance: {
    targetSearchLatency: number;
    maxMemoryUsage: number;
    enableOptimization: boolean;
  };
}

export interface EngineStats {
  contexts: {
    total: number;
    compressed: number;
    persistent: number;
  };
  search: {
    totalQueries: number;
    avgLatency: number;
    cacheHitRate: number;
  };
  memory: {
    utilization: number;
    fragmentation: number;
    compressionRatio: number;
  };
  performance: {
    throughput: number;
    errors: number;
    uptime: number;
  };
}

export interface ContextLink {
  sourceId: string;
  targetId: string;
  relationshipType: 'similar' | 'sequence' | 'contains' | 'references';
  strength: number;
  metadata?: Record<string, any>;
}

/**
 * High-performance visual memory engine with AgentDB integration
 * Provides unified interface for semantic visual context storage and retrieval
 */
export class VisualMemoryEngine extends EventEmitter {
  private config: VisualMemoryConfig;
  private agentDB: AgentDBIntegration;
  private vectorStorage: VectorStorage;
  private searchEngine: SemanticSearchEngine;
  private memoryOptimizer: MemoryOptimizer;
  private contextLinks: Map<string, ContextLink[]> = new Map();
  private performanceMetrics = {
    startTime: Date.now(),
    totalOperations: 0,
    totalErrors: 0,
    searchLatencies: [] as number[]
  };
  private isInitialized = false;

  constructor(config: Partial<VisualMemoryConfig> = {}) {
    super();

    this.config = {
      agentDB: {
        namespace: 'visual-contexts',
        maxConnections: 10,
        enablePersistence: true,
        ...config.agentDB
      },
      vectorStorage: {
        dimensions: 768,
        metric: 'cosine',
        hnswM: 16,
        hnswEfConstruction: 200,
        hnswEfSearch: 100,
        enableCompression: true,
        ...config.vectorStorage
      },
      search: {
        defaultThreshold: 0.7,
        maxResults: 50,
        enableFuzzyMatching: true,
        boostRecentResults: true,
        ...config.search
      },
      memory: {
        maxMemoryUsage: 100 * 1024 * 1024, // 100MB
        compressionThreshold: 0.8,
        evictionPolicy: 'adaptive',
        ...config.memory
      },
      performance: {
        targetSearchLatency: 100, // 100ms
        maxMemoryUsage: 200 * 1024 * 1024, // 200MB
        enableOptimization: true,
        ...config.performance
      }
    };

    this.initializeComponents();
  }

  /**
   * Initialize all engine components
   */
  async initialize(): Promise<void> {
    try {
      // Initialize AgentDB integration
      await this.agentDB.initialize();

      // Setup event listeners for coordination
      this.setupEventListeners();

      this.isInitialized = true;
      this.emit('initialized', { config: this.config });

      console.log('Visual Memory Engine initialized successfully');

    } catch (error) {
      this.emit('error', new Error(`Engine initialization failed: ${error.message}`));
      throw error;
    }
  }

  /**
   * Store visual context with semantic embedding
   */
  async storeContext(
    contextData: Omit<VisualContext, 'id' | 'version'>,
    embeddings?: Float32Array
  ): Promise<string> {
    this.ensureInitialized();
    const startTime = performance.now();

    try {
      // Store in AgentDB
      const contextId = await this.agentDB.storeContext(contextData);

      // Store vector if provided
      if (embeddings) {
        const vectorRecord: VectorRecord = {
          id: contextId,
          vector: embeddings,
          metadata: {
            contextType: contextData.type,
            timestamp: contextData.metadata.timestamp,
            confidence: contextData.metadata.confidence,
            source: contextData.metadata.source
          }
        };

        await this.vectorStorage.addVector(vectorRecord);

        // Register with memory optimizer
        this.memoryOptimizer.registerObject(
          contextId,
          embeddings.byteLength + JSON.stringify(contextData).length,
          embeddings.buffer,
          true // Persistent
        );
      }

      // Auto-link similar contexts
      if (embeddings && this.config.performance.enableOptimization) {
        await this.createAutoLinks(contextId, embeddings);
      }

      const duration = performance.now() - startTime;
      this.updatePerformanceMetrics('store', duration);

      this.emit('contextStored', { contextId, duration });

      return contextId;

    } catch (error) {
      this.updatePerformanceMetrics('store', performance.now() - startTime, true);
      this.emit('error', new Error(`Context storage failed: ${error.message}`));
      throw error;
    }
  }

  /**
   * Search visual contexts with advanced semantic matching
   */
  async searchContexts(query: SearchQuery): Promise<SearchResult[]> {
    this.ensureInitialized();
    const startTime = performance.now();

    try {
      // Use semantic search engine for comprehensive results
      const results = await this.searchEngine.search(query);

      // Enhance results with linked contexts if requested
      const enhancedResults = await this.enhanceWithLinks(results);

      const duration = performance.now() - startTime;
      this.updatePerformanceMetrics('search', duration);

      // Check if we're meeting performance targets
      if (duration > this.config.performance.targetSearchLatency) {
        this.emit('performanceWarning', {
          operation: 'search',
          duration,
          target: this.config.performance.targetSearchLatency
        });

        if (this.config.performance.enableOptimization) {
          this.triggerOptimization();
        }
      }

      this.emit('searchCompleted', { resultCount: enhancedResults.length, duration });

      return enhancedResults;

    } catch (error) {
      this.updatePerformanceMetrics('search', performance.now() - startTime, true);
      this.emit('error', new Error(`Context search failed: ${error.message}`));
      throw error;
    }
  }

  /**
   * Retrieve context with full relationship graph
   */
  async getContext(contextId: string, includeLinks: boolean = true): Promise<VisualContext | null> {
    this.ensureInitialized();

    try {
      // Record access for memory optimization
      this.memoryOptimizer.recordAccess(contextId);

      // Retrieve from AgentDB
      const context = await this.agentDB.retrieveContext(contextId, includeLinks);

      if (!context) return null;

      // Add link information
      if (includeLinks) {
        const links = this.contextLinks.get(contextId) || [];
        (context as any).relationships = links;
      }

      this.emit('contextRetrieved', { contextId, hasLinks: includeLinks });

      return context;

    } catch (error) {
      this.emit('error', new Error(`Context retrieval failed: ${error.message}`));
      throw error;
    }
  }

  /**
   * Find visually similar contexts
   */
  async findSimilar(
    contextId: string,
    maxResults: number = 10,
    threshold: number = 0.7
  ): Promise<SearchResult[]> {
    this.ensureInitialized();

    try {
      // Get the source context's embedding
      const vectorRecord = this.vectorStorage.getVector(contextId);
      if (!vectorRecord) {
        throw new Error(`Vector not found for context ${contextId}`);
      }

      // Search for similar vectors
      return await this.searchEngine.search({
        embedding: vectorRecord.vector,
        maxResults,
        similarityThreshold: threshold
      });

    } catch (error) {
      this.emit('error', new Error(`Similarity search failed: ${error.message}`));
      throw error;
    }
  }

  /**
   * Create explicit link between contexts
   */
  async linkContexts(
    sourceId: string,
    targetId: string,
    relationshipType: ContextLink['relationshipType'],
    strength: number = 0.8,
    metadata?: Record<string, any>
  ): Promise<void> {
    this.ensureInitialized();

    try {
      const link: ContextLink = {
        sourceId,
        targetId,
        relationshipType,
        strength,
        metadata
      };

      // Add bidirectional links
      const sourceLinks = this.contextLinks.get(sourceId) || [];
      const targetLinks = this.contextLinks.get(targetId) || [];

      sourceLinks.push(link);
      targetLinks.push({ ...link, sourceId: targetId, targetId: sourceId });

      this.contextLinks.set(sourceId, sourceLinks);
      this.contextLinks.set(targetId, targetLinks);

      this.emit('contextsLinked', { sourceId, targetId, relationshipType });

    } catch (error) {
      this.emit('error', new Error(`Context linking failed: ${error.message}`));
      throw error;
    }
  }

  /**
   * Batch operations for improved performance
   */
  async batchStore(
    contexts: Array<{
      data: Omit<VisualContext, 'id' | 'version'>;
      embedding?: Float32Array;
    }>
  ): Promise<string[]> {
    this.ensureInitialized();
    const startTime = performance.now();

    try {
      const contextIds = await Promise.all(
        contexts.map(({ data, embedding }) =>
          this.storeContext(data, embedding)
        )
      );

      const duration = performance.now() - startTime;
      this.emit('batchStoreCompleted', { count: contexts.length, duration });

      return contextIds;

    } catch (error) {
      this.emit('error', new Error(`Batch store failed: ${error.message}`));
      throw error;
    }
  }

  /**
   * Get comprehensive engine statistics
   */
  getEngineStats(): EngineStats {
    const agentDBStats = this.agentDB.getStorageStats();
    const vectorStats = this.vectorStorage.getStats();
    const searchStats = this.searchEngine.getSearchMetrics();
    const memoryStats = this.memoryOptimizer.getMemoryStats();

    return {
      contexts: {
        total: agentDBStats.totalContexts,
        compressed: memoryStats.compressedObjects,
        persistent: agentDBStats.totalContexts // All contexts are persistent in AgentDB
      },
      search: {
        totalQueries: searchStats.totalQueries,
        avgLatency: searchStats.avgResponseTime,
        cacheHitRate: searchStats.cacheHitRate
      },
      memory: {
        utilization: (memoryStats.totalAllocated / this.config.memory.maxMemoryUsage!) * 100,
        fragmentation: memoryStats.memoryFragmentation,
        compressionRatio: memoryStats.compressionRatio
      },
      performance: {
        throughput: this.calculateThroughput(),
        errors: this.performanceMetrics.totalErrors,
        uptime: Date.now() - this.performanceMetrics.startTime
      }
    };
  }

  /**
   * Optimize engine performance
   */
  async optimize(): Promise<{
    memoryOptimization: any;
    vectorOptimization: boolean;
    searchOptimization: boolean;
  }> {
    this.ensureInitialized();

    try {
      const [memoryResult, vectorResult, searchResult] = await Promise.all([
        this.memoryOptimizer.optimizeMemory(),
        this.vectorStorage.optimizeIndex(),
        this.optimizeSearchCache()
      ]);

      this.emit('optimizationCompleted', {
        memory: memoryResult,
        vectorOptimized: true,
        searchOptimized: searchResult
      });

      return {
        memoryOptimization: memoryResult,
        vectorOptimization: true,
        searchOptimization: searchResult
      };

    } catch (error) {
      this.emit('error', new Error(`Optimization failed: ${error.message}`));
      throw error;
    }
  }

  /**
   * Export engine data for backup/migration
   */
  async exportData(): Promise<{
    contexts: any;
    vectors: any;
    links: any;
    config: VisualMemoryConfig;
  }> {
    return {
      contexts: {}, // Would export from AgentDB
      vectors: this.vectorStorage.exportIndex(),
      links: Object.fromEntries(this.contextLinks),
      config: this.config
    };
  }

  /**
   * Cleanup and dispose resources
   */
  async dispose(): Promise<void> {
    this.memoryOptimizer.dispose();
    this.searchEngine.clearCache();
    this.contextLinks.clear();
    this.performanceMetrics.totalOperations = 0;
    this.isInitialized = false;

    this.emit('disposed');
  }

  // Private methods

  private initializeComponents(): void {
    // Initialize AgentDB with configuration
    this.agentDB = new AgentDBIntegration({
      namespace: this.config.agentDB.namespace,
      maxConnections: this.config.agentDB.maxConnections,
      enablePersistence: this.config.agentDB.enablePersistence,
      vectorDimensions: this.config.vectorStorage.dimensions
    });

    // Initialize vector storage
    this.vectorStorage = new VectorStorage(this.config.vectorStorage);

    // Initialize search engine
    this.searchEngine = new SemanticSearchEngine(this.vectorStorage, this.config.search);

    // Initialize memory optimizer
    this.memoryOptimizer = new MemoryOptimizer(this.config.memory);
  }

  private setupEventListeners(): void {
    // AgentDB events
    this.agentDB.on('error', (error) => this.emit('error', error));
    this.agentDB.on('contextStored', (data) => this.emit('agentDBContextStored', data));

    // Memory optimization events
    this.memoryOptimizer.on?.('memoryWarning', (data: any) => {
      this.emit('memoryWarning', data);
      if (this.config.performance.enableOptimization) {
        this.triggerOptimization();
      }
    });

    // Search performance events
    this.searchEngine.on?.('performanceWarning', (data: any) => {
      this.emit('searchPerformanceWarning', data);
    });
  }

  private async createAutoLinks(contextId: string, embedding: Float32Array): Promise<void> {
    try {
      // Find similar contexts for auto-linking
      const similar = await this.vectorStorage.searchSimilar(embedding, 5, 0.85);

      for (const result of similar) {
        if (result.id !== contextId && result.similarity > 0.9) {
          await this.linkContexts(
            contextId,
            result.id,
            'similar',
            result.similarity,
            { autoGenerated: true }
          );
        }
      }
    } catch (error) {
      // Auto-linking failures should not fail the main operation
      console.warn(`Auto-linking failed for context ${contextId}:`, error);
    }
  }

  private async enhanceWithLinks(results: SearchResult[]): Promise<SearchResult[]> {
    return Promise.all(
      results.map(async (result) => {
        const links = this.contextLinks.get(result.context.id) || [];
        const linkedContexts = await Promise.all(
          links.slice(0, 3).map(link => // Limit to top 3 links for performance
            this.agentDB.retrieveContext(link.targetId, false)
          )
        );

        return {
          ...result,
          context: {
            ...result.context,
            linkedContexts: linkedContexts.filter(Boolean).map(ctx => ctx!.id)
          }
        };
      })
    );
  }

  private updatePerformanceMetrics(operation: string, duration: number, error: boolean = false): void {
    this.performanceMetrics.totalOperations++;

    if (error) {
      this.performanceMetrics.totalErrors++;
    }

    if (operation === 'search') {
      this.performanceMetrics.searchLatencies.push(duration);
      // Keep only recent latencies for moving average
      if (this.performanceMetrics.searchLatencies.length > 100) {
        this.performanceMetrics.searchLatencies.shift();
      }
    }
  }

  private calculateThroughput(): number {
    const uptime = Date.now() - this.performanceMetrics.startTime;
    return this.performanceMetrics.totalOperations / (uptime / 1000); // Operations per second
  }

  private async triggerOptimization(): Promise<void> {
    try {
      await this.optimize();
    } catch (error) {
      console.error('Auto-optimization failed:', error);
    }
  }

  private async optimizeSearchCache(): Promise<boolean> {
    try {
      this.searchEngine.clearCache();
      return true;
    } catch (error) {
      return false;
    }
  }

  private ensureInitialized(): void {
    if (!this.isInitialized) {
      throw new Error('Visual Memory Engine not initialized. Call initialize() first.');
    }
  }
}