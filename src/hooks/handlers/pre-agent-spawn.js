/**
 * Visual Engine Plugin - Pre Agent Spawn Hook Handler
 *
 * Enhances agent context with relevant visual intelligence before spawning
 * Performance target: <0.2ms execution time
 */

/**
 * Pre agent spawn hook handler
 * @param {Object} context - Hook execution context
 * @param {Object} context.agentSpec - Agent specification being spawned
 * @param {Object} context.spawnContext - Spawn context and parameters
 * @param {Object} context.agentDB - Direct AgentDB access
 * @param {Object} context.session - Current session context
 * @param {Object} context.metrics - Performance metrics collector
 * @returns {Promise<Object>} Enhanced agent specification
 */
async function preAgentSpawnHandler(context) {
  const startTime = performance.now();
  const { agentSpec, spawnContext, agentDB, session, metrics, logger } = context;

  try {
    // Check if agent requires visual enhancement
    if (!requiresVisualEnhancement(agentSpec, spawnContext)) {
      return {
        success: true,
        skipped: true,
        reason: 'Agent does not require visual enhancement',
        executionTime: performance.now() - startTime
      };
    }

    // Check for available visual contexts
    const hasVisualContexts = await checkVisualContextsAvailable(
      session,
      agentDB,
      logger
    );

    if (!hasVisualContexts) {
      return {
        success: true,
        skipped: true,
        reason: 'No visual contexts available',
        executionTime: performance.now() - startTime
      };
    }

    // Find relevant visual contexts for agent
    const relevantContexts = await findRelevantContextsForAgent(
      agentSpec,
      spawnContext,
      session,
      agentDB,
      logger
    );

    if (relevantContexts.length === 0) {
      return {
        success: true,
        skipped: true,
        reason: 'No relevant visual contexts found',
        executionTime: performance.now() - startTime
      };
    }

    // Enhance agent specification with visual intelligence
    const enhancementResult = await enhanceAgentSpecification(
      agentSpec,
      relevantContexts,
      spawnContext,
      logger
    );

    // Update metrics
    if (metrics) {
      metrics.increment('visual-engine.hooks.pre-agent-spawn.enhanced');
      metrics.histogram('visual-engine.hooks.execution-time',
        performance.now() - startTime);
      metrics.histogram('visual-engine.agent-enhancement.context-count',
        relevantContexts.length);
    }

    const executionTime = performance.now() - startTime;
    logger.debug('Agent specification enhanced with visual context', {
      agentType: agentSpec.type,
      agentName: agentSpec.name,
      contextCount: relevantContexts.length,
      executionTime
    });

    return {
      success: true,
      enhanced: true,
      contextCount: relevantContexts.length,
      enhancementResult,
      executionTime
    };

  } catch (error) {
    const executionTime = performance.now() - startTime;

    if (metrics) {
      metrics.increment('visual-engine.hooks.pre-agent-spawn.error');
    }

    logger.error('Pre agent spawn hook failed', {
      error: error.message,
      agentType: agentSpec?.type,
      agentName: agentSpec?.name,
      executionTime
    });

    // Graceful degradation - continue spawning without visual enhancement
    return {
      success: false,
      error: error.message,
      gracefulDegradation: true,
      executionTime
    };
  }
}

/**
 * Check if agent requires visual enhancement
 * @param {Object} agentSpec - Agent specification
 * @param {Object} spawnContext - Spawn context
 * @returns {boolean} True if requires enhancement
 */
function requiresVisualEnhancement(agentSpec, spawnContext) {
  // Agent types that benefit from visual context
  const visualAgentTypes = [
    'coder',
    'reviewer',
    'planner',
    'researcher',
    'architecture',
    'designer',
    'frontend',
    'ui-developer'
  ];

  // Check agent type
  if (!visualAgentTypes.includes(agentSpec.type)) {
    return false;
  }

  // Check spawn context for visual indicators
  const contextText = [
    spawnContext.instructions || '',
    spawnContext.description || '',
    spawnContext.context || '',
    agentSpec.instructions || ''
  ].join(' ').toLowerCase();

  // Visual keywords that indicate need for visual context
  const visualKeywords = [
    'diagram',
    'flowchart',
    'ui',
    'interface',
    'design',
    'visual',
    'image',
    'mockup',
    'wireframe',
    'screenshot',
    'architecture',
    'component',
    'layout',
    'frontend',
    'styling'
  ];

  return visualKeywords.some(keyword => contextText.includes(keyword));
}

/**
 * Check if visual contexts are available in the session
 * @param {Object} session - Session context
 * @param {Object} agentDB - AgentDB instance
 * @param {Object} logger - Logger instance
 * @returns {Promise<boolean>} True if visual contexts exist
 */
async function checkVisualContextsAvailable(session, agentDB, logger) {
  try {
    // Quick check for any visual contexts in current session
    const sessionContexts = await agentDB.list({
      namespace: 'visual-contexts',
      pattern: `session:${session.id}:*`,
      limit: 1
    });

    if (sessionContexts.length > 0) {
      return true;
    }

    // Check for any visual contexts in the project
    if (session.projectId) {
      const projectContexts = await agentDB.search({
        namespace: 'visual-contexts',
        query: session.projectId,
        limit: 1,
        threshold: 0.5
      });

      return projectContexts.length > 0;
    }

    return false;

  } catch (error) {
    logger.error('Failed to check visual contexts availability', {
      error: error.message
    });
    return false;
  }
}

/**
 * Find relevant visual contexts for the agent being spawned
 * @param {Object} agentSpec - Agent specification
 * @param {Object} spawnContext - Spawn context
 * @param {Object} session - Session context
 * @param {Object} agentDB - AgentDB instance
 * @param {Object} logger - Logger instance
 * @returns {Promise<Array>} Relevant visual contexts
 */
async function findRelevantContextsForAgent(agentSpec, spawnContext, session, agentDB, logger) {
  try {
    // Build search query from agent context
    const searchQuery = buildAgentSearchQuery(agentSpec, spawnContext);

    // Search for relevant visual contexts
    const searchResults = await agentDB.search({
      namespace: 'visual-contexts',
      query: searchQuery,
      limit: 8,
      threshold: 0.6,
      includeMetadata: true
    });

    // Filter and prioritize results
    const filteredResults = searchResults
      .filter(result => isRelevantToAgent(result, agentSpec, session))
      .sort((a, b) => {
        // Prioritize by relevance and recency
        const aScore = calculateAgentRelevanceScore(a, agentSpec, session);
        const bScore = calculateAgentRelevanceScore(b, agentSpec, session);
        return bScore - aScore;
      })
      .slice(0, 4); // Limit to top 4 contexts

    logger.debug('Found relevant contexts for agent', {
      agentType: agentSpec.type,
      searchQuery,
      totalResults: searchResults.length,
      filteredResults: filteredResults.length
    });

    return filteredResults;

  } catch (error) {
    logger.error('Failed to find relevant contexts for agent', {
      error: error.message,
      agentType: agentSpec.type
    });
    return [];
  }
}

/**
 * Build search query from agent specification and spawn context
 * @param {Object} agentSpec - Agent specification
 * @param {Object} spawnContext - Spawn context
 * @returns {string} Search query
 */
function buildAgentSearchQuery(agentSpec, spawnContext) {
  const queryParts = [];

  // Add agent-specific terms
  queryParts.push(agentSpec.type);

  if (agentSpec.specialization) {
    queryParts.push(agentSpec.specialization);
  }

  // Add spawn context
  if (spawnContext.instructions) {
    queryParts.push(spawnContext.instructions);
  }

  if (spawnContext.description) {
    queryParts.push(spawnContext.description);
  }

  if (spawnContext.context) {
    queryParts.push(spawnContext.context);
  }

  // Add agent instructions
  if (agentSpec.instructions) {
    queryParts.push(agentSpec.instructions);
  }

  return queryParts.join(' ').substring(0, 300); // Limit query length
}

/**
 * Check if visual context is relevant to the agent
 * @param {Object} result - Search result
 * @param {Object} agentSpec - Agent specification
 * @param {Object} session - Session context
 * @returns {boolean} True if relevant
 */
function isRelevantToAgent(result, agentSpec, session) {
  // Always include contexts from current session
  if (result.metadata.sessionId === session.id) {
    return true;
  }

  // Include contexts from same project
  if (result.metadata.projectId && session.projectId &&
      result.metadata.projectId === session.projectId) {
    return true;
  }

  // Include high-confidence, recent contexts
  const contextAge = Date.now() - new Date(result.metadata.createdAt).getTime();
  const maxAge = 7 * 24 * 60 * 60 * 1000; // 7 days

  return contextAge < maxAge &&
         result.score > 0.75 &&
         result.metadata.confidence > 0.8;
}

/**
 * Calculate relevance score for agent-specific context
 * @param {Object} result - Search result
 * @param {Object} agentSpec - Agent specification
 * @param {Object} session - Session context
 * @returns {number} Relevance score (0-1)
 */
function calculateAgentRelevanceScore(result, agentSpec, session) {
  let score = result.score; // Base similarity score

  // Boost score for same session
  if (result.metadata.sessionId === session.id) {
    score += 0.2;
  }

  // Boost score for same project
  if (result.metadata.projectId === session.projectId) {
    score += 0.1;
  }

  // Boost score based on visual type relevance to agent
  const typeBoosts = {
    'coder': { 'architecture-diagram': 0.15, 'ui-mockup': 0.1, 'flowchart': 0.1 },
    'frontend': { 'ui-mockup': 0.2, 'wireframe': 0.15, 'design': 0.1 },
    'architecture': { 'architecture-diagram': 0.2, 'flowchart': 0.15, 'system-diagram': 0.1 },
    'reviewer': { 'ui-mockup': 0.1, 'architecture-diagram': 0.1, 'flowchart': 0.05 },
    'planner': { 'flowchart': 0.15, 'architecture-diagram': 0.1, 'wireframe': 0.1 }
  };

  const agentBoosts = typeBoosts[agentSpec.type];
  if (agentBoosts && result.metadata.visualType) {
    const boost = agentBoosts[result.metadata.visualType];
    if (boost) {
      score += boost;
    }
  }

  // Reduce score for old contexts
  const contextAge = Date.now() - new Date(result.metadata.createdAt).getTime();
  const maxAge = 24 * 60 * 60 * 1000; // 24 hours
  if (contextAge > maxAge) {
    score *= Math.max(0.5, 1 - (contextAge / (7 * maxAge))); // Decay over 7 days
  }

  return Math.min(1, score);
}

/**
 * Enhance agent specification with visual intelligence
 * @param {Object} agentSpec - Agent specification
 * @param {Array} contexts - Relevant visual contexts
 * @param {Object} spawnContext - Spawn context
 * @param {Object} logger - Logger instance
 * @returns {Promise<Object>} Enhancement result
 */
async function enhanceAgentSpecification(agentSpec, contexts, spawnContext, logger) {
  try {
    // Build visual context summary for agent
    const visualSummary = buildVisualSummaryForAgent(contexts, agentSpec);

    // Enhance agent instructions with visual context
    const originalInstructions = agentSpec.instructions || '';
    const visualInstructions = buildVisualInstructions(contexts, agentSpec);

    agentSpec.instructions = `${originalInstructions}

--- VISUAL CONTEXT AVAILABLE ---
${visualSummary}

${visualInstructions}
--- END VISUAL CONTEXT ---`;

    // Add visual context metadata to agent spec
    agentSpec.visualContext = {
      available: true,
      contextCount: contexts.length,
      contextIds: contexts.map(ctx => ctx.id),
      summary: visualSummary
    };

    // Add visual capabilities to agent if not present
    if (!agentSpec.capabilities) {
      agentSpec.capabilities = [];
    }

    if (!agentSpec.capabilities.includes('visual-context-aware')) {
      agentSpec.capabilities.push('visual-context-aware');
    }

    logger.debug('Agent specification enhanced', {
      agentType: agentSpec.type,
      contextCount: contexts.length,
      enhancedInstructionsLength: agentSpec.instructions.length
    });

    return {
      enhanced: true,
      contextCount: contexts.length,
      summaryLength: visualSummary.length,
      addedCapabilities: ['visual-context-aware']
    };

  } catch (error) {
    logger.error('Failed to enhance agent specification', {
      error: error.message,
      agentType: agentSpec.type
    });

    return {
      enhanced: false,
      error: error.message
    };
  }
}

/**
 * Build visual context summary for agent
 * @param {Array} contexts - Visual contexts
 * @param {Object} agentSpec - Agent specification
 * @returns {string} Visual summary
 */
function buildVisualSummaryForAgent(contexts, agentSpec) {
  if (contexts.length === 0) {
    return 'No visual contexts available.';
  }

  const summary = [`Found ${contexts.length} relevant visual context(s):`];

  contexts.forEach((ctx, index) => {
    const contextData = ctx.data || {};
    const metadata = ctx.metadata || {};

    summary.push(`
${index + 1}. ${metadata.visualType || 'Visual Asset'} (${metadata.fileName || 'unknown'})
   - Description: ${metadata.description || 'Visual content'}
   - Confidence: ${Math.round((metadata.confidence || 0.8) * 100)}%
   - Elements: ${contextData.elements?.slice(0, 3).join(', ') || 'N/A'}
   - Created: ${formatDate(metadata.createdAt)}`);
  });

  return summary.join('\n');
}

/**
 * Build visual instructions for agent
 * @param {Array} contexts - Visual contexts
 * @param {Object} agentSpec - Agent specification
 * @returns {string} Visual instructions
 */
function buildVisualInstructions(contexts, agentSpec) {
  const instructions = ['VISUAL CONTEXT GUIDANCE:'];

  // Agent-specific guidance
  switch (agentSpec.type) {
    case 'coder':
      instructions.push('- Reference visual mockups and diagrams when implementing features');
      instructions.push('- Follow architectural patterns shown in diagrams');
      instructions.push('- Match UI designs and component structures');
      break;

    case 'frontend':
    case 'ui-developer':
      instructions.push('- Implement UI elements exactly as shown in mockups');
      instructions.push('- Follow design specifications and layouts');
      instructions.push('- Match visual styling and component hierarchy');
      break;

    case 'architecture':
      instructions.push('- Consider architectural patterns from diagrams');
      instructions.push('- Maintain consistency with existing system design');
      instructions.push('- Reference component relationships and data flows');
      break;

    case 'reviewer':
      instructions.push('- Validate implementation against visual requirements');
      instructions.push('- Check for consistency with design specifications');
      instructions.push('- Verify architectural compliance');
      break;

    case 'planner':
      instructions.push('- Break down visual requirements into tasks');
      instructions.push('- Consider implementation complexity from designs');
      instructions.push('- Plan development phases based on visual components');
      break;

    default:
      instructions.push('- Consider available visual context when making decisions');
      instructions.push('- Reference visual information as needed for your tasks');
  }

  return instructions.join('\n');
}

/**
 * Format date for display
 * @param {string} dateString - ISO date string
 * @returns {string} Formatted date
 */
function formatDate(dateString) {
  if (!dateString) return 'unknown';

  try {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

    if (diffHours < 1) {
      return 'just now';
    } else if (diffHours < 24) {
      return `${diffHours}h ago`;
    } else {
      const diffDays = Math.floor(diffHours / 24);
      return `${diffDays}d ago`;
    }
  } catch (error) {
    return 'unknown';
  }
}

module.exports = {
  handler: preAgentSpawnHandler,
  metadata: {
    name: 'pre-agent-spawn',
    version: '1.0.0',
    description: 'Enhance agent context with visual intelligence before spawning',
    targetExecutionTime: '0.2ms',
    maxExecutionTime: '0.8ms',
    gracefulDegradation: true
  }
};