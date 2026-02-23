/**
 * Visual Engine Plugin - Hook Context Manager
 *
 * Manages hook execution context with AgentDB and session access
 * Provides context isolation and performance monitoring
 */

const EventEmitter = require('events');
const { performance } = require('perf_hooks');

/**
 * Hook Context Manager
 * Provides isolated execution context for plugin hooks
 */
class HookContext extends EventEmitter {
  constructor(config = {}) {
    super();

    this.config = {
      namespace: 'visual-engine',
      maxConcurrentHooks: 10,
      defaultTimeout: 500,
      monitoringEnabled: true,
      ...config
    };

    this.activeHooks = new Map();
    this.metrics = new HookMetrics();
    this.circuitBreaker = new CircuitBreaker(this.config);

    // Performance tracking
    this.performanceCache = new Map();
    this.errorCache = new Map();
  }

  /**
   * Create hook execution context
   * @param {string} hookName - Name of the hook
   * @param {Object} eventData - Event data for the hook
   * @param {Object} systemContext - System context (agentDB, session, etc.)
   * @returns {Object} Hook execution context
   */
  createContext(hookName, eventData, systemContext) {
    const contextId = `${hookName}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const context = {
      // Context identification
      id: contextId,
      hookName,
      startTime: performance.now(),
      namespace: this.config.namespace,

      // Event data
      ...eventData,

      // System access (read-only proxies for safety)
      agentDB: this.createAgentDBProxy(systemContext.agentDB),
      session: this.createSessionProxy(systemContext.session),

      // Monitoring and logging
      metrics: this.metrics,
      logger: this.createLogger(hookName, contextId),

      // Utility functions
      utils: {
        generateId: () => this.generateId(),
        timestamp: () => new Date().toISOString(),
        performance: () => performance.now()
      }
    };

    // Track active context
    this.activeHooks.set(contextId, {
      hookName,
      startTime: context.startTime,
      timeout: this.config.defaultTimeout
    });

    return context;
  }

  /**
   * Execute hook with context and performance monitoring
   * @param {string} hookName - Name of the hook
   * @param {Function} handler - Hook handler function
   * @param {Object} eventData - Event data
   * @param {Object} systemContext - System context
   * @returns {Promise<Object>} Execution result
   */
  async executeHook(hookName, handler, eventData, systemContext) {
    // Check circuit breaker
    if (!this.circuitBreaker.allowExecution(hookName)) {
      return {
        success: false,
        error: 'Circuit breaker open',
        circuitBreakerOpen: true,
        executionTime: 0
      };
    }

    const context = this.createContext(hookName, eventData, systemContext);
    const timeout = this.getHookTimeout(hookName);

    try {
      // Execute hook with timeout
      const result = await Promise.race([
        handler(context),
        this.createTimeoutPromise(timeout, hookName)
      ]);

      // Record success
      this.recordHookExecution(hookName, context, result, null);
      this.circuitBreaker.recordSuccess(hookName);

      return result;

    } catch (error) {
      // Record failure
      this.recordHookExecution(hookName, context, null, error);
      this.circuitBreaker.recordFailure(hookName);

      return {
        success: false,
        error: error.message,
        executionTime: performance.now() - context.startTime
      };

    } finally {
      // Cleanup context
      this.activeHooks.delete(context.id);
    }
  }

  /**
   * Create AgentDB proxy for safe access
   * @param {Object} agentDB - Original AgentDB instance
   * @returns {Object} Proxy with limited access
   */
  createAgentDBProxy(agentDB) {
    return {
      // Read operations
      retrieve: (params) => agentDB.retrieve(params),
      search: (params) => agentDB.search(params),
      list: (params) => agentDB.list(params),

      // Write operations (with namespace enforcement)
      store: (params) => {
        if (!params.namespace || !params.namespace.startsWith('visual-')) {
          throw new Error('Hook can only write to visual-* namespaces');
        }
        return agentDB.store(params);
      },

      // Utility operations
      exists: (params) => agentDB.exists(params),
      delete: (params) => {
        if (!params.namespace || !params.namespace.startsWith('visual-')) {
          throw new Error('Hook can only delete from visual-* namespaces');
        }
        return agentDB.delete(params);
      }
    };
  }

  /**
   * Create session proxy for safe access
   * @param {Object} session - Original session instance
   * @returns {Object} Read-only session proxy
   */
  createSessionProxy(session) {
    return {
      id: session.id,
      projectId: session.projectId,
      userId: session.userId,
      createdAt: session.createdAt,
      metadata: { ...session.metadata }, // Copy to prevent modification

      // Read-only methods
      getData: (key) => session.getData(key),
      hasData: (key) => session.hasData(key)
    };
  }

  /**
   * Create scoped logger for hook
   * @param {string} hookName - Name of the hook
   * @param {string} contextId - Context ID
   * @returns {Object} Logger instance
   */
  createLogger(hookName, contextId) {
    const prefix = `[${this.config.namespace}:${hookName}:${contextId.substr(-8)}]`;

    return {
      debug: (message, data) => console.debug(`${prefix} DEBUG: ${message}`, data),
      info: (message, data) => console.log(`${prefix} INFO: ${message}`, data),
      warn: (message, data) => console.warn(`${prefix} WARN: ${message}`, data),
      error: (message, data) => console.error(`${prefix} ERROR: ${message}`, data)
    };
  }

  /**
   * Get hook-specific timeout
   * @param {string} hookName - Name of the hook
   * @returns {number} Timeout in milliseconds
   */
  getHookTimeout(hookName) {
    const hookTimeouts = {
      'post-file-upload': 2000,     // 2s for file processing trigger
      'pre-agent-task': 1000,       // 1s for context injection
      'post-visual-analysis': 500,  // 0.5s for storage operations
      'pre-agent-spawn': 800        // 0.8s for agent enhancement
    };

    return hookTimeouts[hookName] || this.config.defaultTimeout;
  }

  /**
   * Create timeout promise
   * @param {number} timeout - Timeout in milliseconds
   * @param {string} hookName - Hook name for error message
   * @returns {Promise} Timeout promise
   */
  createTimeoutPromise(timeout, hookName) {
    return new Promise((_, reject) => {
      setTimeout(() => {
        reject(new Error(`Hook ${hookName} timed out after ${timeout}ms`));
      }, timeout);
    });
  }

  /**
   * Record hook execution metrics
   * @param {string} hookName - Name of the hook
   * @param {Object} context - Hook context
   * @param {Object} result - Execution result
   * @param {Error} error - Execution error (if any)
   */
  recordHookExecution(hookName, context, result, error) {
    const executionTime = performance.now() - context.startTime;

    this.metrics.recordExecution({
      hookName,
      executionTime,
      success: !error,
      error: error?.message,
      result: result ? {
        success: result.success,
        skipped: result.skipped,
        cached: result.cached
      } : null
    });

    // Update performance cache
    const perfKey = hookName;
    if (!this.performanceCache.has(perfKey)) {
      this.performanceCache.set(perfKey, []);
    }

    const perfHistory = this.performanceCache.get(perfKey);
    perfHistory.push(executionTime);

    // Keep only last 100 measurements
    if (perfHistory.length > 100) {
      perfHistory.shift();
    }

    // Track errors
    if (error) {
      const errorKey = `${hookName}:error`;
      if (!this.errorCache.has(errorKey)) {
        this.errorCache.set(errorKey, []);
      }

      const errorHistory = this.errorCache.get(errorKey);
      errorHistory.push({
        timestamp: Date.now(),
        error: error.message,
        executionTime
      });

      // Keep only last 50 errors
      if (errorHistory.length > 50) {
        errorHistory.shift();
      }
    }

    this.emit('hookExecuted', {
      hookName,
      contextId: context.id,
      executionTime,
      success: !error,
      error: error?.message
    });
  }

  /**
   * Generate unique ID
   * @returns {string} Unique ID
   */
  generateId() {
    return `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Get performance statistics for a hook
   * @param {string} hookName - Name of the hook
   * @returns {Object} Performance statistics
   */
  getPerformanceStats(hookName) {
    const perfHistory = this.performanceCache.get(hookName) || [];

    if (perfHistory.length === 0) {
      return null;
    }

    const sorted = [...perfHistory].sort((a, b) => a - b);

    return {
      hookName,
      sampleCount: perfHistory.length,
      average: perfHistory.reduce((a, b) => a + b, 0) / perfHistory.length,
      median: sorted[Math.floor(sorted.length / 2)],
      min: sorted[0],
      max: sorted[sorted.length - 1],
      p95: sorted[Math.floor(sorted.length * 0.95)],
      p99: sorted[Math.floor(sorted.length * 0.99)]
    };
  }

  /**
   * Get error statistics for a hook
   * @param {string} hookName - Name of the hook
   * @returns {Object} Error statistics
   */
  getErrorStats(hookName) {
    const errorHistory = this.errorCache.get(`${hookName}:error`) || [];

    if (errorHistory.length === 0) {
      return null;
    }

    const recentErrors = errorHistory.filter(
      error => Date.now() - error.timestamp < 24 * 60 * 60 * 1000 // Last 24 hours
    );

    return {
      hookName,
      totalErrors: errorHistory.length,
      recentErrors: recentErrors.length,
      errorRate: recentErrors.length / 100, // Assuming 100 executions per day
      lastError: errorHistory[errorHistory.length - 1]
    };
  }

  /**
   * Get overall hook system health
   * @returns {Object} Health status
   */
  getHealthStatus() {
    const hookNames = ['post-file-upload', 'pre-agent-task', 'post-visual-analysis', 'pre-agent-spawn'];
    const health = {
      overall: 'healthy',
      hooks: {},
      activeHooks: this.activeHooks.size,
      circuitBreakerStatus: this.circuitBreaker.getStatus()
    };

    for (const hookName of hookNames) {
      const perfStats = this.getPerformanceStats(hookName);
      const errorStats = this.getErrorStats(hookName);

      health.hooks[hookName] = {
        status: this.determineHookHealth(perfStats, errorStats),
        performance: perfStats,
        errors: errorStats
      };

      if (health.hooks[hookName].status !== 'healthy') {
        health.overall = 'degraded';
      }
    }

    return health;
  }

  /**
   * Determine hook health status
   * @param {Object} perfStats - Performance statistics
   * @param {Object} errorStats - Error statistics
   * @returns {string} Health status
   */
  determineHookHealth(perfStats, errorStats) {
    if (!perfStats) return 'unknown';

    // Check error rate
    if (errorStats && errorStats.errorRate > 0.1) { // > 10% error rate
      return 'unhealthy';
    }

    // Check performance
    if (perfStats.p95 > 10) { // > 10ms for 95th percentile
      return 'degraded';
    }

    return 'healthy';
  }
}

/**
 * Hook Metrics Collector
 */
class HookMetrics {
  constructor() {
    this.executions = [];
  }

  /**
   * Record hook execution
   * @param {Object} data - Execution data
   */
  recordExecution(data) {
    this.executions.push({
      ...data,
      timestamp: Date.now()
    });

    // Keep only last 1000 executions
    if (this.executions.length > 1000) {
      this.executions.shift();
    }
  }

  /**
   * Get execution count for a hook
   * @param {string} hookName - Name of the hook
   * @returns {number} Execution count
   */
  getExecutionCount(hookName) {
    return this.executions.filter(exec => exec.hookName === hookName).length;
  }

  /**
   * Increment counter metric
   * @param {string} metric - Metric name
   */
  increment(metric) {
    // Implementation would depend on monitoring system
    console.debug(`[METRIC] ${metric} +1`);
  }

  /**
   * Record histogram metric
   * @param {string} metric - Metric name
   * @param {number} value - Metric value
   */
  histogram(metric, value) {
    // Implementation would depend on monitoring system
    console.debug(`[METRIC] ${metric} = ${value}`);
  }
}

/**
 * Circuit Breaker for Hook Execution
 */
class CircuitBreaker {
  constructor(config) {
    this.config = config;
    this.states = new Map(); // hookName -> { state, failures, lastFailure }
  }

  /**
   * Check if execution is allowed
   * @param {string} hookName - Name of the hook
   * @returns {boolean} True if execution allowed
   */
  allowExecution(hookName) {
    const state = this.getState(hookName);

    if (state.state === 'open') {
      const timeSinceLastFailure = Date.now() - state.lastFailure;
      if (timeSinceLastFailure > this.config.circuitBreakerTimeout) {
        state.state = 'half-open';
        return true;
      }
      return false;
    }

    return true;
  }

  /**
   * Record successful execution
   * @param {string} hookName - Name of the hook
   */
  recordSuccess(hookName) {
    const state = this.getState(hookName);
    state.failures = 0;
    state.state = 'closed';
  }

  /**
   * Record failed execution
   * @param {string} hookName - Name of the hook
   */
  recordFailure(hookName) {
    const state = this.getState(hookName);
    state.failures++;
    state.lastFailure = Date.now();

    if (state.failures >= 5) { // Open after 5 failures
      state.state = 'open';
    }
  }

  /**
   * Get state for hook
   * @param {string} hookName - Name of the hook
   * @returns {Object} State object
   */
  getState(hookName) {
    if (!this.states.has(hookName)) {
      this.states.set(hookName, {
        state: 'closed',
        failures: 0,
        lastFailure: 0
      });
    }
    return this.states.get(hookName);
  }

  /**
   * Get circuit breaker status
   * @returns {Object} Status object
   */
  getStatus() {
    const status = {};
    for (const [hookName, state] of this.states) {
      status[hookName] = {
        state: state.state,
        failures: state.failures,
        lastFailure: state.lastFailure ? new Date(state.lastFailure).toISOString() : null
      };
    }
    return status;
  }
}

module.exports = {
  HookContext,
  HookMetrics,
  CircuitBreaker
};