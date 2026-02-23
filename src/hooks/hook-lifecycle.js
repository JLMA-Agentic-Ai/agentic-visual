/**
 * Visual Engine Plugin - Hook Lifecycle Manager
 *
 * Manages hook registration, execution sequencing, and lifecycle coordination
 * Handles hook debouncing, chaining, and performance optimization
 */

const EventEmitter = require('events');
const { HookContext } = require('./hook-context');

/**
 * Hook Lifecycle Manager
 * Coordinates hook registration and execution across the plugin lifecycle
 */
class HookLifecycleManager extends EventEmitter {
  constructor(config = {}) {
    super();

    this.config = {
      maxConcurrentHooks: 10,
      defaultTimeout: 500,
      debounceEnabled: true,
      ...config
    };

    this.hookRegistry = new Map();
    this.hookContext = new HookContext(this.config);
    this.debouncer = new HookDebouncer();
    this.executionQueue = new HookExecutionQueue(this.config.maxConcurrentHooks);
    this.healthMonitor = new HealthMonitor();

    // Track system state
    this.systemReady = false;
    this.shutdownInitiated = false;

    this.setupEventListeners();
  }

  /**
   * Initialize the hook lifecycle manager
   * @param {Object} systemContext - System context (agentDB, session, etc.)
   */
  async initialize(systemContext) {
    this.systemContext = systemContext;

    try {
      // Load hook configuration
      await this.loadHookConfiguration();

      // Register built-in hooks
      await this.registerBuiltInHooks();

      // Start health monitoring
      this.healthMonitor.start();

      this.systemReady = true;
      this.emit('initialized');

      console.log('[HookLifecycle] Initialized with', this.hookRegistry.size, 'hooks');

    } catch (error) {
      console.error('[HookLifecycle] Initialization failed:', error);
      throw error;
    }
  }

  /**
   * Load hook configuration from hooks.json
   */
  async loadHookConfiguration() {
    try {
      const hooksConfig = require('./hooks.json');
      this.hooksConfig = hooksConfig;

      console.log('[HookLifecycle] Loaded configuration for',
                  Object.keys(hooksConfig.hooks).length, 'hooks');

    } catch (error) {
      console.error('[HookLifecycle] Failed to load hooks configuration:', error);
      throw error;
    }
  }

  /**
   * Register built-in hook handlers
   */
  async registerBuiltInHooks() {
    const hookHandlers = [
      { name: 'post-file-upload', handler: require('./handlers/post-file-upload') },
      { name: 'pre-agent-task', handler: require('./handlers/pre-agent-task') },
      { name: 'post-visual-analysis', handler: require('./handlers/post-visual-analysis') },
      { name: 'pre-agent-spawn', handler: require('./handlers/pre-agent-spawn') }
    ];

    for (const { name, handler } of hookHandlers) {
      await this.registerHook(name, handler);
    }
  }

  /**
   * Register a hook handler
   * @param {string} hookName - Name of the hook
   * @param {Object} handler - Handler module with handler function and metadata
   */
  async registerHook(hookName, handler) {
    if (!this.hooksConfig.hooks[hookName]) {
      throw new Error(`Hook configuration not found for: ${hookName}`);
    }

    const hookConfig = this.hooksConfig.hooks[hookName];

    const registration = {
      name: hookName,
      handler: handler.handler,
      metadata: handler.metadata,
      config: hookConfig,
      registeredAt: new Date().toISOString(),
      enabled: true
    };

    this.hookRegistry.set(hookName, registration);

    console.log(`[HookLifecycle] Registered hook: ${hookName}`);
  }

  /**
   * Trigger a hook event
   * @param {string} eventType - Type of event (matches hook name)
   * @param {Object} eventData - Event-specific data
   * @returns {Promise<Object>} Execution result
   */
  async triggerHook(eventType, eventData = {}) {
    if (!this.systemReady || this.shutdownInitiated) {
      return { success: false, error: 'System not ready' };
    }

    const hook = this.hookRegistry.get(eventType);
    if (!hook || !hook.enabled) {
      return { success: true, skipped: true, reason: 'Hook not registered or disabled' };
    }

    try {
      // Check if event should be debounced
      if (this.shouldDebounceEvent(eventType, eventData)) {
        return await this.debounceEvent(eventType, eventData);
      }

      // Execute hook directly
      return await this.executeHook(eventType, eventData);

    } catch (error) {
      console.error(`[HookLifecycle] Hook trigger failed for ${eventType}:`, error);
      return {
        success: false,
        error: error.message,
        gracefulDegradation: hook.config.recovery?.gracefulDegradation || false
      };
    }
  }

  /**
   * Check if event should be debounced
   * @param {string} eventType - Event type
   * @param {Object} eventData - Event data
   * @returns {boolean} True if should debounce
   */
  shouldDebounceEvent(eventType, eventData) {
    const hook = this.hookRegistry.get(eventType);
    return hook?.config?.debounce?.enabled === true;
  }

  /**
   * Debounce event execution
   * @param {string} eventType - Event type
   * @param {Object} eventData - Event data
   * @returns {Promise<Object>} Execution result
   */
  async debounceEvent(eventType, eventData) {
    const hook = this.hookRegistry.get(eventType);
    const debounceConfig = hook.config.debounce;

    return this.debouncer.debounce(
      eventType,
      () => this.executeHook(eventType, eventData),
      debounceConfig.window,
      debounceConfig.maxPending
    );
  }

  /**
   * Execute a hook with proper queuing and error handling
   * @param {string} eventType - Event type
   * @param {Object} eventData - Event data
   * @returns {Promise<Object>} Execution result
   */
  async executeHook(eventType, eventData) {
    const hook = this.hookRegistry.get(eventType);

    // Queue execution to respect concurrency limits
    return this.executionQueue.execute(async () => {
      const startTime = Date.now();

      try {
        // Execute hook with context
        const result = await this.hookContext.executeHook(
          eventType,
          hook.handler,
          eventData,
          this.systemContext
        );

        // Record execution metrics
        this.recordExecutionMetrics(eventType, result, Date.now() - startTime);

        return result;

      } catch (error) {
        // Handle execution error with retry logic
        return this.handleExecutionError(eventType, error, eventData);
      }
    });
  }

  /**
   * Handle hook execution error with retry logic
   * @param {string} eventType - Event type
   * @param {Error} error - Execution error
   * @param {Object} eventData - Original event data
   * @returns {Promise<Object>} Error result or retry result
   */
  async handleExecutionError(eventType, error, eventData) {
    const hook = this.hookRegistry.get(eventType);
    const recoveryConfig = hook.config.recovery;

    if (recoveryConfig && recoveryConfig.retries > 0) {
      console.log(`[HookLifecycle] Retrying ${eventType} (${recoveryConfig.retries} retries remaining)`);

      // Wait before retry based on backoff strategy
      const delay = this.calculateRetryDelay(recoveryConfig.backoff, recoveryConfig.retries);
      await this.sleep(delay);

      // Update retry count
      hook.config.recovery.retries--;

      // Retry execution
      return this.executeHook(eventType, eventData);
    }

    // No retries left or not configured - return error
    return {
      success: false,
      error: error.message,
      gracefulDegradation: recoveryConfig?.gracefulDegradation || false
    };
  }

  /**
   * Calculate retry delay based on backoff strategy
   * @param {string} backoffType - Backoff strategy (linear, exponential)
   * @param {number} retriesLeft - Number of retries left
   * @returns {number} Delay in milliseconds
   */
  calculateRetryDelay(backoffType, retriesLeft) {
    const baseDelay = 100; // 100ms base delay

    switch (backoffType) {
      case 'exponential':
        return baseDelay * Math.pow(2, 3 - retriesLeft); // 100, 200, 400ms
      case 'linear':
        return baseDelay * (4 - retriesLeft); // 100, 200, 300ms
      default:
        return baseDelay;
    }
  }

  /**
   * Execute multiple hooks in sequence
   * @param {Array} hookNames - Names of hooks to execute
   * @param {Object} eventData - Event data for all hooks
   * @returns {Promise<Array>} Array of execution results
   */
  async executeHookSequence(hookNames, eventData) {
    const results = [];

    for (const hookName of hookNames) {
      const result = await this.triggerHook(hookName, eventData);
      results.push({ hookName, ...result });

      // Stop sequence on critical failure (non-graceful degradation)
      if (!result.success && !result.gracefulDegradation) {
        console.error(`[HookLifecycle] Hook sequence stopped at ${hookName} due to critical failure`);
        break;
      }
    }

    return results;
  }

  /**
   * Execute multiple hooks in parallel
   * @param {Array} hookNames - Names of hooks to execute
   * @param {Object} eventData - Event data for all hooks
   * @returns {Promise<Array>} Array of execution results
   */
  async executeHookParallel(hookNames, eventData) {
    const promises = hookNames.map(hookName =>
      this.triggerHook(hookName, eventData).then(result => ({ hookName, ...result }))
    );

    return Promise.allSettled(promises).then(results =>
      results.map(result => result.status === 'fulfilled' ? result.value : {
        hookName: 'unknown',
        success: false,
        error: result.reason?.message || 'Unknown error'
      })
    );
  }

  /**
   * Record execution metrics
   * @param {string} eventType - Event type
   * @param {Object} result - Execution result
   * @param {number} duration - Execution duration in ms
   */
  recordExecutionMetrics(eventType, result, duration) {
    this.healthMonitor.recordExecution(eventType, {
      success: result.success,
      duration,
      error: result.error,
      timestamp: Date.now()
    });

    this.emit('hookExecuted', {
      eventType,
      result,
      duration
    });
  }

  /**
   * Get hook status and health information
   * @returns {Object} Status information
   */
  getStatus() {
    return {
      systemReady: this.systemReady,
      shutdownInitiated: this.shutdownInitiated,
      registeredHooks: Array.from(this.hookRegistry.keys()),
      activeExecutions: this.executionQueue.activeCount,
      queuedExecutions: this.executionQueue.queueSize,
      health: this.healthMonitor.getHealthStatus(),
      debouncer: this.debouncer.getStatus()
    };
  }

  /**
   * Setup event listeners
   */
  setupEventListeners() {
    this.on('hookExecuted', (data) => {
      console.debug(`[HookLifecycle] Hook executed: ${data.eventType} (${data.duration}ms)`);
    });

    process.on('SIGTERM', () => this.gracefulShutdown());
    process.on('SIGINT', () => this.gracefulShutdown());
  }

  /**
   * Graceful shutdown
   */
  async gracefulShutdown() {
    if (this.shutdownInitiated) return;

    console.log('[HookLifecycle] Initiating graceful shutdown...');
    this.shutdownInitiated = true;

    // Stop accepting new executions
    this.systemReady = false;

    // Wait for active executions to complete
    await this.executionQueue.drain();

    // Stop health monitoring
    this.healthMonitor.stop();

    console.log('[HookLifecycle] Shutdown complete');
    process.exit(0);
  }

  /**
   * Sleep utility
   * @param {number} ms - Milliseconds to sleep
   * @returns {Promise} Sleep promise
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

/**
 * Hook Debouncer
 * Prevents excessive hook executions for high-frequency events
 */
class HookDebouncer {
  constructor() {
    this.timers = new Map();
    this.pendingExecutions = new Map();
  }

  /**
   * Debounce hook execution
   * @param {string} key - Debounce key
   * @param {Function} fn - Function to execute
   * @param {number} window - Debounce window in ms
   * @param {number} maxPending - Maximum pending executions
   * @returns {Promise<Object>} Execution result
   */
  async debounce(key, fn, window, maxPending = 10) {
    return new Promise((resolve, reject) => {
      // Check if too many pending executions
      const pending = this.pendingExecutions.get(key) || [];
      if (pending.length >= maxPending) {
        resolve({
          success: false,
          error: 'Too many pending executions',
          debounced: true
        });
        return;
      }

      // Add to pending executions
      pending.push({ resolve, reject, fn });
      this.pendingExecutions.set(key, pending);

      // Clear existing timer
      if (this.timers.has(key)) {
        clearTimeout(this.timers.get(key));
      }

      // Set new timer
      const timer = setTimeout(async () => {
        await this.executePending(key);
      }, window);

      this.timers.set(key, timer);
    });
  }

  /**
   * Execute pending debounced functions
   * @param {string} key - Debounce key
   */
  async executePending(key) {
    const pending = this.pendingExecutions.get(key) || [];
    this.pendingExecutions.delete(key);
    this.timers.delete(key);

    if (pending.length === 0) return;

    // Execute the most recent function (debounce behavior)
    const latest = pending[pending.length - 1];

    try {
      const result = await latest.fn();

      // Resolve all pending promises with the same result
      pending.forEach(p => p.resolve({
        ...result,
        debounced: true,
        debouncedCount: pending.length
      }));

    } catch (error) {
      // Reject all pending promises
      pending.forEach(p => p.reject(error));
    }
  }

  /**
   * Get debouncer status
   * @returns {Object} Status information
   */
  getStatus() {
    return {
      activeTimers: this.timers.size,
      pendingExecutions: Array.from(this.pendingExecutions.entries()).map(([key, pending]) => ({
        key,
        count: pending.length
      }))
    };
  }
}

/**
 * Hook Execution Queue
 * Manages concurrent hook execution limits
 */
class HookExecutionQueue {
  constructor(maxConcurrent = 10) {
    this.maxConcurrent = maxConcurrent;
    this.activeCount = 0;
    this.queue = [];
  }

  /**
   * Execute function with concurrency limit
   * @param {Function} fn - Function to execute
   * @returns {Promise<any>} Execution result
   */
  async execute(fn) {
    return new Promise((resolve, reject) => {
      this.queue.push({ fn, resolve, reject });
      this.processQueue();
    });
  }

  /**
   * Process the execution queue
   */
  async processQueue() {
    if (this.activeCount >= this.maxConcurrent || this.queue.length === 0) {
      return;
    }

    const { fn, resolve, reject } = this.queue.shift();
    this.activeCount++;

    try {
      const result = await fn();
      resolve(result);
    } catch (error) {
      reject(error);
    } finally {
      this.activeCount--;
      setImmediate(() => this.processQueue());
    }
  }

  /**
   * Wait for all executions to complete
   * @returns {Promise} Drain promise
   */
  async drain() {
    while (this.activeCount > 0 || this.queue.length > 0) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }

  /**
   * Get queue size
   * @returns {number} Number of queued executions
   */
  get queueSize() {
    return this.queue.length;
  }
}

/**
 * Health Monitor
 * Monitors hook execution health and performance
 */
class HealthMonitor {
  constructor() {
    this.metrics = new Map();
    this.monitoringInterval = null;
  }

  /**
   * Start health monitoring
   */
  start() {
    this.monitoringInterval = setInterval(() => {
      this.checkHealth();
    }, 5000); // Check every 5 seconds
  }

  /**
   * Stop health monitoring
   */
  stop() {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }
  }

  /**
   * Record hook execution
   * @param {string} hookName - Hook name
   * @param {Object} execution - Execution data
   */
  recordExecution(hookName, execution) {
    if (!this.metrics.has(hookName)) {
      this.metrics.set(hookName, []);
    }

    const hookMetrics = this.metrics.get(hookName);
    hookMetrics.push(execution);

    // Keep only last 100 executions
    if (hookMetrics.length > 100) {
      hookMetrics.shift();
    }
  }

  /**
   * Check hook health
   */
  checkHealth() {
    for (const [hookName, executions] of this.metrics) {
      const recentExecutions = executions.filter(
        exec => Date.now() - exec.timestamp < 60000 // Last minute
      );

      if (recentExecutions.length === 0) continue;

      const errorRate = recentExecutions.filter(exec => !exec.success).length / recentExecutions.length;
      const avgDuration = recentExecutions.reduce((sum, exec) => sum + exec.duration, 0) / recentExecutions.length;

      // Alert on high error rate
      if (errorRate > 0.1) { // > 10%
        console.warn(`[HealthMonitor] High error rate for ${hookName}: ${(errorRate * 100).toFixed(1)}%`);
      }

      // Alert on slow performance
      if (avgDuration > 5) { // > 5ms average
        console.warn(`[HealthMonitor] Slow performance for ${hookName}: ${avgDuration.toFixed(1)}ms average`);
      }
    }
  }

  /**
   * Get health status
   * @returns {Object} Health status
   */
  getHealthStatus() {
    const status = {};

    for (const [hookName, executions] of this.metrics) {
      const recentExecutions = executions.filter(
        exec => Date.now() - exec.timestamp < 60000
      );

      if (recentExecutions.length === 0) {
        status[hookName] = { status: 'unknown', executions: 0 };
        continue;
      }

      const errorRate = recentExecutions.filter(exec => !exec.success).length / recentExecutions.length;
      const avgDuration = recentExecutions.reduce((sum, exec) => sum + exec.duration, 0) / recentExecutions.length;

      let healthStatus = 'healthy';
      if (errorRate > 0.1 || avgDuration > 10) {
        healthStatus = 'unhealthy';
      } else if (errorRate > 0.05 || avgDuration > 5) {
        healthStatus = 'degraded';
      }

      status[hookName] = {
        status: healthStatus,
        executions: recentExecutions.length,
        errorRate: errorRate * 100,
        avgDuration
      };
    }

    return status;
  }
}

module.exports = {
  HookLifecycleManager,
  HookDebouncer,
  HookExecutionQueue,
  HealthMonitor
};