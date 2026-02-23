#!/usr/bin/env node

/**
 * Integration Tests Execution Script
 *
 * Entry point for running comprehensive cross-agent integration validation
 * Usage: npm run test:integration
 */

import { MainTestRunner } from './main-test-runner';

async function main(): Promise<void> {
  console.log('🚀 Claude Flow V3 - Cross-Agent Integration Validation');
  console.log('Testing 4 CF Swarm Agents Integration:');
  console.log('  • Agent A: Plugin Structure (ruflo-visual-plugin)');
  console.log('  • Agent B: Visual Processing Engine (VisualMemoryEngine)');
  console.log('  • Agent C: AgentDB/Vector Storage (HNSW indexing)');
  console.log('  • Agent D: Hook System (VisualEngineHookSystem)');
  console.log('');

  const runner = new MainTestRunner();
  let exitCode = 0;

  try {
    const report = await runner.runCompleteValidation();

    // Set exit code based on results
    if (!report.testExecution.overallSuccess || !report.systemValidation.readyForProduction) {
      exitCode = 1;
    }

    console.log('\n' + '=' .repeat(80));
    console.log('📋 INTEGRATION TEST EXECUTION COMPLETE');
    console.log('=' .repeat(80));

    if (report.systemValidation.readyForProduction) {
      console.log('🎉 SUCCESS: All integration requirements validated!');
      console.log('   • Agent A ↔ Agent B Integration: ✅ Verified');
      console.log('   • Agent B ↔ Agent C Integration: ✅ Verified');
      console.log('   • Agent C ↔ Agent D Integration: ✅ Verified');
      console.log('   • Agent A ↔ Agent D Integration: ✅ Verified');
      console.log('   • End-to-End Workflows: ✅ Working');
      console.log('   • Performance Targets: ✅ Met');
      console.log('   • Error Handling: ✅ Robust');
      console.log('');
      console.log('✨ The Visual Engine Plugin demonstrates complete');
      console.log('   cross-agent integration and is production-ready!');
    } else {
      console.log('❌ VALIDATION INCOMPLETE: Critical issues found');
      console.log('');
      console.log('🔍 Issues to address:');

      if (!report.systemValidation.allComponentsIntegrated) {
        console.log('   • Component integration failures detected');
      }
      if (!report.systemValidation.performanceTargetsmet) {
        console.log('   • Performance targets not met');
      }
      if (!report.systemValidation.errorResilienceAdequate) {
        console.log('   • Error resilience insufficient');
      }
      if (!report.systemValidation.workflowsOperational) {
        console.log('   • End-to-end workflows not fully operational');
      }

      console.log('');
      console.log('📋 Review detailed logs and fix issues before deployment');
    }

    // Performance summary
    console.log('\n📊 PERFORMANCE VALIDATION:');
    const perfTargets = report.demoWorkflowResults.performanceTargetsMet;
    console.log(`   Hook Execution (<0.5ms):     ${perfTargets.hookExecution ? '✅ PASS' : '❌ FAIL'}`);
    console.log(`   Vector Storage (<100ms):     ${perfTargets.vectorStorage ? '✅ PASS' : '❌ FAIL'}`);
    console.log(`   Visual Processing (<2000ms): ${perfTargets.visualProcessing ? '✅ PASS' : '❌ FAIL'}`);
    console.log(`   Context Retrieval (<50ms):   ${perfTargets.contextRetrieval ? '✅ PASS' : '❌ FAIL'}`);

    // Error resilience summary
    console.log('\n🛡️  ERROR RESILIENCE VALIDATION:');
    const errorResults = report.errorResilienceResults;
    console.log(`   Component Isolation:  ${errorResults.isolationScore.toFixed(1)}% success rate`);
    console.log(`   Recovery Capability:  ${errorResults.recoveryScore.toFixed(1)}% success rate`);
    console.log(`   Overall Resilience:   ${errorResults.overallRating}`);

    // Integration matrix
    console.log('\n🔗 INTEGRATION MATRIX:');
    Object.entries(report.integrationResults.integrationMatrix).forEach(([integration, status]) => {
      console.log(`   ${integration}: ${status ? '✅ Working' : '❌ Failed'}`);
    });

    console.log('\n' + '=' .repeat(80));

  } catch (error) {
    console.error('💥 Critical test execution failure:', error);
    console.error('\nStack trace:', error.stack);
    exitCode = 2;
  }

  // Exit with appropriate code
  process.exit(exitCode);
}

// Handle unhandled rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(3);
});

process.on('uncaughtException', (error) => {
  console.error('💥 Uncaught Exception:', error);
  process.exit(4);
});

// Run if this file is executed directly
if (require.main === module) {
  main().catch((error) => {
    console.error('💥 Fatal error during test execution:', error);
    process.exit(5);
  });
}

export { main };