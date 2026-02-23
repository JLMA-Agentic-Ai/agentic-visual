/**
 * Jest Configuration for Integration Tests
 *
 * Specialized configuration for comprehensive cross-agent integration testing
 */

module.exports = {
  displayName: 'Cross-Agent Integration Tests',
  testEnvironment: 'node',

  // Test file patterns
  testMatch: [
    '<rootDir>/src/integration-tests/**/*.test.ts',
    '<rootDir>/src/integration-tests/**/*.spec.ts'
  ],

  // Test setup and teardown
  setupFilesAfterEnv: [
    '<rootDir>/src/integration-tests/jest-setup.ts'
  ],

  // TypeScript transformation
  preset: 'ts-jest/presets/default-esm',
  extensionsToTreatAsEsm: ['.ts'],
  transform: {
    '^.+\\.(ts|tsx)$': ['ts-jest', {
      useESM: true,
      tsconfig: {
        target: 'ES2020',
        module: 'ESNext',
        moduleResolution: 'node',
        allowSyntheticDefaultImports: true,
        esModuleInterop: true
      }
    }]
  },

  // Module resolution
  moduleNameMapping: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
    '^@/(.*)$': '<rootDir>/src/$1'
  },

  // Coverage settings for integration tests
  collectCoverage: true,
  collectCoverageFrom: [
    'src/**/*.{ts,js}',
    '!src/**/*.d.ts',
    '!src/**/*.test.{ts,js}',
    '!src/**/*.spec.{ts,js}',
    '!src/integration-tests/**',
    '!src/examples/**',
    '!node_modules/**'
  ],

  coverageReporters: [
    'text',
    'text-summary',
    'html',
    'lcov',
    'json'
  ],

  coverageDirectory: '<rootDir>/coverage/integration',

  // Coverage thresholds for integration testing
  coverageThreshold: {
    global: {
      branches: 70,
      functions: 70,
      lines: 70,
      statements: 70
    }
  },

  // Test timeout for long-running integration tests
  testTimeout: 30000, // 30 seconds

  // Globals for tests
  globals: {
    'ts-jest': {
      useESM: true
    }
  },

  // Test environment options
  testEnvironmentOptions: {
    // Node environment settings
  },

  // Verbose output for integration test details
  verbose: true,

  // Fail fast on first test failure
  bail: false,

  // Maximum worker processes (adjusted for integration tests)
  maxWorkers: '50%',

  // Test result processors
  reporters: [
    'default',
    ['jest-junit', {
      outputDirectory: '<rootDir>/test-results',
      outputName: 'integration-test-results.xml',
      suiteName: 'Cross-Agent Integration Tests'
    }],
    ['jest-html-reporters', {
      publicDir: '<rootDir>/test-results',
      filename: 'integration-test-report.html',
      pageTitle: 'Cross-Agent Integration Test Report'
    }]
  ],

  // Custom matcher extensions
  setupFiles: [],

  // Module directories
  moduleDirectories: [
    'node_modules',
    '<rootDir>/src'
  ],

  // Clear mocks between tests
  clearMocks: true,

  // Reset modules between tests
  resetModules: false,

  // Restore mocks between tests
  restoreMocks: true,

  // Error handling
  errorOnDeprecated: true,

  // Test result caching
  cache: false, // Disable for integration tests to ensure fresh runs

  // Force exit after tests complete
  forceExit: true,

  // Detect open handles
  detectOpenHandles: true,

  // Watch mode settings (for development)
  watchman: true,

  // Test patterns to ignore
  testPathIgnorePatterns: [
    '/node_modules/',
    '/dist/',
    '/build/',
    '/coverage/'
  ],

  // Transform ignore patterns
  transformIgnorePatterns: [
    '/node_modules/(?!(module-to-transform)/)'
  ],

  // Module file extensions
  moduleFileExtensions: [
    'ts',
    'tsx',
    'js',
    'jsx',
    'json',
    'node'
  ]
};