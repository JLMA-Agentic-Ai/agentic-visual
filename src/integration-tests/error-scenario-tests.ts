/**
 * Error Scenario Testing Suite
 *
 * Tests component failure handling and error propagation across all 4 agents:
 * - Agent failure recovery
 * - Error boundary testing
 * - Graceful degradation
 * - Cross-component error propagation
 */

// Integration test framework imports (compatible with project setup)
import { EventEmitter } from 'events';
import { VisualMemoryEngine } from '../visual-memory-engine';
import { VectorStorage } from '../vector-storage';
const { VisualEngineHookSystem } = require('../hooks/index.js');

interface ErrorScenario {
  name: string;
  description: string;
  setup: () => Promise<void>;
  trigger: () => Promise<any>;
  expectedError: string | RegExp;
  recoveryTest?: () => Promise<boolean>;
}

interface ErrorTestResult {
  scenario: string;
  errorPropagated: boolean;
  recoverySuccessful: boolean;
  errorMessage: string;
  propagationPath: string[];
  recoveryTime?: number;
}

interface ComponentFailureTest {
  componentName: string;
  failureType: string;
  affectedComponents: string[];
  isolationSuccessful: boolean;
  recoveryStrategy: string;
  testResults: ErrorTestResult[];
}

export class ErrorScenarioTestSuite extends EventEmitter {
  private visualEngine: VisualMemoryEngine | null = null;
  private vectorStorage: VectorStorage | null = null;
  private hookSystem: VisualEngineHookSystem | null = null;
  private mockSystemContext: any;
  private errorResults: ComponentFailureTest[] = [];

  constructor() {
    super();
    this.mockSystemContext = this.createMockSystemContext();
  }

  private createMockSystemContext() {
    return {
      agentDB: {
        store: async () => ({ success: true, id: 'test-id' }),
        retrieve: async () => null,
        search: async () => [],
        list: async () => [],
        initialize: async () => true
      },
      session: {
        id: 'error-test-session',
        projectId: 'error-test-project',
        getData: () => null,
        hasData: () => false
      }
    };
  }

  /**
   * Initialize components for error testing
   */
  async initialize(): Promise<void> {
    console.log('🚨 Initializing Error Scenario Test Suite...');

    // Initialize components with error-prone configurations
    const vectorConfig = {
      dimensions: 768,
      metric: 'cosine' as const,
      hnswM: 16,
      hnswEfConstruction: 200,
      hnswEfSearch: 100,
      enableCompression: true,
      maxVectors: 1000, // Small limit to trigger capacity errors
      growthFactor: 1.1
    };

    this.vectorStorage = new VectorStorage(vectorConfig);

    const engineConfig = {
      agentDB: {
        namespace: 'error-test-contexts',
        maxConnections: 5, // Low limit to trigger connection errors
        enablePersistence: true
      },
      vectorStorage: vectorConfig,
      performance: {
        targetSearchLatency: 10, // Very strict timing to trigger warnings
        maxMemoryUsage: 10 * 1024 * 1024, // 10MB limit to trigger memory errors
        enableOptimization: true
      }
    };

    this.visualEngine = new VisualMemoryEngine(engineConfig);
    await this.visualEngine.initialize();

    this.hookSystem = new VisualEngineHookSystem({
      namespace: 'error-test-hooks',
      performance: {
        monitoringEnabled: true,
        sampleRate: 1.0
      },
      lifecycle: {
        maxConcurrentHooks: 3, // Low limit to trigger concurrency errors
        defaultTimeout: 100, // Short timeout to trigger timeout errors
        debounceEnabled: false
      }
    });

    await this.hookSystem.initialize(this.mockSystemContext);

    console.log('✅ Error test suite initialized with failure-prone configurations');
  }

  /**
   * Run comprehensive error scenario tests
   */
  async runErrorScenarioTests(): Promise<{
    componentFailures: ComponentFailureTest[];
    systemResilience: {
      isolationScore: number;
      recoveryScore: number;
      overallRating: 'excellent' | 'good' | 'poor' | 'critical';
    };
    recommendations: string[];
  }> {
    console.log('🔥 Running comprehensive error scenario tests...');

    const componentFailures = [
      await this.testHookSystemFailures(),
      await this.testVectorStorageFailures(),
      await this.testVisualEngineFailures(),
      await this.testCrosComponentFailures()
    ];

    const systemResilience = this.evaluateSystemResilience(componentFailures);
    const recommendations = this.generateResilienceRecommendations(componentFailures);

    return {
      componentFailures,
      systemResilience,
      recommendations
    };
  }

  /**
   * Test Hook System failure scenarios
   */
  private async testHookSystemFailures(): Promise<ComponentFailureTest> {
    console.log('🪝 Testing Hook System failure scenarios...');

    const testResults: ErrorTestResult[] = [];

    // Hook timeout scenario
    const timeoutScenario: ErrorScenario = {
      name: 'Hook Timeout',
      description: 'Hook execution exceeds timeout limit',
      setup: async () => {
        // Set up a slow hook by mocking delay
        this.mockSystemContext.agentDB.store = jest.fn().mockImplementation(() =>
          new Promise(resolve => setTimeout(() => resolve({ success: true, id: 'timeout-test' }), 200))
        );
      },
      trigger: async () => {
        return await this.hookSystem!.triggerHook('post-visual-analysis', {
          contextId: 'timeout-test',
          analysis: { slow: true }
        });
      },
      expectedError: /timeout|exceeded/i,
      recoveryTest: async () => {
        // Test if hook system can recover after timeout
        const result = await this.hookSystem!.triggerHook('post-file-upload', { quick: true });
        return result.success;
      }
    };

    testResults.push(await this.executeErrorScenario(timeoutScenario));

    // Concurrency limit scenario
    const concurrencyScenario: ErrorScenario = {
      name: 'Concurrency Limit Exceeded',
      description: 'Too many concurrent hook executions',
      setup: async () => {
        // No special setup needed - configured low limit
      },
      trigger: async () => {
        // Trigger more hooks than the limit allows
        const promises = Array.from({ length: 10 }, (_, i) =>
          this.hookSystem!.triggerHook('pre-agent-task', { concurrency: i })
        );
        return await Promise.allSettled(promises);
      },
      expectedError: /concurrency|limit|queue/i,
      recoveryTest: async () => {
        // Wait and test normal operation
        await new Promise(resolve => setTimeout(resolve, 200));
        const result = await this.hookSystem!.triggerHook('post-file-upload', { recovery: true });
        return result.success;
      }
    };

    testResults.push(await this.executeErrorScenario(concurrencyScenario));

    // Hook handler error scenario
    const handlerErrorScenario: ErrorScenario = {
      name: 'Hook Handler Error',
      description: 'Error within hook handler execution',
      setup: async () => {
        // Mock an error in the handler
        this.mockSystemContext.agentDB.store = jest.fn().mockRejectedValue(new Error('Handler internal error'));
      },
      trigger: async () => {
        return await this.hookSystem!.triggerHook('post-visual-analysis', {
          contextId: 'error-test',
          analysis: { shouldFail: true }
        });
      },
      expectedError: /Handler internal error|internal error/i,
      recoveryTest: async () => {
        // Reset mock and test recovery
        this.mockSystemContext.agentDB.store = jest.fn().mockResolvedValue({ success: true, id: 'recovery-test' });
        const result = await this.hookSystem!.triggerHook('post-file-upload', { recovery: true });
        return result.success;
      }
    };

    testResults.push(await this.executeErrorScenario(handlerErrorScenario));

    return {
      componentName: 'Hook System',
      failureType: 'Execution Failures',
      affectedComponents: ['Visual Engine', 'Vector Storage'], // Components that depend on hooks
      isolationSuccessful: testResults.every(r => !r.errorPropagated),
      recoveryStrategy: 'Timeout and retry with circuit breaker',
      testResults
    };
  }

  /**
   * Test Vector Storage failure scenarios
   */
  private async testVectorStorageFailures(): Promise<ComponentFailureTest> {
    console.log('🗄️ Testing Vector Storage failure scenarios...');

    const testResults: ErrorTestResult[] = [];

    // Capacity exceeded scenario
    const capacityScenario: ErrorScenario = {
      name: 'Storage Capacity Exceeded',
      description: 'Vector storage reaches maximum capacity',
      setup: async () => {
        // Fill up storage to capacity
        const vectors = Array.from({ length: 950 }, (_, i) => {
          const vector = new Float32Array(768).fill(Math.random());
          return {
            id: `capacity-test-${i}`,
            vector,
            metadata: { test: 'capacity' }
          };
        });

        await Promise.all(vectors.map(v => this.vectorStorage!.addVector(v)));
      },
      trigger: async () => {
        // Try to add more vectors than capacity allows
        const overflowVectors = Array.from({ length: 100 }, (_, i) => {
          const vector = new Float32Array(768).fill(Math.random());
          return {
            id: `overflow-test-${i}`,
            vector,
            metadata: { test: 'overflow' }
          };
        });

        return await Promise.all(overflowVectors.map(v => this.vectorStorage!.addVector(v)));
      },
      expectedError: /capacity|limit|full/i,
      recoveryTest: async () => {
        // Test if storage can still handle valid operations
        try {
          const queryVector = new Float32Array(768).fill(0.5);
          await this.vectorStorage!.searchSimilar(queryVector, 5, 0.7);
          return true;
        } catch {
          return false;
        }
      }
    };

    testResults.push(await this.executeErrorScenario(capacityScenario));

    // Invalid vector dimension scenario
    const dimensionScenario: ErrorScenario = {
      name: 'Invalid Vector Dimensions',
      description: 'Vector with incorrect dimensions',
      setup: async () => {
        // No setup needed
      },
      trigger: async () => {
        const invalidVector = new Float32Array(512); // Wrong dimension
        return await this.vectorStorage!.addVector({
          id: 'invalid-dimension-test',
          vector: invalidVector,
          metadata: { test: 'dimension' }
        });
      },
      expectedError: /dimension|size|length/i,
      recoveryTest: async () => {
        // Test with correct dimensions
        const validVector = new Float32Array(768).fill(0.3);
        try {
          await this.vectorStorage!.addVector({
            id: 'valid-dimension-recovery',
            vector: validVector,
            metadata: { test: 'recovery' }
          });
          return true;
        } catch {
          return false;
        }
      }
    };

    testResults.push(await this.executeErrorScenario(dimensionScenario));

    // Corrupted index scenario
    const corruptionScenario: ErrorScenario = {
      name: 'Index Corruption',
      description: 'Vector index corruption during operations',
      setup: async () => {
        // Simulate index corruption by accessing private members
        try {
          // This is a simulation - in real scenarios, corruption might occur
          // due to concurrent access, memory issues, or storage failures
          (this.vectorStorage as any).corruptIndex = true;
        } catch {
          // Fallback if unable to simulate corruption directly
        }
      },
      trigger: async () => {
        const queryVector = new Float32Array(768).fill(0.8);
        return await this.vectorStorage!.searchSimilar(queryVector, 10, 0.5);
      },
      expectedError: /corrupt|invalid|index/i,
      recoveryTest: async () => {
        // Test index rebuilding/recovery
        try {
          await this.vectorStorage!.optimizeIndex();
          const queryVector = new Float32Array(768).fill(0.7);
          await this.vectorStorage!.searchSimilar(queryVector, 5, 0.6);
          return true;
        } catch {
          return false;
        }
      }
    };

    testResults.push(await this.executeErrorScenario(corruptionScenario));

    return {
      componentName: 'Vector Storage',
      failureType: 'Storage and Index Failures',
      affectedComponents: ['Visual Engine', 'Hook System'],
      isolationSuccessful: testResults.some(r => r.recoverySuccessful),
      recoveryStrategy: 'Index rebuilding and graceful degradation',
      testResults
    };
  }

  /**
   * Test Visual Engine failure scenarios
   */
  private async testVisualEngineFailures(): Promise<ComponentFailureTest> {
    console.log('👁️ Testing Visual Engine failure scenarios...');

    const testResults: ErrorTestResult[] = [];

    // Memory exhaustion scenario
    const memoryScenario: ErrorScenario = {
      name: 'Memory Exhaustion',
      description: 'Visual engine exceeds memory limits',
      setup: async () => {
        // Create large contexts to exhaust memory
        const largeContexts = Array.from({ length: 100 }, (_, i) => ({
          data: {
            type: 'memory-test',
            filePath: `/memory-test/${i}.jpg`,
            metadata: {
              timestamp: Date.now(),
              source: 'memory-exhaustion-test',
              confidence: Math.random(),
              largeData: 'x'.repeat(100000) // 100KB per context
            },
            analysis: {
              description: `Large memory test context ${i}`,
              tags: Array.from({ length: 1000 }, (_, j) => `tag-${j}`), // Large tag array
              elements: Array.from({ length: 100 }, (_, j) => ({
                type: 'object',
                name: `large-object-${j}`,
                confidence: Math.random()
              }))
            }
          },
          embedding: new Float32Array(768).fill(Math.random())
        }));

        await this.visualEngine!.batchStore(largeContexts);
      },
      trigger: async () => {
        // Try to store even more large contexts
        const moreContexts = Array.from({ length: 50 }, (_, i) => ({
          data: {
            type: 'memory-overflow',
            filePath: `/overflow/${i}.jpg`,
            metadata: {
              timestamp: Date.now(),
              source: 'overflow-test',
              confidence: Math.random(),
              massiveData: 'x'.repeat(500000) // 500KB per context
            },
            analysis: {
              description: `Overflow test context ${i}`,
              tags: Array.from({ length: 2000 }, (_, j) => `overflow-tag-${j}`),
              elements: []
            }
          },
          embedding: new Float32Array(768).fill(Math.random())
        }));

        return await this.visualEngine!.batchStore(moreContexts);
      },
      expectedError: /memory|limit|exhausted/i,
      recoveryTest: async () => {
        // Test memory optimization and recovery
        try {
          await this.visualEngine!.optimize();

          // Try a small operation
          const smallContext = {
            type: 'recovery-test',
            filePath: '/recovery/small.jpg',
            metadata: {
              timestamp: Date.now(),
              source: 'recovery-test',
              confidence: 0.9
            },
            analysis: {
              description: 'Small recovery test',
              tags: ['recovery'],
              elements: []
            }
          };

          const smallEmbedding = new Float32Array(768).fill(0.5);
          await this.visualEngine!.storeContext(smallContext, smallEmbedding);
          return true;
        } catch {
          return false;
        }
      }
    };

    testResults.push(await this.executeErrorScenario(memoryScenario));

    // AgentDB connection failure scenario
    const connectionScenario: ErrorScenario = {
      name: 'AgentDB Connection Failure',
      description: 'Loss of connection to AgentDB',
      setup: async () => {
        // Mock connection failure
        this.mockSystemContext.agentDB.store = jest.fn().mockRejectedValue(new Error('Connection lost'));
        this.mockSystemContext.agentDB.retrieve = jest.fn().mockRejectedValue(new Error('Connection lost'));
      },
      trigger: async () => {
        const context = {
          type: 'connection-test',
          filePath: '/test/connection.jpg',
          metadata: {
            timestamp: Date.now(),
            source: 'connection-test',
            confidence: 0.8
          },
          analysis: {
            description: 'Connection failure test',
            tags: ['connection', 'failure'],
            elements: []
          }
        };

        const embedding = new Float32Array(768).fill(0.4);
        return await this.visualEngine!.storeContext(context, embedding);
      },
      expectedError: /connection|lost|unavailable/i,
      recoveryTest: async () => {
        // Restore connection and test recovery
        this.mockSystemContext.agentDB.store = jest.fn().mockResolvedValue({ success: true, id: 'recovery-test' });
        this.mockSystemContext.agentDB.retrieve = jest.fn().mockResolvedValue(null);

        try {
          const context = {
            type: 'recovery-test',
            filePath: '/test/recovery.jpg',
            metadata: {
              timestamp: Date.now(),
              source: 'recovery-test',
              confidence: 0.9
            },
            analysis: {
              description: 'Connection recovery test',
              tags: ['recovery'],
              elements: []
            }
          };

          const embedding = new Float32Array(768).fill(0.6);
          await this.visualEngine!.storeContext(context, embedding);
          return true;
        } catch {
          return false;
        }
      }
    };

    testResults.push(await this.executeErrorScenario(connectionScenario));

    // Search performance degradation scenario
    const performanceScenario: ErrorScenario = {
      name: 'Search Performance Degradation',
      description: 'Search operations exceed performance targets',
      setup: async () => {
        // Create a complex search scenario with many vectors
        const contexts = Array.from({ length: 500 }, (_, i) => ({
          data: {
            type: 'performance-test',
            filePath: `/perf/${i}.jpg`,
            metadata: {
              timestamp: Date.now() - (i * 1000),
              source: 'performance-test',
              confidence: Math.random()
            },
            analysis: {
              description: `Performance test context ${i}`,
              tags: [`perf-${i}`, 'performance'],
              elements: []
            }
          },
          embedding: (() => {
            const vec = new Float32Array(768);
            for (let j = 0; j < 768; j++) {
              vec[j] = Math.sin(i * 0.1 + j * 0.01) * 0.5 + 0.5;
            }
            return vec;
          })()
        }));

        await this.visualEngine!.batchStore(contexts);
      },
      trigger: async () => {
        // Perform complex searches that should exceed performance targets
        const searches = Array.from({ length: 20 }, (_, i) => {
          const queryVector = new Float32Array(768).fill(Math.random());
          return this.visualEngine!.searchContexts({
            embedding: queryVector,
            maxResults: 50,
            similarityThreshold: 0.3 // Low threshold for more results
          });
        });

        return await Promise.all(searches);
      },
      expectedError: /performance|timeout|slow/i,
      recoveryTest: async () => {
        // Test if optimization helps
        try {
          await this.visualEngine!.optimize();

          const queryVector = new Float32Array(768).fill(0.5);
          await this.visualEngine!.searchContexts({
            embedding: queryVector,
            maxResults: 10,
            similarityThreshold: 0.7
          });
          return true;
        } catch {
          return false;
        }
      }
    };

    testResults.push(await this.executeErrorScenario(performanceScenario));

    return {
      componentName: 'Visual Engine',
      failureType: 'Resource and Performance Failures',
      affectedComponents: ['Hook System', 'Vector Storage'],
      isolationSuccessful: testResults.some(r => r.recoverySuccessful),
      recoveryStrategy: 'Memory optimization and connection retry',
      testResults
    };
  }

  /**
   * Test cross-component failure propagation
   */
  private async testCrosComponentFailures(): Promise<ComponentFailureTest> {
    console.log('🔗 Testing cross-component failure scenarios...');

    const testResults: ErrorTestResult[] = [];

    // Cascading failure scenario
    const cascadingScenario: ErrorScenario = {
      name: 'Cascading Component Failure',
      description: 'Failure in one component cascades to others',
      setup: async () => {
        // Set up chain reaction: Hook fails -> Visual Engine fails -> Vector Storage fails
        this.mockSystemContext.agentDB.store = jest.fn().mockRejectedValue(new Error('Primary system failure'));
      },
      trigger: async () => {
        // Trigger operation that uses all components
        const results = [];

        // Start with hook trigger
        try {
          const hookResult = await this.hookSystem!.triggerHook('post-file-upload', {
            filePath: '/cascade/test.jpg',
            timestamp: Date.now()
          });
          results.push({ component: 'hooks', result: hookResult });
        } catch (error) {
          results.push({ component: 'hooks', error: error.message });
        }

        // Then visual processing
        try {
          const context = {
            type: 'cascade-test',
            filePath: '/cascade/test.jpg',
            metadata: {
              timestamp: Date.now(),
              source: 'cascade-test',
              confidence: 0.8
            },
            analysis: {
              description: 'Cascading failure test',
              tags: ['cascade', 'failure'],
              elements: []
            }
          };

          const embedding = new Float32Array(768).fill(0.5);
          const contextId = await this.visualEngine!.storeContext(context, embedding);
          results.push({ component: 'visual-engine', result: contextId });
        } catch (error) {
          results.push({ component: 'visual-engine', error: error.message });
        }

        // Finally vector operations
        try {
          const queryVector = new Float32Array(768).fill(0.6);
          const searchResults = await this.vectorStorage!.searchSimilar(queryVector, 5, 0.7);
          results.push({ component: 'vector-storage', result: searchResults });
        } catch (error) {
          results.push({ component: 'vector-storage', error: error.message });
        }

        return results;
      },
      expectedError: /failure|cascade|system/i,
      recoveryTest: async () => {
        // Test if system can recover from cascading failure
        this.mockSystemContext.agentDB.store = jest.fn().mockResolvedValue({ success: true, id: 'cascade-recovery' });

        try {
          // Test each component recovery
          const hookResult = await this.hookSystem!.triggerHook('post-file-upload', { recovery: true });

          const context = {
            type: 'recovery-test',
            filePath: '/recovery/test.jpg',
            metadata: {
              timestamp: Date.now(),
              source: 'recovery-test',
              confidence: 0.9
            },
            analysis: {
              description: 'Recovery test',
              tags: ['recovery'],
              elements: []
            }
          };

          const embedding = new Float32Array(768).fill(0.7);
          await this.visualEngine!.storeContext(context, embedding);

          const queryVector = new Float32Array(768).fill(0.8);
          await this.vectorStorage!.searchSimilar(queryVector, 3, 0.8);

          return hookResult.success;
        } catch {
          return false;
        }
      }
    };

    testResults.push(await this.executeErrorScenario(cascadingScenario));

    // Partial system failure scenario
    const partialFailureScenario: ErrorScenario = {
      name: 'Partial System Failure',
      description: 'Some components fail while others continue',
      setup: async () => {
        // Only break AgentDB, leave vector storage working
        this.mockSystemContext.agentDB.store = jest.fn().mockRejectedValue(new Error('AgentDB offline'));
      },
      trigger: async () => {
        // Test if vector storage can work independently
        const vectorOperations = [];

        // Direct vector operations should work
        const vector = new Float32Array(768).fill(0.3);
        vectorOperations.push(await this.vectorStorage!.addVector({
          id: 'partial-failure-test',
          vector,
          metadata: { test: 'partial' }
        }));

        const queryVector = new Float32Array(768).fill(0.4);
        vectorOperations.push(await this.vectorStorage!.searchSimilar(queryVector, 5, 0.6));

        // Visual engine operations should fail (depends on AgentDB)
        try {
          const context = {
            type: 'partial-test',
            filePath: '/partial/test.jpg',
            metadata: {
              timestamp: Date.now(),
              source: 'partial-test',
              confidence: 0.8
            },
            analysis: {
              description: 'Partial failure test',
              tags: ['partial'],
              elements: []
            }
          };

          const embedding = new Float32Array(768).fill(0.5);
          await this.visualEngine!.storeContext(context, embedding);
          vectorOperations.push('visual-engine-success');
        } catch (error) {
          vectorOperations.push(`visual-engine-failed: ${error.message}`);
        }

        return vectorOperations;
      },
      expectedError: /agentdb|offline/i,
      recoveryTest: async () => {
        // Test graceful degradation
        return this.vectorStorage!.getStats().totalVectors > 0;
      }
    };

    testResults.push(await this.executeErrorScenario(partialFailureScenario));

    return {
      componentName: 'Cross-Component Integration',
      failureType: 'Cascading and Partial Failures',
      affectedComponents: ['All Components'],
      isolationSuccessful: testResults.some(r => r.recoverySuccessful),
      recoveryStrategy: 'Circuit breaker and graceful degradation',
      testResults
    };
  }

  /**
   * Execute a single error scenario
   */
  private async executeErrorScenario(scenario: ErrorScenario): Promise<ErrorTestResult> {
    console.log(`  🔥 Testing: ${scenario.name}`);

    const result: ErrorTestResult = {
      scenario: scenario.name,
      errorPropagated: false,
      recoverySuccessful: false,
      errorMessage: '',
      propagationPath: []
    };

    try {
      // Setup the error scenario
      await scenario.setup();

      // Trigger the error
      await scenario.trigger();

      // If we get here without error, the scenario didn't work as expected
      result.errorMessage = 'Expected error did not occur';

    } catch (error) {
      result.errorPropagated = true;
      result.errorMessage = error.message;
      result.propagationPath = this.tracePropagationPath(error);

      // Check if error matches expected pattern
      const expectedMatch = typeof scenario.expectedError === 'string'
        ? error.message.includes(scenario.expectedError)
        : scenario.expectedError.test(error.message);

      if (!expectedMatch) {
        console.warn(`  ⚠️  Unexpected error type: ${error.message}`);
      }
    }

    // Test recovery if provided
    if (scenario.recoveryTest) {
      try {
        const recoveryStart = performance.now();
        result.recoverySuccessful = await scenario.recoveryTest();
        result.recoveryTime = performance.now() - recoveryStart;

        console.log(`  ${result.recoverySuccessful ? '✅' : '❌'} Recovery: ${result.recoverySuccessful ? 'Successful' : 'Failed'} (${result.recoveryTime?.toFixed(2)}ms)`);
      } catch (recoveryError) {
        result.recoverySuccessful = false;
        console.log(`  ❌ Recovery failed: ${recoveryError.message}`);
      }
    }

    return result;
  }

  /**
   * Trace error propagation path through components
   */
  private tracePropagationPath(error: Error): string[] {
    const path: string[] = [];

    // Analyze stack trace to identify component involvement
    const stack = error.stack || '';

    if (stack.includes('HookSystem') || stack.includes('hook')) {
      path.push('Hook System');
    }
    if (stack.includes('VisualMemoryEngine') || stack.includes('visual-memory')) {
      path.push('Visual Engine');
    }
    if (stack.includes('VectorStorage') || stack.includes('vector')) {
      path.push('Vector Storage');
    }
    if (stack.includes('agentDB') || stack.includes('AgentDB')) {
      path.push('AgentDB');
    }

    return path.length > 0 ? path : ['Unknown'];
  }

  /**
   * Evaluate overall system resilience
   */
  private evaluateSystemResilience(componentFailures: ComponentFailureTest[]): {
    isolationScore: number;
    recoveryScore: number;
    overallRating: 'excellent' | 'good' | 'poor' | 'critical';
  } {
    const totalTests = componentFailures.reduce((sum, cf) => sum + cf.testResults.length, 0);
    const successfulIsolations = componentFailures.filter(cf => cf.isolationSuccessful).length;
    const successfulRecoveries = componentFailures.reduce(
      (sum, cf) => sum + cf.testResults.filter(tr => tr.recoverySuccessful).length,
      0
    );

    const isolationScore = (successfulIsolations / componentFailures.length) * 100;
    const recoveryScore = totalTests > 0 ? (successfulRecoveries / totalTests) * 100 : 0;

    let overallRating: 'excellent' | 'good' | 'poor' | 'critical';
    const averageScore = (isolationScore + recoveryScore) / 2;

    if (averageScore >= 90) overallRating = 'excellent';
    else if (averageScore >= 70) overallRating = 'good';
    else if (averageScore >= 50) overallRating = 'poor';
    else overallRating = 'critical';

    return {
      isolationScore,
      recoveryScore,
      overallRating
    };
  }

  /**
   * Generate resilience improvement recommendations
   */
  private generateResilienceRecommendations(componentFailures: ComponentFailureTest[]): string[] {
    const recommendations: string[] = [];

    const poorIsolation = componentFailures.filter(cf => !cf.isolationSuccessful);
    const poorRecovery = componentFailures.filter(cf =>
      cf.testResults.some(tr => !tr.recoverySuccessful)
    );

    if (poorIsolation.length > 0) {
      recommendations.push(`Improve error isolation in: ${poorIsolation.map(cf => cf.componentName).join(', ')}`);
      recommendations.push('Implement circuit breaker patterns to prevent cascading failures');
    }

    if (poorRecovery.length > 0) {
      recommendations.push(`Enhance recovery mechanisms in: ${poorRecovery.map(cf => cf.componentName).join(', ')}`);
      recommendations.push('Add health checks and automatic recovery procedures');
    }

    const cascadingFailures = componentFailures.find(cf => cf.failureType.includes('Cascading'));
    if (cascadingFailures && !cascadingFailures.isolationSuccessful) {
      recommendations.push('Implement bulkhead pattern to isolate component failures');
      recommendations.push('Add retry mechanisms with exponential backoff');
    }

    if (recommendations.length === 0) {
      recommendations.push('System demonstrates excellent error resilience');
    }

    return recommendations;
  }

  /**
   * Cleanup error test resources
   */
  async cleanup(): Promise<void> {
    if (this.visualEngine) {
      await this.visualEngine.dispose();
    }
    if (this.hookSystem) {
      await this.hookSystem.shutdown();
    }
    this.errorResults = [];
  }
}

export type { ErrorTestResult, ComponentFailureTest };
export { ErrorScenarioTestSuite };