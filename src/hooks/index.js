/**
 * Visual Engine Plugin - Hook System Integration
 *
 * Main entry point for the Visual Engine Plugin Hook System
 * Integrates with Claude-Flow agent lifecycle events for automatic visual processing
 */

const { HookLifecycleManager } = require('./hook-lifecycle');
const { PerformanceMonitor } = require('./performance-monitor');
const { EventEmitter } = require('events');

/**
 * Visual Engine Hook System
 * Main coordinator for plugin hooks and lifecycle management
 */
class VisualEngineHookSystem extends EventEmitter {
  constructor(config = {}) {
    super();

    this.config = {
      namespace: 'visual-engine',
      performance: {
        monitoringEnabled: true,
        sampleRate: 1.0
      },
      lifecycle: {
        maxConcurrentHooks: 10,
        defaultTimeout: 500,
        debounceEnabled: true
      },
      ...config
    };

    // Initialize components
    this.lifecycleManager = new HookLifecycleManager(this.config.lifecycle);
    this.performanceMonitor = new PerformanceMonitor(this.config.performance);

    // System state
    this.initialized = false;
    this.systemContext = null;

    this.setupEventListeners();
  }

  /**
   * Initialize the hook system
   * @param {Object} systemContext - System context with agentDB, session, etc.
   * @returns {Promise<void>}
   */
  async initialize(systemContext) {
    if (this.initialized) {
      throw new Error('Hook system already initialized');
    }

    this.systemContext = systemContext;

    try {
      console.log('[VisualEngineHookSystem] Initializing hook system...');

      // Initialize lifecycle manager
      await this.lifecycleManager.initialize(systemContext);

      // Setup performance monitoring if enabled
      if (this.config.performance.monitoringEnabled) {
        this.setupPerformanceMonitoring();
      }

      this.initialized = true;
      this.emit('initialized');

      console.log('[VisualEngineHookSystem] Hook system initialized successfully');

    } catch (error) {
      console.error('[VisualEngineHookSystem] Initialization failed:', error);
      throw error;
    }
  }

  /**
   * Setup performance monitoring integration
   */
  setupPerformanceMonitoring() {
    // Monitor hook executions for performance
    this.lifecycleManager.on('hookExecuted', (data) => {
      this.performanceMonitor.recordExecution(data.eventType, {
        duration: data.duration,
        success: data.result.success,
        error: data.result.error,
        timestamp: Date.now()
      });
    });

    // Handle performance alerts
    this.performanceMonitor.on('criticalPerformance', (alert) => {
      console.warn(`[Performance] CRITICAL: ${alert.hookName} took ${alert.duration.toFixed(2)}ms (target: ${alert.target}ms)`);
      this.emit('performanceAlert', alert);
    });

    this.performanceMonitor.on('performanceWarning', (alert) => {
      console.warn(`[Performance] WARNING: ${alert.hookName} took ${alert.duration.toFixed(2)}ms (target: ${alert.target}ms)`);
      this.emit('performanceWarning', alert);
    });

    this.performanceMonitor.on('bottlenecksDetected', (data) => {
      console.warn(`[Performance] Bottlenecks detected in ${data.hookName}:`, data.bottlenecks);
      this.emit('bottlenecksDetected', data);
    });
  }

  /**
   * Setup event listeners between components
   */
  setupEventListeners() {
    // Forward lifecycle events
    this.lifecycleManager.on('initialized', () => {
      this.emit('lifecycleInitialized');
    });

    this.lifecycleManager.on('hookExecuted', (data) => {
      this.emit('hookExecuted', data);
    });

    // Handle system shutdown
    process.on('SIGTERM', () => this.shutdown());
    process.on('SIGINT', () => this.shutdown());
  }

  /**
   * Register Claude-Flow lifecycle event hooks
   * This method should be called by the main plugin to integrate with Claude-Flow
   */
  registerClaudeFlowHooks() {
    if (!this.initialized) {
      throw new Error('Hook system not initialized');
    }

    console.log('[VisualEngineHookSystem] Registering Claude-Flow lifecycle hooks...');

    // Note: In a real implementation, these would integrate with Claude-Flow's actual hook system
    // For now, we're defining the interface that would be used

    return {
      // File upload hook
      'post-file-upload': async (fileData) => {
        return this.triggerHook('post-file-upload', fileData);
      },

      // Agent task hook
      'pre-agent-task': async (taskData) => {
        return this.triggerHook('pre-agent-task', taskData);
      },

      // Visual analysis hook
      'post-visual-analysis': async (analysisData) => {
        return this.triggerHook('post-visual-analysis', analysisData);
      },

      // Agent spawn hook
      'pre-agent-spawn': async (spawnData) => {
        return this.triggerHook('pre-agent-spawn', spawnData);
      }
    };
  }

  /**
   * Trigger a hook event
   * @param {string} hookName - Name of the hook
   * @param {Object} eventData - Event data
   * @returns {Promise<Object>} Hook execution result
   */
  async triggerHook(hookName, eventData = {}) {
    if (!this.initialized) {
      return {
        success: false,
        error: 'Hook system not initialized'
      };
    }

    const measurementId = this.performanceMonitor.startMeasurement(hookName, `ctx_${Date.now()}`);

    try {
      const result = await this.lifecycleManager.triggerHook(hookName, eventData);

      const duration = this.performanceMonitor.endMeasurement(measurementId, result);
      result.executionTime = duration;

      return result;

    } catch (error) {
      this.performanceMonitor.endMeasurement(measurementId, { success: false, error: error.message });
      throw error;
    }
  }

  /**
   * Execute multiple hooks in sequence
   * @param {Array} hookNames - Array of hook names to execute
   * @param {Object} eventData - Event data for all hooks
   * @returns {Promise<Array>} Array of execution results
   */
  async executeHookSequence(hookNames, eventData) {
    if (!this.initialized) {
      throw new Error('Hook system not initialized');
    }

    return this.lifecycleManager.executeHookSequence(hookNames, eventData);
  }

  /**
   * Execute multiple hooks in parallel
   * @param {Array} hookNames - Array of hook names to execute
   * @param {Object} eventData - Event data for all hooks
   * @returns {Promise<Array>} Array of execution results
   */
  async executeHookParallel(hookNames, eventData) {
    if (!this.initialized) {
      throw new Error('Hook system not initialized');
    }

    return this.lifecycleManager.executeHookParallel(hookNames, eventData);
  }

  /**
   * Get comprehensive system status
   * @returns {Object} System status including performance and health
   */
  getSystemStatus() {
    const lifecycleStatus = this.lifecycleManager.getStatus();
    const performanceReport = this.config.performance.monitoringEnabled
      ? this.performanceMonitor.getPerformanceReport()
      : null;

    return {
      initialized: this.initialized,
      namespace: this.config.namespace,
      timestamp: new Date().toISOString(),

      // Lifecycle status
      lifecycle: lifecycleStatus,

      // Performance status
      performance: performanceReport ? {
        systemHealth: performanceReport.systemHealth,
        summary: performanceReport.summary,
        realtimeStats: this.performanceMonitor.getRealTimeStats()
      } : null,

      // System health
      health: this.getHealthStatus()
    };
  }

  /**
   * Get overall system health status
   * @returns {Object} Health status
   */
  getHealthStatus() {
    const lifecycleHealth = this.lifecycleManager.getStatus().health;

    let overallHealth = 'healthy';
    let issues = [];

    // Check lifecycle health
    if (lifecycleHealth) {
      for (const [hookName, health] of Object.entries(lifecycleHealth)) {
        if (health.status === 'unhealthy') {
          overallHealth = 'critical';
          issues.push(`Hook ${hookName} is unhealthy (${health.errorRate.toFixed(1)}% error rate)`);
        } else if (health.status === 'degraded' && overallHealth === 'healthy') {
          overallHealth = 'degraded';
          issues.push(`Hook ${hookName} is degraded (${health.avgDuration.toFixed(1)}ms avg duration)`);
        }
      }
    }

    // Check performance health if monitoring enabled
    if (this.config.performance.monitoringEnabled) {
      const perfReport = this.performanceMonitor.getPerformanceReport();
      if (perfReport.systemHealth === 'critical') {
        overallHealth = 'critical';
        issues.push(`${perfReport.summary.criticalHooks} critical performance issues detected`);
      } else if (perfReport.systemHealth === 'degraded' && overallHealth === 'healthy') {
        overallHealth = 'degraded';
        issues.push(`${perfReport.summary.degradedHooks} performance degradation issues detected`);
      }
    }

    return {
      status: overallHealth,
      issues,
      checkedAt: new Date().toISOString()
    };
  }

  /**
   * Get performance metrics for a specific hook
   * @param {string} hookName - Name of the hook
   * @returns {Object|null} Performance metrics or null if not found
   */
  getHookPerformanceMetrics(hookName) {
    if (!this.config.performance.monitoringEnabled) {
      return null;
    }

    const report = this.performanceMonitor.getPerformanceReport();
    return report.hooks[hookName] || null;
  }

  /**
   * Get optimization recommendations
   * @param {string} hookName - Hook name (optional)
   * @returns {Object} Optimization recommendations
   */
  getOptimizationRecommendations(hookName = null) {
    if (!this.config.performance.monitoringEnabled) {
      return {};
    }

    return this.performanceMonitor.generateOptimizationRecommendations(hookName);
  }

  /**
   * Reset performance data
   * @param {string} hookName - Hook name (optional, resets all if not specified)
   */
  resetPerformanceData(hookName = null) {
    if (this.config.performance.monitoringEnabled) {
      this.performanceMonitor.resetPerformanceData(hookName);
    }
  }

  /**
   * Graceful shutdown of the hook system
   * @returns {Promise<void>}
   */
  async shutdown() {
    if (!this.initialized) {
      return;
    }

    console.log('[VisualEngineHookSystem] Shutting down hook system...');

    try {
      // Shutdown lifecycle manager
      await this.lifecycleManager.gracefulShutdown();

      // Cleanup performance monitor
      if (this.config.performance.monitoringEnabled) {
        this.performanceMonitor.destroy();
      }

      this.initialized = false;
      this.emit('shutdown');

      console.log('[VisualEngineHookSystem] Hook system shutdown complete');

    } catch (error) {
      console.error('[VisualEngineHookSystem] Shutdown error:', error);
      throw error;
    }
  }

  /**
   * Create a hook system instance for testing
   * @param {Object} mockSystemContext - Mock system context for testing
   * @returns {VisualEngineHookSystem} Test instance
   */
  static createTestInstance(mockSystemContext = {}) {
    const testSystem = new VisualEngineHookSystem({
      performance: { monitoringEnabled: false },
      lifecycle: { maxConcurrentHooks: 5, defaultTimeout: 100 }
    });

    // Mock system context
    const defaultMockContext = {
      agentDB: {
        store: async () => ({ success: true }),
        retrieve: async () => null,
        search: async () => [],
        list: async () => []
      },
      session: {
        id: 'test-session',
        projectId: 'test-project',
        getData: () => null,
        hasData: () => false
      }
    };

    testSystem.systemContext = { ...defaultMockContext, ...mockSystemContext };
    testSystem.initialized = true;

    return testSystem;
  }
}

/**
 * Create and export a singleton instance
 * This can be imported and used throughout the plugin
 */
let hookSystemInstance = null;

/**
 * Get the hook system singleton instance
 * @param {Object} config - Configuration options (only used on first call)
 * @returns {VisualEngineHookSystem} Hook system instance
 */
function getHookSystem(config = {}) {
  if (!hookSystemInstance) {
    hookSystemInstance = new VisualEngineHookSystem(config);
  }
  return hookSystemInstance;
}

/**
 * Initialize the hook system singleton
 * @param {Object} systemContext - System context
 * @param {Object} config - Configuration options
 * @returns {Promise<VisualEngineHookSystem>} Initialized hook system
 */
async function initializeHookSystem(systemContext, config = {}) {
  const hookSystem = getHookSystem(config);

  if (!hookSystem.initialized) {
    await hookSystem.initialize(systemContext);
  }

  return hookSystem;
}

module.exports = {
  VisualEngineHookSystem,
  getHookSystem,
  initializeHookSystem
};