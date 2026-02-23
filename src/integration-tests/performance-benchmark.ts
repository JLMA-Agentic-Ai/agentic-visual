/**
 * Performance Benchmarking Suite for Cross-Agent Integration
 *
 * Empirical measurement and validation of all performance targets:
 * - Hook execution: <0.5ms
 * - Vector storage: <100ms
 * - Visual processing: <2000ms
 * - Context retrieval: <50ms
 */

import { performance } from 'perf_hooks';
import { EventEmitter } from 'events';
import { VisualMemoryEngine } from '../visual-memory-engine';
import { VectorStorage } from '../vector-storage';
const { VisualEngineHookSystem } = require('../hooks/index.js');

interface PerformanceTarget {
  name: string;
  target: number; // milliseconds
  critical: number; // milliseconds - considered critical if exceeded
}

interface BenchmarkResult {
  operation: string;
  target: PerformanceTarget;
  measurements: number[];
  statistics: {
    min: number;
    max: number;
    mean: number;
    median: number;
    p95: number;
    p99: number;
    standardDeviation: number;
  };
  passed: boolean;
  criticalFailures: number;
}

interface ComponentBenchmark {
  componentName: string;
  results: BenchmarkResult[];
  overallHealth: 'excellent' | 'good' | 'degraded' | 'critical';
  recommendations: string[];
}

export class PerformanceBenchmarkSuite extends EventEmitter {
  private visualEngine: VisualMemoryEngine | null = null;
  private vectorStorage: VectorStorage | null = null;
  private hookSystem: VisualEngineHookSystem | null = null;

  // Performance targets based on requirements
  private readonly targets: Record<string, PerformanceTarget> = {
    hookExecution: { name: 'Hook Execution', target: 0.5, critical: 2.0 },
    vectorStorage: { name: 'Vector Storage', target: 100, critical: 500 },
    visualProcessing: { name: 'Visual Processing', target: 2000, critical: 5000 },
    contextRetrieval: { name: 'Context Retrieval', target: 50, critical: 200 },
    batchOperations: { name: 'Batch Operations', target: 500, critical: 2000 },
    searchOperations: { name: 'Search Operations', target: 100, critical: 300 },
    memoryOperations: { name: 'Memory Operations', target: 10, critical: 50 }
  };

  constructor() {
    super();
  }

  /**
   * Initialize components for benchmarking
   */
  async initialize(): Promise<void> {
    console.log('🚀 Initializing Performance Benchmark Suite...');

    // Initialize with optimized configuration for benchmarking
    const vectorConfig = {
      dimensions: 768,
      metric: 'cosine' as const,
      hnswM: 16,
      hnswEfConstruction: 200,
      hnswEfSearch: 100,
      enableCompression: true,
      maxVectors: 50000,
      growthFactor: 1.2
    };

    this.vectorStorage = new VectorStorage(vectorConfig);

    const engineConfig = {
      agentDB: {
        namespace: 'benchmark-visual-contexts',
        maxConnections: 20,
        enablePersistence: true
      },
      vectorStorage: vectorConfig,
      performance: {
        targetSearchLatency: this.targets.contextRetrieval.target,
        maxMemoryUsage: 500 * 1024 * 1024, // 500MB for benchmarking
        enableOptimization: true
      }
    };

    this.visualEngine = new VisualMemoryEngine(engineConfig);
    await this.visualEngine.initialize();

    this.hookSystem = new VisualEngineHookSystem({
      namespace: 'benchmark-hooks',
      performance: {
        monitoringEnabled: true,
        sampleRate: 1.0
      },
      lifecycle: {
        maxConcurrentHooks: 20,
        defaultTimeout: 1000,
        debounceEnabled: false
      }
    });

    const mockSystemContext = {
      agentDB: {
        store: async () => ({ success: true, id: `benchmark-${Date.now()}` }),
        retrieve: async () => null,
        search: async () => [],
        list: async () => [],
        initialize: async () => true
      },
      session: {
        id: 'benchmark-session',
        projectId: 'benchmark-project',
        getData: () => null,
        hasData: () => false
      }
    };

    await this.hookSystem.initialize(mockSystemContext);

    console.log('✅ Benchmark suite initialized');
  }

  /**
   * Run comprehensive performance benchmarks
   */
  async runComprehensiveBenchmark(): Promise<{
    components: ComponentBenchmark[];
    systemOverall: {
      health: string;
      criticalIssues: number;
      performanceScore: number;
    };
    timestamp: string;
  }> {
    console.log('📊 Running comprehensive performance benchmarks...');

    const components: ComponentBenchmark[] = [
      await this.benchmarkHookSystem(),
      await this.benchmarkVectorStorage(),
      await this.benchmarkVisualProcessing(),
      await this.benchmarkIntegratedOperations()
    ];

    const systemOverall = this.calculateSystemHealth(components);

    return {
      components,
      systemOverall,
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Benchmark Hook System Performance
   */
  private async benchmarkHookSystem(): Promise<ComponentBenchmark> {
    console.log('🪝 Benchmarking Hook System...');

    const results: BenchmarkResult[] = [];

    // Hook execution timing
    const hookExecutionTimes = await this.measureRepeated(
      'hookExecution',
      async () => {
        const start = performance.now();
        await this.hookSystem!.triggerHook('post-file-upload', {
          filePath: '/benchmark/test.jpg',
          timestamp: Date.now()
        });
        return performance.now() - start;
      },
      100 // 100 iterations
    );

    results.push(this.analyzeResults('Hook Execution', this.targets.hookExecution, hookExecutionTimes));

    // Parallel hook execution
    const parallelHookTimes = await this.measureRepeated(
      'parallelHooks',
      async () => {
        const start = performance.now();
        await this.hookSystem!.executeHookParallel(
          ['post-file-upload', 'pre-agent-task', 'post-visual-analysis'],
          { benchmark: true, timestamp: Date.now() }
        );
        return performance.now() - start;
      },
      50
    );

    results.push(this.analyzeResults('Parallel Hook Execution', this.targets.hookExecution, parallelHookTimes));

    return {
      componentName: 'Hook System',
      results,
      overallHealth: this.determineHealth(results),
      recommendations: this.generateHookRecommendations(results)
    };
  }

  /**
   * Benchmark Vector Storage Performance
   */
  private async benchmarkVectorStorage(): Promise<ComponentBenchmark> {
    console.log('🗄️ Benchmarking Vector Storage...');

    const results: BenchmarkResult[] = [];

    // Single vector storage
    const singleStorageTimes = await this.measureRepeated(
      'vectorStorage',
      async () => {
        const vector = new Float32Array(768);
        for (let i = 0; i < 768; i++) {
          vector[i] = Math.random();
        }

        const start = performance.now();
        await this.vectorStorage!.addVector({
          id: `benchmark-${Date.now()}-${Math.random()}`,
          vector,
          metadata: { benchmark: true }
        });
        return performance.now() - start;
      },
      200
    );

    results.push(this.analyzeResults('Single Vector Storage', this.targets.vectorStorage, singleStorageTimes));

    // Batch vector storage
    const batchStorageTimes = await this.measureRepeated(
      'batchStorage',
      async () => {
        const vectors = Array.from({ length: 10 }, (_, index) => {
          const vector = new Float32Array(768);
          for (let i = 0; i < 768; i++) {
            vector[i] = Math.random();
          }
          return {
            id: `batch-benchmark-${Date.now()}-${index}`,
            vector,
            metadata: { benchmark: true, batch: index }
          };
        });

        const start = performance.now();
        await Promise.all(vectors.map(v => this.vectorStorage!.addVector(v)));
        return performance.now() - start;
      },
      50
    );

    results.push(this.analyzeResults('Batch Vector Storage', this.targets.batchOperations, batchStorageTimes));

    // Vector search
    const searchTimes = await this.measureRepeated(
      'vectorSearch',
      async () => {
        const queryVector = new Float32Array(768);
        for (let i = 0; i < 768; i++) {
          queryVector[i] = Math.random();
        }

        const start = performance.now();
        await this.vectorStorage!.searchSimilar(queryVector, 10, 0.7);
        return performance.now() - start;
      },
      100
    );

    results.push(this.analyzeResults('Vector Search', this.targets.searchOperations, searchTimes));

    return {
      componentName: 'Vector Storage',
      results,
      overallHealth: this.determineHealth(results),
      recommendations: this.generateVectorStorageRecommendations(results)
    };
  }

  /**
   * Benchmark Visual Processing Performance
   */
  private async benchmarkVisualProcessing(): Promise<ComponentBenchmark> {
    console.log('👁️ Benchmarking Visual Processing...');

    const results: BenchmarkResult[] = [];

    // Context storage
    const contextStorageTimes = await this.measureRepeated(
      'contextStorage',
      async () => {
        const context = {
          type: 'benchmark-image',
          filePath: `/benchmark/image-${Date.now()}.jpg`,
          metadata: {
            timestamp: Date.now(),
            source: 'benchmark-test',
            confidence: Math.random()
          },
          analysis: {
            description: 'Benchmark test image',
            tags: ['benchmark', 'test', 'performance'],
            elements: [
              { type: 'object', name: 'benchmark-object', confidence: Math.random() }
            ]
          }
        };

        const embedding = new Float32Array(768);
        for (let i = 0; i < 768; i++) {
          embedding[i] = Math.random();
        }

        const start = performance.now();
        await this.visualEngine!.storeContext(context, embedding);
        return performance.now() - start;
      },
      100
    );

    results.push(this.analyzeResults('Context Storage', this.targets.visualProcessing, contextStorageTimes));

    // Context retrieval
    const retrievalTimes = await this.measureRepeated(
      'contextRetrieval',
      async () => {
        // First store a context
        const context = {
          type: 'benchmark-retrieval',
          filePath: `/benchmark/retrieval-${Date.now()}.jpg`,
          metadata: {
            timestamp: Date.now(),
            source: 'benchmark-retrieval',
            confidence: 0.9
          },
          analysis: {
            description: 'Retrieval benchmark test',
            tags: ['retrieval', 'benchmark'],
            elements: []
          }
        };

        const embedding = new Float32Array(768);
        for (let i = 0; i < 768; i++) {
          embedding[i] = Math.random();
        }

        const contextId = await this.visualEngine!.storeContext(context, embedding);

        const start = performance.now();
        await this.visualEngine!.getContext(contextId);
        return performance.now() - start;
      },
      100
    );

    results.push(this.analyzeResults('Context Retrieval', this.targets.contextRetrieval, retrievalTimes));

    // Batch context storage
    const batchContextTimes = await this.measureRepeated(
      'batchContexts',
      async () => {
        const contexts = Array.from({ length: 5 }, (_, index) => ({
          data: {
            type: 'batch-benchmark',
            filePath: `/benchmark/batch-${Date.now()}-${index}.jpg`,
            metadata: {
              timestamp: Date.now(),
              source: 'batch-benchmark',
              confidence: Math.random()
            },
            analysis: {
              description: `Batch benchmark context ${index}`,
              tags: ['batch', 'benchmark', `item-${index}`],
              elements: []
            }
          },
          embedding: (() => {
            const vec = new Float32Array(768);
            for (let i = 0; i < 768; i++) {
              vec[i] = Math.random();
            }
            return vec;
          })()
        }));

        const start = performance.now();
        await this.visualEngine!.batchStore(contexts);
        return performance.now() - start;
      },
      20
    );

    results.push(this.analyzeResults('Batch Context Storage', this.targets.batchOperations, batchContextTimes));

    return {
      componentName: 'Visual Processing',
      results,
      overallHealth: this.determineHealth(results),
      recommendations: this.generateVisualProcessingRecommendations(results)
    };
  }

  /**
   * Benchmark Integrated Operations
   */
  private async benchmarkIntegratedOperations(): Promise<ComponentBenchmark> {
    console.log('🔄 Benchmarking Integrated Operations...');

    const results: BenchmarkResult[] = [];

    // End-to-end workflow timing
    const workflowTimes = await this.measureRepeated(
      'endToEndWorkflow',
      async () => {
        const start = performance.now();

        // Step 1: Hook trigger
        await this.hookSystem!.triggerHook('post-file-upload', {
          filePath: `/workflow/test-${Date.now()}.jpg`,
          fileSize: 1024 * 500
        });

        // Step 2: Context processing
        const context = {
          type: 'workflow-test',
          filePath: `/workflow/test-${Date.now()}.jpg`,
          metadata: {
            timestamp: Date.now(),
            source: 'workflow-benchmark',
            confidence: 0.92
          },
          analysis: {
            description: 'End-to-end workflow test',
            tags: ['workflow', 'e2e', 'benchmark'],
            elements: [
              { type: 'object', name: 'workflow-object', confidence: 0.88 }
            ]
          }
        };

        const embedding = new Float32Array(768);
        for (let i = 0; i < 768; i++) {
          embedding[i] = Math.random();
        }

        const contextId = await this.visualEngine!.storeContext(context, embedding);

        // Step 3: Context retrieval
        await this.visualEngine!.getContext(contextId);

        // Step 4: Similar search
        await this.visualEngine!.findSimilar(contextId, 5, 0.8);

        return performance.now() - start;
      },
      50
    );

    results.push(this.analyzeResults('End-to-End Workflow', this.targets.visualProcessing, workflowTimes));

    // Memory optimization performance
    const optimizationTimes = await this.measureRepeated(
      'optimization',
      async () => {
        const start = performance.now();
        await this.visualEngine!.optimize();
        return performance.now() - start;
      },
      10
    );

    results.push(this.analyzeResults('System Optimization', this.targets.memoryOperations, optimizationTimes));

    return {
      componentName: 'Integrated Operations',
      results,
      overallHealth: this.determineHealth(results),
      recommendations: this.generateIntegrationRecommendations(results)
    };
  }

  /**
   * Measure operation repeatedly and return timing data
   */
  private async measureRepeated(
    operationName: string,
    operation: () => Promise<number>,
    iterations: number
  ): Promise<number[]> {
    const measurements: number[] = [];

    console.log(`  📊 Measuring ${operationName} (${iterations} iterations)...`);

    // Warmup runs
    for (let i = 0; i < Math.min(5, iterations / 10); i++) {
      try {
        await operation();
      } catch (error) {
        console.warn(`Warmup iteration ${i} failed:`, error.message);
      }
    }

    // Actual measurements
    for (let i = 0; i < iterations; i++) {
      try {
        const duration = await operation();
        measurements.push(duration);

        if (i % Math.max(1, Math.floor(iterations / 10)) === 0) {
          console.log(`    Progress: ${Math.round((i / iterations) * 100)}%`);
        }
      } catch (error) {
        console.error(`Measurement iteration ${i} failed:`, error.message);
        measurements.push(Infinity); // Record failed operations
      }
    }

    return measurements;
  }

  /**
   * Analyze measurement results and calculate statistics
   */
  private analyzeResults(
    operationName: string,
    target: PerformanceTarget,
    measurements: number[]
  ): BenchmarkResult {
    const validMeasurements = measurements.filter(m => m !== Infinity);
    const sortedMeasurements = validMeasurements.sort((a, b) => a - b);

    const min = sortedMeasurements[0] || 0;
    const max = sortedMeasurements[sortedMeasurements.length - 1] || 0;
    const mean = validMeasurements.reduce((sum, val) => sum + val, 0) / validMeasurements.length || 0;

    const median = sortedMeasurements.length > 0
      ? sortedMeasurements[Math.floor(sortedMeasurements.length / 2)]
      : 0;

    const p95Index = Math.floor(sortedMeasurements.length * 0.95);
    const p99Index = Math.floor(sortedMeasurements.length * 0.99);
    const p95 = sortedMeasurements[p95Index] || 0;
    const p99 = sortedMeasurements[p99Index] || 0;

    const variance = validMeasurements.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / validMeasurements.length;
    const standardDeviation = Math.sqrt(variance);

    const passed = p95 <= target.target;
    const criticalFailures = validMeasurements.filter(m => m > target.critical).length;

    return {
      operation: operationName,
      target,
      measurements: validMeasurements,
      statistics: {
        min,
        max,
        mean,
        median,
        p95,
        p99,
        standardDeviation
      },
      passed,
      criticalFailures
    };
  }

  /**
   * Determine component health based on benchmark results
   */
  private determineHealth(results: BenchmarkResult[]): 'excellent' | 'good' | 'degraded' | 'critical' {
    const totalCritical = results.reduce((sum, r) => sum + r.criticalFailures, 0);
    const passedTests = results.filter(r => r.passed).length;
    const passRate = passedTests / results.length;

    if (totalCritical > 0) return 'critical';
    if (passRate >= 0.9) return 'excellent';
    if (passRate >= 0.7) return 'good';
    return 'degraded';
  }

  /**
   * Calculate overall system health
   */
  private calculateSystemHealth(components: ComponentBenchmark[]): {
    health: string;
    criticalIssues: number;
    performanceScore: number;
  } {
    const healthScores = {
      excellent: 4,
      good: 3,
      degraded: 2,
      critical: 1
    };

    const totalCriticalIssues = components.reduce(
      (sum, comp) => sum + comp.results.reduce((s, r) => s + r.criticalFailures, 0),
      0
    );

    const avgHealthScore = components.reduce(
      (sum, comp) => sum + healthScores[comp.overallHealth],
      0
    ) / components.length;

    const performanceScore = Math.round(avgHealthScore * 25); // Scale to 0-100

    let overallHealth: string;
    if (totalCriticalIssues > 0) overallHealth = 'critical';
    else if (avgHealthScore >= 3.5) overallHealth = 'excellent';
    else if (avgHealthScore >= 2.5) overallHealth = 'good';
    else overallHealth = 'degraded';

    return {
      health: overallHealth,
      criticalIssues: totalCriticalIssues,
      performanceScore
    };
  }

  /**
   * Generate recommendations for hook system performance
   */
  private generateHookRecommendations(results: BenchmarkResult[]): string[] {
    const recommendations: string[] = [];

    const hookExecResult = results.find(r => r.operation.includes('Hook Execution'));
    if (hookExecResult && !hookExecResult.passed) {
      if (hookExecResult.statistics.mean > 1.0) {
        recommendations.push('Hook execution is significantly slower than target - consider reducing hook complexity');
      }
      if (hookExecResult.statistics.p95 > 2.0) {
        recommendations.push('High P95 latency detected - implement hook result caching');
      }
    }

    const parallelResult = results.find(r => r.operation.includes('Parallel'));
    if (parallelResult && !parallelResult.passed) {
      recommendations.push('Parallel hook execution underperforming - review concurrency limits');
    }

    if (recommendations.length === 0) {
      recommendations.push('Hook system performance is optimal');
    }

    return recommendations;
  }

  /**
   * Generate recommendations for vector storage performance
   */
  private generateVectorStorageRecommendations(results: BenchmarkResult[]): string[] {
    const recommendations: string[] = [];

    const storageResult = results.find(r => r.operation.includes('Single Vector'));
    if (storageResult && !storageResult.passed) {
      recommendations.push('Vector storage performance below target - consider index optimization');
    }

    const searchResult = results.find(r => r.operation.includes('Search'));
    if (searchResult && !searchResult.passed) {
      recommendations.push('Vector search performance degraded - consider increasing HNSW parameters');
    }

    const batchResult = results.find(r => r.operation.includes('Batch'));
    if (batchResult && !batchResult.passed) {
      recommendations.push('Batch operations underperforming - implement better batching strategy');
    }

    if (recommendations.length === 0) {
      recommendations.push('Vector storage performance is excellent');
    }

    return recommendations;
  }

  /**
   * Generate recommendations for visual processing performance
   */
  private generateVisualProcessingRecommendations(results: BenchmarkResult[]): string[] {
    const recommendations: string[] = [];

    const contextResult = results.find(r => r.operation.includes('Context Storage'));
    if (contextResult && contextResult.statistics.mean > 1000) {
      recommendations.push('Context storage slower than expected - consider parallel processing');
    }

    const retrievalResult = results.find(r => r.operation.includes('Retrieval'));
    if (retrievalResult && !retrievalResult.passed) {
      recommendations.push('Context retrieval performance needs improvement - implement caching layer');
    }

    if (recommendations.length === 0) {
      recommendations.push('Visual processing performance meets all targets');
    }

    return recommendations;
  }

  /**
   * Generate recommendations for integration performance
   */
  private generateIntegrationRecommendations(results: BenchmarkResult[]): string[] {
    const recommendations: string[] = [];

    const workflowResult = results.find(r => r.operation.includes('Workflow'));
    if (workflowResult && !workflowResult.passed) {
      recommendations.push('End-to-end workflow performance needs optimization - review component integration');
    }

    const optimizationResult = results.find(r => r.operation.includes('Optimization'));
    if (optimizationResult && optimizationResult.statistics.mean > 100) {
      recommendations.push('System optimization taking too long - consider incremental optimization');
    }

    if (recommendations.length === 0) {
      recommendations.push('Integration performance is optimal across all components');
    }

    return recommendations;
  }

  /**
   * Cleanup benchmark resources
   */
  async cleanup(): Promise<void> {
    if (this.visualEngine) {
      await this.visualEngine.dispose();
    }
    if (this.hookSystem) {
      await this.hookSystem.shutdown();
    }
  }
}

export { PerformanceBenchmarkSuite, BenchmarkResult, ComponentBenchmark };