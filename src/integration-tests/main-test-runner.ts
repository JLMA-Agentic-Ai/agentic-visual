/**
 * Main Integration Test Runner
 *
 * Orchestrates all integration validation tests:
 * - Cross-agent integration testing
 * - Performance benchmarking
 * - Error scenario validation
 * - Demo workflow execution
 * - Comprehensive reporting
 */

import { EventEmitter } from 'events';
import fs from 'fs/promises';
import path from 'path';
import { IntegrationTestSuite, IntegrationTestResult } from './integration-test-suite';
import { PerformanceBenchmarkSuite, BenchmarkResult, ComponentBenchmark } from './performance-benchmark';
import { ErrorScenarioTestSuite, ErrorTestResult, ComponentFailureTest } from './error-scenario-tests';
import { DemoWorkflowSuite, WorkflowResult } from './demo-workflows';

interface TestSuiteResults {
  suiteName: string;
  executionTime: number;
  success: boolean;
  results: any;
  error?: string;
}

interface ComprehensiveReport {
  testExecution: {
    timestamp: string;
    totalDuration: number;
    overallSuccess: boolean;
    testSuitesRun: number;
    testSuitesPassed: number;
  };
  integrationResults: {
    agentIntegrations: IntegrationTestResult[];
    integrationMatrix: Record<string, boolean>;
    recommendations: string[];
  };
  performanceResults: {
    components: ComponentBenchmark[];
    systemHealth: string;
    criticalIssues: number;
    performanceScore: number;
  };
  errorResilienceResults: {
    componentFailures: ComponentFailureTest[];
    isolationScore: number;
    recoveryScore: number;
    overallRating: string;
  };
  demoWorkflowResults: {
    workflows: WorkflowResult[];
    userGuide: string[];
    performanceTargetsMet: Record<string, boolean>;
  };
  systemValidation: {
    allComponentsIntegrated: boolean;
    performanceTargetsmet: boolean;
    errorResilienceAdequate: boolean;
    workflowsOperational: boolean;
    readyForProduction: boolean;
  };
  recommendations: {
    immediate: string[];
    longTerm: string[];
    optimization: string[];
  };
}

export class MainTestRunner extends EventEmitter {
  private integrationSuite: IntegrationTestSuite;
  private performanceSuite: PerformanceBenchmarkSuite;
  private errorSuite: ErrorScenarioTestSuite;
  private demoSuite: DemoWorkflowSuite;
  private results: TestSuiteResults[] = [];

  constructor() {
    super();
    this.integrationSuite = new IntegrationTestSuite();
    this.performanceSuite = new PerformanceBenchmarkSuite();
    this.errorSuite = new ErrorScenarioTestSuite();
    this.demoSuite = new DemoWorkflowSuite();
  }

  /**
   * Run complete integration validation test suite
   */
  async runCompleteValidation(): Promise<ComprehensiveReport> {
    console.log('🚀 Starting Comprehensive Cross-Agent Integration Validation');
    console.log('=' .repeat(80));

    const overallStartTime = performance.now();
    let overallSuccess = true;

    try {
      // Initialize all test suites
      await this.initializeAllSuites();

      // Run all test suites in sequence
      const testSuitePromises = [
        this.runIntegrationTests(),
        this.runPerformanceBenchmarks(),
        this.runErrorScenarioTests(),
        this.runDemoWorkflows()
      ];

      const suiteResults = await Promise.allSettled(testSuitePromises);

      // Process results
      for (const [index, result] of suiteResults.entries()) {
        if (result.status === 'fulfilled') {
          this.results.push(result.value);
        } else {
          overallSuccess = false;
          this.results.push({
            suiteName: this.getSuiteName(index),
            executionTime: 0,
            success: false,
            results: null,
            error: result.reason?.message || 'Unknown error'
          });
        }
      }

      // Generate comprehensive report
      const report = await this.generateComprehensiveReport(overallStartTime, overallSuccess);

      // Save detailed results
      await this.saveDetailedResults(report);

      // Output summary
      this.outputSummary(report);

      return report;

    } catch (error) {
      console.error('❌ Critical test runner failure:', error);
      throw error;
    } finally {
      await this.cleanupAllSuites();
    }
  }

  /**
   * Initialize all test suites
   */
  private async initializeAllSuites(): Promise<void> {
    console.log('🔧 Initializing test suites...');

    const initPromises = [
      this.integrationSuite.initialize(),
      this.performanceSuite.initialize(),
      this.errorSuite.initialize(),
      this.demoSuite.initialize()
    ];

    await Promise.all(initPromises);
    console.log('✅ All test suites initialized');
  }

  /**
   * Run integration tests
   */
  private async runIntegrationTests(): Promise<TestSuiteResults> {
    console.log('\n📋 Running Integration Tests...');
    const startTime = performance.now();

    try {
      const results = await Promise.all([
        this.integrationSuite.testPluginToProcessingIntegration(),
        this.integrationSuite.testProcessingToStorageIntegration(),
        this.integrationSuite.testStorageToHookIntegration(),
        this.integrationSuite.testPluginToHookIntegration(),
        ...await this.integrationSuite.testEndToEndWorkflows()
      ]);

      const report = this.integrationSuite.generateIntegrationReport();
      const executionTime = performance.now() - startTime;

      console.log(`✅ Integration tests completed in ${executionTime.toFixed(2)}ms`);

      return {
        suiteName: 'Integration Tests',
        executionTime,
        success: report.summary.overallSuccess,
        results: { testResults: results, report }
      };

    } catch (error) {
      return {
        suiteName: 'Integration Tests',
        executionTime: performance.now() - startTime,
        success: false,
        results: null,
        error: error.message
      };
    }
  }

  /**
   * Run performance benchmarks
   */
  private async runPerformanceBenchmarks(): Promise<TestSuiteResults> {
    console.log('\n⚡ Running Performance Benchmarks...');
    const startTime = performance.now();

    try {
      const results = await this.performanceSuite.runComprehensiveBenchmark();
      const executionTime = performance.now() - startTime;

      const success = results.systemOverall.health !== 'critical';

      console.log(`${success ? '✅' : '❌'} Performance benchmarks completed in ${executionTime.toFixed(2)}ms`);

      return {
        suiteName: 'Performance Benchmarks',
        executionTime,
        success,
        results
      };

    } catch (error) {
      return {
        suiteName: 'Performance Benchmarks',
        executionTime: performance.now() - startTime,
        success: false,
        results: null,
        error: error.message
      };
    }
  }

  /**
   * Run error scenario tests
   */
  private async runErrorScenarioTests(): Promise<TestSuiteResults> {
    console.log('\n🔥 Running Error Scenario Tests...');
    const startTime = performance.now();

    try {
      const results = await this.errorSuite.runErrorScenarioTests();
      const executionTime = performance.now() - startTime;

      const success = results.systemResilience.overallRating !== 'critical';

      console.log(`${success ? '✅' : '❌'} Error scenario tests completed in ${executionTime.toFixed(2)}ms`);

      return {
        suiteName: 'Error Scenario Tests',
        executionTime,
        success,
        results
      };

    } catch (error) {
      return {
        suiteName: 'Error Scenario Tests',
        executionTime: performance.now() - startTime,
        success: false,
        results: null,
        error: error.message
      };
    }
  }

  /**
   * Run demo workflows
   */
  private async runDemoWorkflows(): Promise<TestSuiteResults> {
    console.log('\n🎬 Running Demo Workflows...');
    const startTime = performance.now();

    try {
      const results = await this.demoSuite.runAllDemoWorkflows();
      const executionTime = performance.now() - startTime;

      const success = results.overallMetrics.successfulWorkflows === results.overallMetrics.totalWorkflows;

      console.log(`${success ? '✅' : '❌'} Demo workflows completed in ${executionTime.toFixed(2)}ms`);

      return {
        suiteName: 'Demo Workflows',
        executionTime,
        success,
        results
      };

    } catch (error) {
      return {
        suiteName: 'Demo Workflows',
        executionTime: performance.now() - startTime,
        success: false,
        results: null,
        error: error.message
      };
    }
  }

  /**
   * Generate comprehensive test report
   */
  private async generateComprehensiveReport(
    overallStartTime: number,
    overallSuccess: boolean
  ): Promise<ComprehensiveReport> {
    const totalDuration = performance.now() - overallStartTime;
    const testSuitesRun = this.results.length;
    const testSuitesPassed = this.results.filter(r => r.success).length;

    // Extract results from each suite
    const integrationResults = this.results.find(r => r.suiteName === 'Integration Tests')?.results?.report;
    const performanceResults = this.results.find(r => r.suiteName === 'Performance Benchmarks')?.results;
    const errorResults = this.results.find(r => r.suiteName === 'Error Scenario Tests')?.results;
    const demoResults = this.results.find(r => r.suiteName === 'Demo Workflows')?.results;

    // System validation assessment
    const systemValidation = {
      allComponentsIntegrated: integrationResults?.summary?.overallSuccess || false,
      performanceTargetsmet: performanceResults?.systemOverall?.health === 'excellent' || false,
      errorResilienceAdequate: errorResults?.systemResilience?.overallRating === 'excellent' || errorResults?.systemResilience?.overallRating === 'good' || false,
      workflowsOperational: demoResults?.overallMetrics?.successfulWorkflows === demoResults?.overallMetrics?.totalWorkflows || false,
      readyForProduction: false // Will be calculated below
    };

    systemValidation.readyForProduction = Object.values(systemValidation).every(v => v === true);

    // Generate recommendations
    const recommendations = this.generateSystemRecommendations(
      integrationResults,
      performanceResults,
      errorResults,
      systemValidation
    );

    const report: ComprehensiveReport = {
      testExecution: {
        timestamp: new Date().toISOString(),
        totalDuration,
        overallSuccess: overallSuccess && systemValidation.readyForProduction,
        testSuitesRun,
        testSuitesPassed
      },
      integrationResults: {
        agentIntegrations: integrationResults?.detailedResults || [],
        integrationMatrix: integrationResults?.integrationMatrix || {},
        recommendations: integrationResults?.recommendations || []
      },
      performanceResults: {
        components: performanceResults?.components || [],
        systemHealth: performanceResults?.systemOverall?.health || 'unknown',
        criticalIssues: performanceResults?.systemOverall?.criticalIssues || 0,
        performanceScore: performanceResults?.systemOverall?.performanceScore || 0
      },
      errorResilienceResults: {
        componentFailures: errorResults?.componentFailures || [],
        isolationScore: errorResults?.systemResilience?.isolationScore || 0,
        recoveryScore: errorResults?.systemResilience?.recoveryScore || 0,
        overallRating: errorResults?.systemResilience?.overallRating || 'unknown'
      },
      demoWorkflowResults: {
        workflows: demoResults?.workflows || [],
        userGuide: demoResults?.userGuide || [],
        performanceTargetsMet: demoResults?.overallMetrics?.performanceTargetsMet || {}
      },
      systemValidation,
      recommendations
    };

    return report;
  }

  /**
   * Generate system-level recommendations
   */
  private generateSystemRecommendations(
    integrationResults: any,
    performanceResults: any,
    errorResults: any,
    systemValidation: any
  ): { immediate: string[]; longTerm: string[]; optimization: string[] } {
    const immediate: string[] = [];
    const longTerm: string[] = [];
    const optimization: string[] = [];

    // Integration recommendations
    if (!systemValidation.allComponentsIntegrated) {
      immediate.push('CRITICAL: Fix component integration failures before deployment');
      immediate.push('Review error logs and fix component interface mismatches');
    }

    // Performance recommendations
    if (performanceResults?.systemOverall?.criticalIssues > 0) {
      immediate.push(`URGENT: Address ${performanceResults.systemOverall.criticalIssues} critical performance issues`);
    }

    if (performanceResults?.systemOverall?.performanceScore < 70) {
      longTerm.push('Implement performance optimization strategies');
      optimization.push('Consider caching layers and connection pooling');
    }

    // Error resilience recommendations
    if (!systemValidation.errorResilienceAdequate) {
      immediate.push('Improve error isolation and recovery mechanisms');
      longTerm.push('Implement circuit breaker patterns for better fault tolerance');
    }

    // Workflow recommendations
    if (!systemValidation.workflowsOperational) {
      immediate.push('Fix workflow execution issues - critical for user experience');
    }

    // Production readiness
    if (systemValidation.readyForProduction) {
      optimization.push('System is production-ready - consider performance optimizations for scale');
      optimization.push('Monitor performance in production and tune parameters');
    } else {
      immediate.push('BLOCKING: System not ready for production deployment');
      immediate.push('Address all critical issues before considering production release');
    }

    // Default recommendations if everything is good
    if (immediate.length === 0 && longTerm.length === 0) {
      optimization.push('System demonstrates excellent integration and performance');
      optimization.push('Consider advanced optimization techniques for enhanced scalability');
    }

    return { immediate, longTerm, optimization };
  }

  /**
   * Save detailed results to files
   */
  private async saveDetailedResults(report: ComprehensiveReport): Promise<void> {
    try {
      const resultsDir = path.join(__dirname, '../test-results');
      await fs.mkdir(resultsDir, { recursive: true });

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

      // Save comprehensive report
      const reportPath = path.join(resultsDir, `integration-test-report-${timestamp}.json`);
      await fs.writeFile(reportPath, JSON.stringify(report, null, 2));

      // Save summary report
      const summaryPath = path.join(resultsDir, `test-summary-${timestamp}.md`);
      const summaryContent = this.generateMarkdownSummary(report);
      await fs.writeFile(summaryPath, summaryContent);

      // Save performance metrics
      const metricsPath = path.join(resultsDir, `performance-metrics-${timestamp}.json`);
      await fs.writeFile(metricsPath, JSON.stringify(report.performanceResults, null, 2));

      console.log(`\n📁 Detailed results saved to: ${resultsDir}`);
      console.log(`   📊 Full report: integration-test-report-${timestamp}.json`);
      console.log(`   📋 Summary: test-summary-${timestamp}.md`);
      console.log(`   📈 Metrics: performance-metrics-${timestamp}.json`);

    } catch (error) {
      console.warn('⚠️  Failed to save detailed results:', error.message);
    }
  }

  /**
   * Generate markdown summary report
   */
  private generateMarkdownSummary(report: ComprehensiveReport): string {
    const { systemValidation, testExecution } = report;

    return `# Cross-Agent Integration Test Report

## Executive Summary

**Test Execution:** ${new Date(testExecution.timestamp).toLocaleString()}
**Total Duration:** ${testExecution.totalDuration.toFixed(2)}ms
**Overall Success:** ${testExecution.overallSuccess ? '✅ PASS' : '❌ FAIL'}
**Production Ready:** ${systemValidation.readyForProduction ? '✅ YES' : '❌ NO'}

## Test Suite Results

| Suite | Status | Duration |
|-------|--------|----------|
${this.results.map(r => `| ${r.suiteName} | ${r.success ? '✅ PASS' : '❌ FAIL'} | ${r.executionTime.toFixed(2)}ms |`).join('\n')}

## System Validation

| Component | Status |
|-----------|--------|
| Component Integration | ${systemValidation.allComponentsIntegrated ? '✅ PASS' : '❌ FAIL'} |
| Performance Targets | ${systemValidation.performanceTargetsmet ? '✅ PASS' : '❌ FAIL'} |
| Error Resilience | ${systemValidation.errorResilienceAdequate ? '✅ PASS' : '❌ FAIL'} |
| Workflow Operations | ${systemValidation.workflowsOperational ? '✅ PASS' : '❌ FAIL'} |

## Performance Metrics

**System Health:** ${report.performanceResults.systemHealth}
**Performance Score:** ${report.performanceResults.performanceScore}/100
**Critical Issues:** ${report.performanceResults.criticalIssues}

## Error Resilience

**Isolation Score:** ${report.errorResilienceResults.isolationScore.toFixed(1)}%
**Recovery Score:** ${report.errorResilienceResults.recoveryScore.toFixed(1)}%
**Overall Rating:** ${report.errorResilienceResults.overallRating}

## Recommendations

### Immediate Actions Required
${report.recommendations.immediate.map(rec => `- ${rec}`).join('\n')}

### Long-term Improvements
${report.recommendations.longTerm.map(rec => `- ${rec}`).join('\n')}

### Optimization Opportunities
${report.recommendations.optimization.map(rec => `- ${rec}`).join('\n')}

## Integration Matrix

${Object.entries(report.integrationResults.integrationMatrix).map(([key, value]) =>
  `- **${key}:** ${value ? '✅ Working' : '❌ Failed'}`
).join('\n')}

---
*Generated by Claude Flow V3 Integration Test Suite*
`;
  }

  /**
   * Output test summary to console
   */
  private outputSummary(report: ComprehensiveReport): void {
    console.log('\n' + '=' .repeat(80));
    console.log('🎯 CROSS-AGENT INTEGRATION VALIDATION SUMMARY');
    console.log('=' .repeat(80));

    const { systemValidation, testExecution } = report;

    console.log(`📊 Execution Time: ${testExecution.totalDuration.toFixed(2)}ms`);
    console.log(`📋 Test Suites: ${testExecution.testSuitesPassed}/${testExecution.testSuitesRun} passed`);
    console.log(`${testExecution.overallSuccess ? '✅' : '❌'} Overall Success: ${testExecution.overallSuccess}`);
    console.log(`${systemValidation.readyForProduction ? '🚀' : '🚫'} Production Ready: ${systemValidation.readyForProduction}`);

    console.log('\n📋 SYSTEM VALIDATION:');
    console.log(`   Component Integration: ${systemValidation.allComponentsIntegrated ? '✅' : '❌'}`);
    console.log(`   Performance Targets:   ${systemValidation.performanceTargetsmet ? '✅' : '❌'}`);
    console.log(`   Error Resilience:      ${systemValidation.errorResilienceAdequate ? '✅' : '❌'}`);
    console.log(`   Workflow Operations:   ${systemValidation.workflowsOperational ? '✅' : '❌'}`);

    console.log('\n🔧 INTEGRATION MATRIX:');
    Object.entries(report.integrationResults.integrationMatrix).forEach(([key, value]) => {
      console.log(`   ${key}: ${value ? '✅ Working' : '❌ Failed'}`);
    });

    console.log('\n⚡ PERFORMANCE SUMMARY:');
    console.log(`   System Health: ${report.performanceResults.systemHealth}`);
    console.log(`   Performance Score: ${report.performanceResults.performanceScore}/100`);
    console.log(`   Critical Issues: ${report.performanceResults.criticalIssues}`);

    if (report.recommendations.immediate.length > 0) {
      console.log('\n🚨 IMMEDIATE ACTION REQUIRED:');
      report.recommendations.immediate.forEach(rec => {
        console.log(`   • ${rec}`);
      });
    }

    if (systemValidation.readyForProduction) {
      console.log('\n🎉 SUCCESS: All integration tests passed!');
      console.log('   The system demonstrates comprehensive cross-agent integration');
      console.log('   and is ready for production deployment.');
    } else {
      console.log('\n❌ VALIDATION FAILED: System requires fixes before production');
      console.log('   Address the issues listed above before deploying.');
    }

    console.log('\n' + '=' .repeat(80));
  }

  /**
   * Get suite name by index
   */
  private getSuiteName(index: number): string {
    const suiteNames = [
      'Integration Tests',
      'Performance Benchmarks',
      'Error Scenario Tests',
      'Demo Workflows'
    ];
    return suiteNames[index] || 'Unknown Suite';
  }

  /**
   * Cleanup all test suites
   */
  private async cleanupAllSuites(): Promise<void> {
    console.log('\n🧹 Cleaning up test suites...');

    const cleanupPromises = [
      this.integrationSuite.cleanup(),
      this.performanceSuite.cleanup(),
      this.errorSuite.cleanup(),
      this.demoSuite.cleanup()
    ];

    await Promise.allSettled(cleanupPromises);
    console.log('✅ Cleanup completed');
  }
}

export { MainTestRunner, ComprehensiveReport, TestSuiteResults };