/**
 * Jest Setup for Integration Tests
 *
 * Global test setup and configuration for cross-agent integration testing
 */

import { jest } from '@jest/globals';

// Extend Jest timeout for integration tests
jest.setTimeout(60000); // 60 seconds for comprehensive integration tests

// Global test utilities
declare global {
  var integrationTestUtils: {
    createMockSystemContext: () => any;
    generateTestEmbedding: (dimensions?: number) => Float32Array;
    createTestContext: (type?: string) => any;
    waitForAsync: (ms: number) => Promise<void>;
  };
}

// Mock system context factory
function createMockSystemContext() {
  return {
    agentDB: {
      store: jest.fn().mockResolvedValue({ success: true, id: `test-${Date.now()}` }),
      retrieve: jest.fn().mockResolvedValue(null),
      search: jest.fn().mockResolvedValue([]),
      list: jest.fn().mockResolvedValue([]),
      initialize: jest.fn().mockResolvedValue(true)
    },
    session: {
      id: 'integration-test-session',
      projectId: 'integration-test-project',
      getData: jest.fn().mockReturnValue(null),
      hasData: jest.fn().mockReturnValue(false),
      setData: jest.fn()
    },
    fileSystem: {
      readFile: jest.fn().mockResolvedValue(Buffer.from('mock file content')),
      writeFile: jest.fn().mockResolvedValue(undefined),
      exists: jest.fn().mockReturnValue(true)
    }
  };
}

// Generate test embedding
function generateTestEmbedding(dimensions: number = 768): Float32Array {
  const embedding = new Float32Array(dimensions);
  for (let i = 0; i < dimensions; i++) {
    // Create deterministic but varied embeddings for testing
    embedding[i] = Math.sin(i * 0.1) * 0.5 + 0.5;
  }
  return embedding;
}

// Create test context
function createTestContext(type: string = 'test-context') {
  return {
    type,
    filePath: `/test/${type}-${Date.now()}.jpg`,
    metadata: {
      timestamp: Date.now(),
      source: 'integration-test',
      confidence: Math.random() * 0.3 + 0.7 // 0.7 - 1.0
    },
    analysis: {
      description: `Test context for integration testing of type ${type}`,
      tags: ['integration', 'test', type],
      elements: [
        {
          type: 'object',
          name: `test-object-${Date.now()}`,
          confidence: Math.random() * 0.2 + 0.8 // 0.8 - 1.0
        }
      ]
    }
  };
}

// Async wait utility
function waitForAsync(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Export global utilities
global.integrationTestUtils = {
  createMockSystemContext,
  generateTestEmbedding,
  createTestContext,
  waitForAsync
};

// Console configuration for tests
const originalConsole = global.console;

beforeAll(() => {
  // Suppress console.log during tests unless explicitly enabled
  if (!process.env.INTEGRATION_TEST_VERBOSE) {
    global.console = {
      ...originalConsole,
      log: jest.fn(),
      debug: jest.fn(),
      info: jest.fn(),
      warn: originalConsole.warn,
      error: originalConsole.error
    };
  }
});

afterAll(() => {
  // Restore original console
  global.console = originalConsole;
});

// Global test event handlers
beforeEach(() => {
  // Clear any global state before each test
  jest.clearAllMocks();
});

afterEach(() => {
  // Cleanup after each test
  jest.restoreAllMocks();
});

// Unhandled promise rejection handler for tests
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection in test:', promise, 'reason:', reason);
  // Don't exit process in test environment
});

// Memory usage monitoring for integration tests
const memoryUsageStart = process.memoryUsage();

afterAll(() => {
  const memoryUsageEnd = process.memoryUsage();
  const memoryDelta = {
    rss: memoryUsageEnd.rss - memoryUsageStart.rss,
    heapUsed: memoryUsageEnd.heapUsed - memoryUsageStart.heapUsed,
    heapTotal: memoryUsageEnd.heapTotal - memoryUsageStart.heapTotal,
    external: memoryUsageEnd.external - memoryUsageStart.external
  };

  if (process.env.INTEGRATION_TEST_VERBOSE) {
    console.log('Memory usage delta during integration tests:', {
      rss: `${Math.round(memoryDelta.rss / 1024 / 1024)}MB`,
      heapUsed: `${Math.round(memoryDelta.heapUsed / 1024 / 1024)}MB`,
      heapTotal: `${Math.round(memoryDelta.heapTotal / 1024 / 1024)}MB`,
      external: `${Math.round(memoryDelta.external / 1024 / 1024)}MB`
    });
  }

  // Warn if memory usage is excessive
  if (memoryDelta.heapUsed > 100 * 1024 * 1024) { // 100MB
    console.warn('⚠️  High memory usage detected in integration tests');
  }
});

export {
  createMockSystemContext,
  generateTestEmbedding,
  createTestContext,
  waitForAsync
};