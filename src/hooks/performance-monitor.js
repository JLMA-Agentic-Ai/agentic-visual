/**
 * Visual Engine Plugin - Performance Monitor
 *
 * Monitors hook execution performance and provides optimization recommendations
 * Tracks performance against <0.5ms execution targets with detailed analytics
 */

const EventEmitter = require('events');
const { performance, PerformanceObserver } = require('perf_hooks');

/**
 * Performance Monitor for Hook System
 * Tracks execution times, identifies bottlenecks, and optimizes hook performance
 */
class PerformanceMonitor extends EventEmitter {
  constructor(config = {}) {
    super();

    this.config = {
      sampleRate: 1.0,           // Sample 100% of executions
      historySize: 1000,         // Keep 1000 recent measurements
      alertThresholds: {
        'post-file-upload': 0.5,  // 0.5ms target
        'pre-agent-task': 0.3,    // 0.3ms target
        'post-visual-analysis': 0.1, // 0.1ms target
        'pre-agent-spawn': 0.2    // 0.2ms target
      },
      performanceTargets: {
        'post-file-upload': { target: 0.5, critical: 2.0 },
        'pre-agent-task': { target: 0.3, critical: 1.0 },
        'post-visual-analysis': { target: 0.1, critical: 0.5 },
        'pre-agent-spawn': { target: 0.2, critical: 0.8 }
      },
      ...config
    };

    // Performance data storage
    this.executionHistory = new Map();
    this.performanceMetrics = new Map();
    this.bottleneckAnalysis = new Map();

    // Real-time monitoring
    this.realtimeStats = new Map();
    this.performanceObserver = null;

    // Optimization tracking
    this.optimizations = new Map();
    this.performanceTrends = new Map();

    this.initializePerformanceObserver();
  }

  /**
   * Initialize Node.js Performance Observer
   */
  initializePerformanceObserver() {
    this.performanceObserver = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.name.startsWith('visual-engine-hook:')) {
          this.recordPerformanceEntry(entry);
        }
      }
    });

    this.performanceObserver.observe({ entryTypes: ['measure'] });
  }

  /**
   * Start performance measurement for a hook
   * @param {string} hookName - Name of the hook
   * @param {string} contextId - Hook execution context ID
   * @returns {string} Measurement ID
   */
  startMeasurement(hookName, contextId) {
    const measurementId = `${hookName}-${contextId}`;
    const markName = `visual-engine-hook:${measurementId}-start`;

    performance.mark(markName);

    // Initialize real-time stats if needed
    if (!this.realtimeStats.has(hookName)) {
      this.realtimeStats.set(hookName, {
        activeExecutions: 0,
        totalExecutions: 0,
        totalDuration: 0,
        errors: 0
      });
    }

    const stats = this.realtimeStats.get(hookName);
    stats.activeExecutions++;
    stats.totalExecutions++;

    return measurementId;
  }

  /**
   * End performance measurement for a hook
   * @param {string} measurementId - Measurement ID from startMeasurement
   * @param {Object} result - Hook execution result
   * @returns {number} Execution duration in milliseconds
   */
  endMeasurement(measurementId, result = {}) {
    const [hookName] = measurementId.split('-');
    const startMarkName = `visual-engine-hook:${measurementId}-start`;
    const endMarkName = `visual-engine-hook:${measurementId}-end`;
    const measureName = `visual-engine-hook:${measurementId}`;

    performance.mark(endMarkName);
    performance.measure(measureName, startMarkName, endMarkName);

    // Update real-time stats
    const stats = this.realtimeStats.get(hookName);
    if (stats) {
      stats.activeExecutions--;
      if (!result.success) {
        stats.errors++;
      }
    }

    // Get the measured duration
    const entries = performance.getEntriesByName(measureName);
    const duration = entries.length > 0 ? entries[0].duration : 0;

    // Clean up marks and measures
    performance.clearMarks(startMarkName);
    performance.clearMarks(endMarkName);
    performance.clearMeasures(measureName);

    return duration;
  }

  /**
   * Record a performance entry from PerformanceObserver
   * @param {PerformanceEntry} entry - Performance entry
   */
  recordPerformanceEntry(entry) {
    const hookName = this.extractHookNameFromEntry(entry);
    if (!hookName) return;

    this.recordExecution(hookName, {
      duration: entry.duration,
      timestamp: entry.startTime + performance.timeOrigin,
      source: 'performance-observer'
    });
  }

  /**
   * Extract hook name from performance entry
   * @param {PerformanceEntry} entry - Performance entry
   * @returns {string|null} Hook name or null
   */
  extractHookNameFromEntry(entry) {
    const match = entry.name.match(/^visual-engine-hook:([^-]+)-/);
    return match ? match[1] : null;
  }

  /**
   * Record hook execution performance
   * @param {string} hookName - Name of the hook
   * @param {Object} execution - Execution data
   */
  recordExecution(hookName, execution) {
    // Skip if not sampling
    if (Math.random() > this.config.sampleRate) {
      return;
    }

    // Initialize history for hook
    if (!this.executionHistory.has(hookName)) {
      this.executionHistory.set(hookName, []);
    }

    const history = this.executionHistory.get(hookName);
    const executionData = {
      duration: execution.duration,
      timestamp: execution.timestamp || Date.now(),
      success: execution.success !== false,
      error: execution.error,
      contextSize: execution.contextSize,
      source: execution.source || 'manual'
    };

    history.push(executionData);

    // Maintain history size limit
    if (history.length > this.config.historySize) {
      history.shift();
    }

    // Update real-time stats
    const stats = this.realtimeStats.get(hookName);
    if (stats) {
      stats.totalDuration += execution.duration;
    }

    // Analyze performance immediately
    this.analyzeExecution(hookName, executionData);

    // Emit performance event
    this.emit('executionRecorded', {
      hookName,
      execution: executionData
    });
  }

  /**
   * Analyze individual execution performance
   * @param {string} hookName - Hook name
   * @param {Object} execution - Execution data
   */
  analyzeExecution(hookName, execution) {
    const target = this.config.performanceTargets[hookName];
    if (!target) return;

    // Check against performance targets
    if (execution.duration > target.critical) {
      this.emit('criticalPerformance', {
        hookName,
        duration: execution.duration,
        target: target.critical,
        execution
      });
    } else if (execution.duration > target.target) {
      this.emit('performanceWarning', {
        hookName,
        duration: execution.duration,
        target: target.target,
        execution
      });
    }

    // Update performance metrics
    this.updatePerformanceMetrics(hookName);

    // Detect bottlenecks
    this.detectBottlenecks(hookName);
  }

  /**
   * Update performance metrics for a hook
   * @param {string} hookName - Hook name
   */
  updatePerformanceMetrics(hookName) {
    const history = this.executionHistory.get(hookName) || [];
    if (history.length === 0) return;

    // Calculate metrics from recent executions (last 100)
    const recentHistory = history.slice(-100);
    const durations = recentHistory.map(exec => exec.duration);
    const successfulExecutions = recentHistory.filter(exec => exec.success);

    // Sort for percentile calculations
    const sortedDurations = [...durations].sort((a, b) => a - b);

    const metrics = {
      hookName,
      sampleCount: recentHistory.length,
      successCount: successfulExecutions.length,
      errorCount: recentHistory.length - successfulExecutions.length,
      errorRate: (recentHistory.length - successfulExecutions.length) / recentHistory.length,

      // Duration metrics
      average: durations.reduce((sum, d) => sum + d, 0) / durations.length,
      median: this.calculatePercentile(sortedDurations, 50),
      min: sortedDurations[0],
      max: sortedDurations[sortedDurations.length - 1],

      // Percentiles
      p95: this.calculatePercentile(sortedDurations, 95),
      p99: this.calculatePercentile(sortedDurations, 99),

      // Performance status
      meetsTarget: this.calculatePercentile(sortedDurations, 95) <= (this.config.performanceTargets[hookName]?.target || 1),
      withinCritical: this.calculatePercentile(sortedDurations, 99) <= (this.config.performanceTargets[hookName]?.critical || 5),

      // Trends
      trend: this.calculateTrend(hookName, durations),

      lastUpdated: Date.now()
    };

    this.performanceMetrics.set(hookName, metrics);
  }

  /**
   * Calculate percentile from sorted array
   * @param {Array} sortedArray - Sorted array of values
   * @param {number} percentile - Percentile to calculate (0-100)
   * @returns {number} Percentile value
   */
  calculatePercentile(sortedArray, percentile) {
    if (sortedArray.length === 0) return 0;

    const index = (percentile / 100) * (sortedArray.length - 1);
    const lower = Math.floor(index);
    const upper = Math.ceil(index);

    if (lower === upper) {
      return sortedArray[lower];
    }

    return sortedArray[lower] + (sortedArray[upper] - sortedArray[lower]) * (index - lower);
  }

  /**
   * Calculate performance trend
   * @param {string} hookName - Hook name
   * @param {Array} recentDurations - Recent duration measurements
   * @returns {string} Trend direction ('improving', 'degrading', 'stable')
   */
  calculateTrend(hookName, recentDurations) {
    if (recentDurations.length < 20) return 'insufficient-data';

    // Compare first half vs second half
    const midpoint = Math.floor(recentDurations.length / 2);
    const firstHalf = recentDurations.slice(0, midpoint);
    const secondHalf = recentDurations.slice(midpoint);

    const firstAvg = firstHalf.reduce((sum, d) => sum + d, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((sum, d) => sum + d, 0) / secondHalf.length;

    const change = (secondAvg - firstAvg) / firstAvg;

    if (change < -0.1) return 'improving';      // > 10% improvement
    if (change > 0.1) return 'degrading';      // > 10% degradation
    return 'stable';
  }

  /**
   * Detect performance bottlenecks
   * @param {string} hookName - Hook name
   */
  detectBottlenecks(hookName) {
    const metrics = this.performanceMetrics.get(hookName);
    if (!metrics) return;

    const bottlenecks = [];

    // High average execution time
    const target = this.config.performanceTargets[hookName];
    if (target && metrics.average > target.target * 2) {
      bottlenecks.push({
        type: 'high-average',
        severity: 'high',
        message: `Average execution time (${metrics.average.toFixed(2)}ms) is more than 2x the target (${target.target}ms)`,
        metric: metrics.average,
        target: target.target
      });
    }

    // High P95 latency
    if (target && metrics.p95 > target.target * 3) {
      bottlenecks.push({
        type: 'high-p95',
        severity: 'medium',
        message: `P95 latency (${metrics.p95.toFixed(2)}ms) is more than 3x the target (${target.target}ms)`,
        metric: metrics.p95,
        target: target.target
      });
    }

    // High error rate
    if (metrics.errorRate > 0.05) {
      bottlenecks.push({
        type: 'high-error-rate',
        severity: 'high',
        message: `Error rate (${(metrics.errorRate * 100).toFixed(1)}%) exceeds 5% threshold`,
        metric: metrics.errorRate,
        threshold: 0.05
      });
    }

    // Degrading trend
    if (metrics.trend === 'degrading') {
      bottlenecks.push({
        type: 'degrading-performance',
        severity: 'medium',
        message: 'Performance is degrading over time',
        trend: metrics.trend
      });
    }

    // Update bottleneck analysis
    if (bottlenecks.length > 0) {
      this.bottleneckAnalysis.set(hookName, {
        detectedAt: Date.now(),
        bottlenecks,
        metrics: { ...metrics }
      });

      this.emit('bottlenecksDetected', {
        hookName,
        bottlenecks
      });
    }
  }

  /**
   * Generate optimization recommendations
   * @param {string} hookName - Hook name (optional, generates for all if not specified)
   * @returns {Object} Optimization recommendations
   */
  generateOptimizationRecommendations(hookName = null) {
    const recommendations = {};

    const hooksToAnalyze = hookName ? [hookName] : Array.from(this.performanceMetrics.keys());

    for (const hook of hooksToAnalyze) {
      const metrics = this.performanceMetrics.get(hook);
      const bottlenecks = this.bottleneckAnalysis.get(hook);

      if (!metrics) continue;

      const hookRecommendations = [];

      // Performance-based recommendations
      const target = this.config.performanceTargets[hook];
      if (target) {
        if (metrics.average > target.target) {
          hookRecommendations.push({
            type: 'performance',
            priority: 'high',
            title: 'Optimize hook execution time',
            description: `Average execution time (${metrics.average.toFixed(2)}ms) exceeds target (${target.target}ms)`,
            suggestions: [
              'Profile hook code to identify slow operations',
              'Consider caching frequently accessed data',
              'Optimize database queries and AgentDB operations',
              'Implement lazy loading where possible'
            ]
          });
        }

        if (metrics.p95 > target.target * 2) {
          hookRecommendations.push({
            type: 'latency',
            priority: 'medium',
            title: 'Reduce P95 latency spikes',
            description: `P95 latency (${metrics.p95.toFixed(2)}ms) indicates occasional slow executions`,
            suggestions: [
              'Implement request timeout handling',
              'Add circuit breaker pattern',
              'Optimize worst-case execution paths',
              'Consider async processing for heavy operations'
            ]
          });
        }
      }

      // Error-based recommendations
      if (metrics.errorRate > 0.02) {
        hookRecommendations.push({
          type: 'reliability',
          priority: 'high',
          title: 'Improve error handling',
          description: `Error rate (${(metrics.errorRate * 100).toFixed(1)}%) suggests reliability issues`,
          suggestions: [
            'Add more comprehensive error handling',
            'Implement retry logic with exponential backoff',
            'Improve input validation',
            'Add graceful degradation patterns'
          ]
        });
      }

      // Trend-based recommendations
      if (metrics.trend === 'degrading') {
        hookRecommendations.push({
          type: 'trend',
          priority: 'medium',
          title: 'Address performance degradation',
          description: 'Performance is degrading over time',
          suggestions: [
            'Investigate memory leaks',
            'Review recent code changes',
            'Check for resource contention',
            'Monitor system resource usage'
          ]
        });
      }

      recommendations[hook] = hookRecommendations;
    }

    return recommendations;
  }

  /**
   * Get comprehensive performance report
   * @returns {Object} Performance report
   */
  getPerformanceReport() {
    const report = {
      generatedAt: new Date().toISOString(),
      summary: {
        totalHooks: this.performanceMetrics.size,
        performingHooks: 0,
        degradedHooks: 0,
        criticalHooks: 0
      },
      hooks: {},
      systemHealth: 'healthy',
      recommendations: this.generateOptimizationRecommendations()
    };

    // Analyze each hook
    for (const [hookName, metrics] of this.performanceMetrics) {
      const target = this.config.performanceTargets[hookName];

      let status = 'unknown';
      if (target) {
        if (metrics.p95 <= target.target) {
          status = 'healthy';
          report.summary.performingHooks++;
        } else if (metrics.p95 <= target.critical) {
          status = 'degraded';
          report.summary.degradedHooks++;
        } else {
          status = 'critical';
          report.summary.criticalHooks++;
        }
      }

      report.hooks[hookName] = {
        status,
        metrics: { ...metrics },
        bottlenecks: this.bottleneckAnalysis.get(hookName)?.bottlenecks || [],
        realtimeStats: this.realtimeStats.get(hookName) || {}
      };
    }

    // Determine system health
    if (report.summary.criticalHooks > 0) {
      report.systemHealth = 'critical';
    } else if (report.summary.degradedHooks > 0) {
      report.systemHealth = 'degraded';
    }

    return report;
  }

  /**
   * Get real-time performance statistics
   * @returns {Object} Real-time stats
   */
  getRealTimeStats() {
    const stats = {};

    for (const [hookName, realtimeData] of this.realtimeStats) {
      const metrics = this.performanceMetrics.get(hookName);

      stats[hookName] = {
        activeExecutions: realtimeData.activeExecutions,
        totalExecutions: realtimeData.totalExecutions,
        totalDuration: realtimeData.totalDuration,
        errors: realtimeData.errors,
        averageDuration: realtimeData.totalExecutions > 0
          ? realtimeData.totalDuration / realtimeData.totalExecutions
          : 0,
        errorRate: realtimeData.totalExecutions > 0
          ? realtimeData.errors / realtimeData.totalExecutions
          : 0,
        currentMetrics: metrics ? {
          p95: metrics.p95,
          average: metrics.average,
          trend: metrics.trend
        } : null
      };
    }

    return stats;
  }

  /**
   * Reset performance data
   * @param {string} hookName - Hook name (optional, resets all if not specified)
   */
  resetPerformanceData(hookName = null) {
    if (hookName) {
      this.executionHistory.delete(hookName);
      this.performanceMetrics.delete(hookName);
      this.bottleneckAnalysis.delete(hookName);
      this.realtimeStats.delete(hookName);
    } else {
      this.executionHistory.clear();
      this.performanceMetrics.clear();
      this.bottleneckAnalysis.clear();
      this.realtimeStats.clear();
    }
  }

  /**
   * Cleanup and destroy monitor
   */
  destroy() {
    if (this.performanceObserver) {
      this.performanceObserver.disconnect();
      this.performanceObserver = null;
    }

    this.removeAllListeners();
    this.resetPerformanceData();
  }
}

module.exports = {
  PerformanceMonitor
};