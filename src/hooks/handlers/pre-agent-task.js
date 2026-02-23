/**
 * Visual Engine Plugin - Pre Agent Task Hook Handler
 *
 * Automatically injects visual context into agent tasks for enhanced decision-making
 * Performance target: <0.3ms execution time
 */

/**
 * Pre agent task hook handler
 * @param {Object} context - Hook execution context
 * @param {Object} context.agent - Agent information
 * @param {Object} context.task - Task being executed
 * @param {Object} context.agentDB - Direct AgentDB access
 * @param {Object} context.session - Current session context
 * @param {Object} context.metrics - Performance metrics collector
 * @returns {Promise<Object>} Enhanced context for agent task
 */
async function preAgentTaskHandler(context) {
  const startTime = performance.now();
  const { agent, task, agentDB, session, metrics, logger } = context;

  try {
    // Check if task requires visual enhancement
    if (!requiresVisualEnhancement(agent, task)) {
      return {
        success: true,
        skipped: true,
        reason: 'Task does not require visual enhancement',
        executionTime: performance.now() - startTime
      };
    }

    // Search for relevant visual contexts
    const relevantContexts = await findRelevantVisualContexts(
      task,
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

    // Build enhanced context
    const enhancedContext = await buildEnhancedContext(
      relevantContexts,
      task,
      agent,
      logger
    );

    // Inject context into task
    const injectionResult = await injectVisualContext(
      task,
      enhancedContext,
      logger
    );

    // Update metrics
    if (metrics) {
      metrics.increment('visual-engine.hooks.pre-agent-task.enhanced');
      metrics.histogram('visual-engine.hooks.execution-time',
        performance.now() - startTime);
      metrics.histogram('visual-engine.context.items-injected',
        relevantContexts.length);
    }

    const executionTime = performance.now() - startTime;
    logger.debug('Visual context injected into agent task', {
      agentType: agent.type,
      taskId: task.id,
      contextCount: relevantContexts.length,
      executionTime
    });

    return {
      success: true,
      enhancedContext: injectionResult,
      contextCount: relevantContexts.length,
      executionTime
    };

  } catch (error) {
    const executionTime = performance.now() - startTime;

    if (metrics) {
      metrics.increment('visual-engine.hooks.pre-agent-task.error');
    }

    logger.error('Pre agent task hook failed', {
      error: error.message,
      agentType: agent?.type,
      taskId: task?.id,
      executionTime
    });

    // Graceful degradation - continue without visual enhancement
    return {
      success: false,
      error: error.message,
      gracefulDegradation: true,
      executionTime
    };
  }
}

/**
 * Check if task requires visual enhancement
 * @param {Object} agent - Agent information
 * @param {Object} task - Task being executed
 * @returns {boolean} True if requires enhancement
 */
function requiresVisualEnhancement(agent, task) {
  // Agent types that benefit from visual context
  const visualAgentTypes = [
    'coder',
    'reviewer',
    'planner',
    'researcher',
    'architecture',
    'designer',
    'frontend'
  ];

  // Task types that benefit from visual context
  const visualTaskTypes = [
    'analysis',
    'implementation',
    'design',
    'review',
    'architecture',
    'ui',
    'frontend',
    'documentation'
  ];

  // Keywords that indicate visual relevance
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
    'layout'
  ];

  // Check agent type
  if (!visualAgentTypes.includes(agent.type)) {
    return false;
  }

  // Check task type
  if (task.type && visualTaskTypes.includes(task.type)) {
    return true;
  }

  // Check task description for visual keywords
  const taskText = `${task.description || ''} ${task.instructions || ''} ${task.context || ''}`.toLowerCase();
  return visualKeywords.some(keyword => taskText.includes(keyword));
}

/**
 * Find relevant visual contexts using semantic search
 * @param {Object} task - Task being executed
 * @param {Object} session - Session context
 * @param {Object} agentDB - AgentDB instance
 * @param {Object} logger - Logger instance
 * @returns {Promise<Array>} Relevant visual contexts
 */
async function findRelevantVisualContexts(task, session, agentDB, logger) {
  try {
    // Build search query from task
    const searchQuery = buildSearchQuery(task);

    // Search visual contexts using HNSW semantic similarity
    const searchResults = await agentDB.search({
      namespace: 'visual-contexts',
      query: searchQuery,
      limit: 5,
      threshold: 0.7, // High similarity threshold
      includeMetadata: true
    });

    // Filter results by session relevance and recency
    const filteredResults = searchResults
      .filter(result => isRelevantToSession(result, session))
      .sort((a, b) => {
        // Sort by relevance score first, then by recency
        if (a.score !== b.score) {
          return b.score - a.score;
        }
        return new Date(b.metadata.createdAt) - new Date(a.metadata.createdAt);
      })
      .slice(0, 3); // Limit to top 3 most relevant contexts

    logger.debug('Found relevant visual contexts', {
      searchQuery,
      totalResults: searchResults.length,
      filteredResults: filteredResults.length
    });

    return filteredResults;

  } catch (error) {
    logger.error('Failed to find relevant visual contexts', {
      error: error.message
    });
    return [];
  }
}

/**
 * Build search query from task information
 * @param {Object} task - Task being executed
 * @returns {string} Search query
 */
function buildSearchQuery(task) {
  const queryParts = [];

  if (task.description) {
    queryParts.push(task.description);
  }

  if (task.instructions) {
    queryParts.push(task.instructions);
  }

  if (task.context) {
    queryParts.push(task.context);
  }

  if (task.tags && task.tags.length > 0) {
    queryParts.push(task.tags.join(' '));
  }

  return queryParts.join(' ').substring(0, 500); // Limit query length
}

/**
 * Check if visual context is relevant to current session
 * @param {Object} result - Search result
 * @param {Object} session - Session context
 * @returns {boolean} True if relevant
 */
function isRelevantToSession(result, session) {
  // Always include contexts from current session
  if (result.metadata.sessionId === session.id) {
    return true;
  }

  // Include contexts from same project/workspace
  if (result.metadata.projectId && session.projectId &&
      result.metadata.projectId === session.projectId) {
    return true;
  }

  // Include recent contexts (last 24 hours) with high relevance
  const contextAge = Date.now() - new Date(result.metadata.createdAt).getTime();
  const maxAge = 24 * 60 * 60 * 1000; // 24 hours

  return contextAge < maxAge && result.score > 0.8;
}

/**
 * Build enhanced context from visual contexts
 * @param {Array} contexts - Relevant visual contexts
 * @param {Object} task - Task being executed
 * @param {Object} agent - Agent information
 * @param {Object} logger - Logger instance
 * @returns {Promise<Object>} Enhanced context
 */
async function buildEnhancedContext(contexts, task, agent, logger) {
  const enhancedContext = {
    visualIntelligence: {
      summary: `Found ${contexts.length} relevant visual context(s) for this task`,
      contexts: [],
      recommendations: []
    }
  };

  for (const context of contexts) {
    const contextData = {
      id: context.id,
      type: context.metadata.visualType || 'unknown',
      description: context.metadata.description || 'Visual asset',
      relevanceScore: context.score,
      insights: context.data.insights || [],
      elements: context.data.elements || [],
      createdAt: context.metadata.createdAt
    };

    // Add agent-specific recommendations
    const recommendations = generateAgentRecommendations(
      contextData,
      agent,
      task
    );

    if (recommendations.length > 0) {
      contextData.recommendations = recommendations;
      enhancedContext.visualIntelligence.recommendations.push(...recommendations);
    }

    enhancedContext.visualIntelligence.contexts.push(contextData);
  }

  logger.debug('Built enhanced context', {
    contextCount: contexts.length,
    recommendationCount: enhancedContext.visualIntelligence.recommendations.length
  });

  return enhancedContext;
}

/**
 * Generate agent-specific recommendations from visual context
 * @param {Object} contextData - Visual context data
 * @param {Object} agent - Agent information
 * @param {Object} task - Task being executed
 * @returns {Array} Recommendations
 */
function generateAgentRecommendations(contextData, agent, task) {
  const recommendations = [];

  // Coder-specific recommendations
  if (agent.type === 'coder') {
    if (contextData.type === 'ui-mockup') {
      recommendations.push({
        type: 'implementation',
        message: 'Consider the UI components and layout shown in the referenced mockup',
        context: contextData.description
      });
    }
    if (contextData.type === 'architecture-diagram') {
      recommendations.push({
        type: 'architecture',
        message: 'Follow the architectural patterns shown in the referenced diagram',
        context: contextData.description
      });
    }
  }

  // Reviewer-specific recommendations
  if (agent.type === 'reviewer') {
    if (contextData.insights.length > 0) {
      recommendations.push({
        type: 'review',
        message: 'Validate implementation against visual requirements',
        context: contextData.insights.join(', ')
      });
    }
  }

  // Planner-specific recommendations
  if (agent.type === 'planner') {
    if (contextData.elements.length > 0) {
      recommendations.push({
        type: 'planning',
        message: 'Consider the visual elements when planning implementation tasks',
        context: `Elements: ${contextData.elements.join(', ')}`
      });
    }
  }

  return recommendations;
}

/**
 * Inject visual context into task
 * @param {Object} task - Task being executed
 * @param {Object} enhancedContext - Enhanced context to inject
 * @param {Object} logger - Logger instance
 * @returns {Promise<Object>} Injection result
 */
async function injectVisualContext(task, enhancedContext, logger) {
  try {
    // Enhance task context
    if (!task.enhancedContext) {
      task.enhancedContext = {};
    }

    // Merge visual intelligence into task context
    task.enhancedContext = {
      ...task.enhancedContext,
      ...enhancedContext
    };

    // Add visual context summary to task instructions
    const visualSummary = `\n\n--- VISUAL CONTEXT ---\n${enhancedContext.visualIntelligence.summary}\n`;

    if (enhancedContext.visualIntelligence.recommendations.length > 0) {
      const recText = enhancedContext.visualIntelligence.recommendations
        .map(rec => `• ${rec.message}`)
        .join('\n');
      task.instructions = `${task.instructions || ''}${visualSummary}Recommendations:\n${recText}\n--- END VISUAL CONTEXT ---\n`;
    } else {
      task.instructions = `${task.instructions || ''}${visualSummary}--- END VISUAL CONTEXT ---\n`;
    }

    logger.debug('Visual context injected into task', {
      taskId: task.id,
      contextCount: enhancedContext.visualIntelligence.contexts.length
    });

    return {
      injected: true,
      contextCount: enhancedContext.visualIntelligence.contexts.length,
      recommendationCount: enhancedContext.visualIntelligence.recommendations.length
    };

  } catch (error) {
    logger.error('Failed to inject visual context', {
      error: error.message,
      taskId: task.id
    });

    return {
      injected: false,
      error: error.message
    };
  }
}

module.exports = {
  handler: preAgentTaskHandler,
  metadata: {
    name: 'pre-agent-task',
    version: '1.0.0',
    description: 'Inject visual context before agent task execution',
    targetExecutionTime: '0.3ms',
    maxExecutionTime: '1ms',
    gracefulDegradation: true
  }
};