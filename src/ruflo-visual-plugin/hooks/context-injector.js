/**
 * Visual Context Injection Hook Handler
 *
 * Triggered on: pre-agent-task
 * Purpose: Inject relevant visual context into agent workflows
 * Integration: Plugin Integration Context -> Decision Enhancement Context
 */

/**
 * Main hook handler for visual context injection
 * @param {Object} context - Hook execution context
 * @param {Object} context.task - Agent task information
 * @param {Object} context.agent - Agent information
 * @param {Object} context.agentDb - AgentDB access
 * @param {Object} context.session - Current session context
 * @param {Object} context.logger - Plugin logger
 * @returns {Promise<Object>} Enhanced context
 */
async function handleAgentTaskContextInjection(context) {
  const { task, agent, agentDb, session, logger } = context;

  try {
    logger.debug(`Analyzing task for visual context injection: ${task.id}`);

    // 1. Determine if task requires visual context
    const contextRequirement = await analyzeContextRequirement(task, agent);
    if (!contextRequirement.required) {
      logger.debug(`Task ${task.id} does not require visual context`);
      return {};
    }

    // 2. Extract search queries from task
    const searchQueries = await extractSearchQueries(task, contextRequirement);
    if (searchQueries.length === 0) {
      logger.debug(`No search queries extracted from task ${task.id}`);
      return {};
    }

    // 3. Search for relevant visual contexts
    const relevantContexts = await searchRelevantContexts(searchQueries, agentDb, logger);
    if (relevantContexts.length === 0) {
      logger.debug(`No relevant visual contexts found for task ${task.id}`);
      return {};
    }

    // 4. Rank and filter contexts by relevance
    const rankedContexts = await rankContextsByRelevance(
      relevantContexts,
      task,
      contextRequirement,
      logger
    );

    // 5. Generate context enhancement
    const contextEnhancement = await generateContextEnhancement(
      rankedContexts,
      task,
      contextRequirement,
      logger
    );

    // 6. Log context injection metrics
    await logContextInjectionMetrics(task, contextEnhancement, agentDb, logger);

    logger.info(`Injected visual context for task ${task.id}: ${rankedContexts.length} contexts`);

    return {
      visualContext: contextEnhancement,
      contextSources: rankedContexts.map(ctx => ({
        assetId: ctx.assetId,
        assetType: ctx.assetType,
        relevanceScore: ctx.relevanceScore,
        fileName: ctx.fileName
      }))
    };

  } catch (error) {
    logger.error(`Visual context injection failed for task ${task.id}:`, error);

    // Return empty context to allow task to continue
    return {};
  }
}

/**
 * Analyze if task requires visual context
 * @param {Object} task - Agent task
 * @param {Object} agent - Agent information
 * @returns {Promise<Object>} Context requirement analysis
 */
async function analyzeContextRequirement(task, agent) {
  const taskDescription = (task.description || '').toLowerCase();
  const taskType = task.type?.toLowerCase() || '';

  // Visual context indicators in task description
  const visualKeywords = [
    'diagram', 'chart', 'graph', 'flowchart', 'wireframe', 'mockup',
    'screenshot', 'image', 'visual', 'ui', 'interface', 'design',
    'architecture', 'system', 'workflow', 'process', 'structure'
  ];

  const hasVisualKeywords = visualKeywords.some(keyword =>
    taskDescription.includes(keyword)
  );

  // Task types that typically need visual context
  const visualTaskTypes = [
    'ui-design', 'architecture-review', 'workflow-analysis',
    'system-design', 'code-review', 'documentation'
  ];

  const isVisualTaskType = visualTaskTypes.includes(taskType);

  // Agent types that typically use visual context
  const visualAgentTypes = [
    'ui-designer', 'architect', 'reviewer', 'analyst',
    'documentation-generator', 'system-designer'
  ];

  const isVisualAgent = visualAgentTypes.includes(agent.type);

  return {
    required: hasVisualKeywords || isVisualTaskType || isVisualAgent,
    confidence: calculateRequirementConfidence(hasVisualKeywords, isVisualTaskType, isVisualAgent),
    reasons: {
      hasVisualKeywords,
      isVisualTaskType,
      isVisualAgent
    },
    priority: determinePriority(taskType, agent.type)
  };
}

/**
 * Calculate confidence score for visual context requirement
 * @param {boolean} hasVisualKeywords - Has visual keywords
 * @param {boolean} isVisualTaskType - Is visual task type
 * @param {boolean} isVisualAgent - Is visual agent type
 * @returns {number} Confidence score (0-1)
 */
function calculateRequirementConfidence(hasVisualKeywords, isVisualTaskType, isVisualAgent) {
  let score = 0;
  if (hasVisualKeywords) score += 0.6;
  if (isVisualTaskType) score += 0.3;
  if (isVisualAgent) score += 0.1;
  return Math.min(score, 1.0);
}

/**
 * Determine priority for context injection
 * @param {string} taskType - Task type
 * @param {string} agentType - Agent type
 * @returns {string} Priority level
 */
function determinePriority(taskType, agentType) {
  const highPriorityTasks = ['ui-design', 'architecture-review', 'system-design'];
  const highPriorityAgents = ['architect', 'ui-designer'];

  if (highPriorityTasks.includes(taskType) || highPriorityAgents.includes(agentType)) {
    return 'high';
  }

  return 'medium';
}

/**
 * Extract search queries from task content
 * @param {Object} task - Agent task
 * @param {Object} contextRequirement - Context requirement analysis
 * @returns {Promise<Array<Object>>} Search queries
 */
async function extractSearchQueries(task, contextRequirement) {
  const queries = [];
  const taskDescription = task.description || '';

  // Extract keywords for semantic search
  const keywords = extractKeywords(taskDescription);
  if (keywords.length > 0) {
    queries.push({
      type: 'semantic',
      query: keywords.join(' '),
      weight: 0.8
    });
  }

  // Extract entity names (capitalized words)
  const entities = extractEntities(taskDescription);
  if (entities.length > 0) {
    queries.push({
      type: 'entity',
      query: entities.join(' '),
      weight: 0.6
    });
  }

  // Task-specific queries based on type
  const taskTypeQuery = generateTaskTypeQuery(task.type, contextRequirement);
  if (taskTypeQuery) {
    queries.push(taskTypeQuery);
  }

  return queries;
}

/**
 * Extract keywords from text
 * @param {string} text - Text to analyze
 * @returns {Array<string>} Extracted keywords
 */
function extractKeywords(text) {
  const stopWords = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to',
    'for', 'of', 'with', 'by', 'this', 'that', 'these', 'those',
    'is', 'are', 'was', 'were', 'be', 'been', 'have', 'has', 'had'
  ]);

  return text
    .toLowerCase()
    .split(/\W+/)
    .filter(word => word.length > 3 && !stopWords.has(word))
    .slice(0, 10);
}

/**
 * Extract entity names from text
 * @param {string} text - Text to analyze
 * @returns {Array<string>} Extracted entities
 */
function extractEntities(text) {
  // Simple entity extraction - capitalize words and common technical terms
  const entityPattern = /\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b/g;
  const entities = text.match(entityPattern) || [];

  // Add technical terms
  const technicalTerms = text.match(/\b(?:API|UI|UX|JWT|OAuth|REST|GraphQL|SQL|NoSQL|AWS|Azure|GCP)\b/gi) || [];

  return [...entities, ...technicalTerms].slice(0, 5);
}

/**
 * Generate task-type specific query
 * @param {string} taskType - Task type
 * @param {Object} contextRequirement - Context requirement
 * @returns {Object|null} Task-specific query
 */
function generateTaskTypeQuery(taskType, contextRequirement) {
  const taskTypeQueries = {
    'ui-design': { type: 'asset-type', query: 'ui-mockup wireframe', weight: 0.9 },
    'architecture-review': { type: 'asset-type', query: 'diagram architecture', weight: 0.9 },
    'workflow-analysis': { type: 'asset-type', query: 'flowchart process', weight: 0.8 },
    'system-design': { type: 'asset-type', query: 'diagram system', weight: 0.8 },
    'documentation': { type: 'asset-type', query: 'document diagram', weight: 0.7 }
  };

  return taskTypeQueries[taskType] || null;
}

/**
 * Search for relevant visual contexts
 * @param {Array<Object>} queries - Search queries
 * @param {Object} agentDb - AgentDB access
 * @param {Object} logger - Logger instance
 * @returns {Promise<Array<Object>>} Relevant contexts
 */
async function searchRelevantContexts(queries, agentDb, logger) {
  const allResults = [];

  for (const query of queries) {
    try {
      let results = [];

      if (query.type === 'semantic') {
        // Semantic vector search
        results = await agentDb.search({
          namespace: 'visual-contexts',
          query: query.query,
          limit: 10,
          threshold: 0.6
        });
      } else if (query.type === 'entity' || query.type === 'asset-type') {
        // Text-based search in cached indices
        results = await searchTextualIndex(query.query, agentDb);
      }

      // Add query weight to results
      results.forEach(result => {
        result.queryWeight = query.weight;
        result.queryType = query.type;
      });

      allResults.push(...results);

    } catch (error) {
      logger.warn(`Search failed for query "${query.query}":`, error);
    }
  }

  // Deduplicate and merge results
  return deduplicateAndMergeResults(allResults, logger);
}

/**
 * Search textual index for visual content
 * @param {string} query - Search query
 * @param {Object} agentDb - AgentDB access
 * @returns {Promise<Array<Object>>} Search results
 */
async function searchTextualIndex(query, agentDb) {
  try {
    // Get all text indices (in production, use proper full-text search)
    const indices = await agentDb.list({
      namespace: 'visual-cache',
      pattern: 'text-index:*'
    });

    const results = [];
    const queryWords = query.toLowerCase().split(/\W+/);

    for (const index of indices) {
      const textData = index.value;
      const matchScore = calculateTextMatch(queryWords, textData.searchableText || '');

      if (matchScore > 0.3) {
        results.push({
          key: textData.assetId,
          score: matchScore,
          value: {
            assetId: textData.assetId,
            assetType: textData.assetType,
            fileName: textData.fileName
          }
        });
      }
    }

    return results.sort((a, b) => b.score - a.score).slice(0, 5);

  } catch (error) {
    return [];
  }
}

/**
 * Calculate text match score
 * @param {Array<string>} queryWords - Query words
 * @param {string} text - Text to match
 * @returns {number} Match score
 */
function calculateTextMatch(queryWords, text) {
  const textWords = text.toLowerCase().split(/\W+/);
  const matches = queryWords.filter(word => textWords.includes(word));
  return matches.length / queryWords.length;
}

/**
 * Deduplicate and merge search results
 * @param {Array<Object>} results - All search results
 * @param {Object} logger - Logger instance
 * @returns {Array<Object>} Deduplicated results
 */
function deduplicateAndMergeResults(results, logger) {
  const resultMap = new Map();

  results.forEach(result => {
    const key = result.key || result.value?.assetId;
    if (!key) return;

    if (resultMap.has(key)) {
      // Merge scores (weighted average)
      const existing = resultMap.get(key);
      const combinedScore = (existing.score + result.score * result.queryWeight) / 2;
      existing.score = combinedScore;
    } else {
      resultMap.set(key, {
        ...result,
        score: result.score * (result.queryWeight || 1.0)
      });
    }
  });

  return Array.from(resultMap.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

/**
 * Rank contexts by relevance to task
 * @param {Array<Object>} contexts - Visual contexts
 * @param {Object} task - Agent task
 * @param {Object} contextRequirement - Context requirement
 * @param {Object} logger - Logger instance
 * @returns {Promise<Array<Object>>} Ranked contexts
 */
async function rankContextsByRelevance(contexts, task, contextRequirement, logger) {
  return contexts.map(ctx => {
    const relevanceScore = calculateRelevanceScore(ctx, task, contextRequirement);

    return {
      ...ctx.value,
      relevanceScore,
      searchScore: ctx.score,
      combinedScore: (relevanceScore * 0.7) + (ctx.score * 0.3)
    };
  }).sort((a, b) => b.combinedScore - a.combinedScore);
}

/**
 * Calculate relevance score for context
 * @param {Object} context - Visual context
 * @param {Object} task - Agent task
 * @param {Object} contextRequirement - Context requirement
 * @returns {number} Relevance score
 */
function calculateRelevanceScore(context, task, contextRequirement) {
  let score = 0;

  // Asset type relevance
  const assetTypeRelevance = {
    'ui-design': { 'ui-mockup': 0.9, 'screenshot': 0.7, 'diagram': 0.5 },
    'architecture-review': { 'diagram': 0.9, 'flowchart': 0.8, 'chart': 0.6 },
    'workflow-analysis': { 'flowchart': 0.9, 'diagram': 0.7, 'process': 0.8 }
  };

  const taskTypeRelevance = assetTypeRelevance[task.type] || {};
  const assetTypeScore = taskTypeRelevance[context.value?.assetType] || 0.3;
  score += assetTypeScore * 0.4;

  // Confidence score
  const confidence = context.value?.confidence || 0.5;
  score += confidence * 0.2;

  // Recency (newer is better, within reason)
  const createdAt = new Date(context.value?.processingMetadata?.processedAt || 0);
  const ageInDays = (Date.now() - createdAt.getTime()) / (1000 * 60 * 60 * 24);
  const recencyScore = Math.max(0, 1 - (ageInDays / 30)); // Decay over 30 days
  score += recencyScore * 0.1;

  // Priority boost
  if (contextRequirement.priority === 'high') {
    score += 0.1;
  }

  return Math.min(score, 1.0);
}

/**
 * Generate context enhancement for agent task
 * @param {Array<Object>} contexts - Ranked visual contexts
 * @param {Object} task - Agent task
 * @param {Object} contextRequirement - Context requirement
 * @param {Object} logger - Logger instance
 * @returns {Promise<Object>} Context enhancement
 */
async function generateContextEnhancement(contexts, task, contextRequirement, logger) {
  const enhancement = {
    summary: generateContextSummary(contexts),
    visualElements: extractVisualElements(contexts),
    relationships: extractRelationships(contexts),
    insights: generateInsights(contexts, task),
    recommendations: generateRecommendations(contexts, task),
    metadata: {
      contextCount: contexts.length,
      confidence: calculateOverallConfidence(contexts),
      relevanceScore: calculateAverageRelevance(contexts),
      generatedAt: new Date().toISOString()
    }
  };

  logger.debug(`Generated context enhancement with ${contexts.length} contexts`);
  return enhancement;
}

/**
 * Generate summary of visual contexts
 * @param {Array<Object>} contexts - Visual contexts
 * @returns {string} Context summary
 */
function generateContextSummary(contexts) {
  if (contexts.length === 0) return 'No visual context available.';

  const assetTypes = contexts.map(ctx => ctx.assetType);
  const typeCount = assetTypes.reduce((acc, type) => {
    acc[type] = (acc[type] || 0) + 1;
    return acc;
  }, {});

  const typeSummary = Object.entries(typeCount)
    .map(([type, count]) => `${count} ${type}${count > 1 ? 's' : ''}`)
    .join(', ');

  return `Found ${contexts.length} relevant visual assets: ${typeSummary}. Average confidence: ${calculateAverageConfidence(contexts).toFixed(2)}.`;
}

/**
 * Extract visual elements from contexts
 * @param {Array<Object>} contexts - Visual contexts
 * @returns {Array<Object>} Visual elements
 */
function extractVisualElements(contexts) {
  const elements = [];

  contexts.forEach(ctx => {
    if (ctx.extractedElements) {
      elements.push(...ctx.extractedElements.map(element => ({
        ...element,
        sourceAsset: ctx.assetId,
        assetType: ctx.assetType
      })));
    }
  });

  return elements.slice(0, 20); // Limit to prevent context overflow
}

/**
 * Extract relationships from contexts
 * @param {Array<Object>} contexts - Visual contexts
 * @returns {Array<Object>} Relationships
 */
function extractRelationships(contexts) {
  const relationships = [];

  contexts.forEach(ctx => {
    if (ctx.relationships) {
      relationships.push(...ctx.relationships.map(rel => ({
        ...rel,
        sourceAsset: ctx.assetId,
        assetType: ctx.assetType
      })));
    }
  });

  return relationships.slice(0, 15); // Limit to prevent context overflow
}

/**
 * Generate insights from visual contexts
 * @param {Array<Object>} contexts - Visual contexts
 * @param {Object} task - Agent task
 * @returns {Array<string>} Generated insights
 */
function generateInsights(contexts, task) {
  const insights = [];

  // Complexity insight
  const totalElements = contexts.reduce((sum, ctx) => sum + (ctx.extractedElements?.length || 0), 0);
  if (totalElements > 20) {
    insights.push('High visual complexity detected with many interconnected elements');
  }

  // Asset type insight
  const assetTypes = [...new Set(contexts.map(ctx => ctx.assetType))];
  if (assetTypes.length > 3) {
    insights.push('Diverse visual asset types suggest comprehensive documentation');
  }

  // Relationship insight
  const totalRelationships = contexts.reduce((sum, ctx) => sum + (ctx.relationships?.length || 0), 0);
  if (totalRelationships > 10) {
    insights.push('Strong interconnectedness between visual elements detected');
  }

  return insights;
}

/**
 * Generate recommendations based on visual contexts
 * @param {Array<Object>} contexts - Visual contexts
 * @param {Object} task - Agent task
 * @returns {Array<string>} Generated recommendations
 */
function generateRecommendations(contexts, task) {
  const recommendations = [];

  // Task-specific recommendations
  if (task.type === 'ui-design') {
    const mockups = contexts.filter(ctx => ctx.assetType === 'ui-mockup');
    if (mockups.length > 0) {
      recommendations.push('Consider existing UI mockup patterns when designing new interfaces');
    }
  }

  if (task.type === 'architecture-review') {
    const diagrams = contexts.filter(ctx => ctx.assetType === 'diagram');
    if (diagrams.length > 0) {
      recommendations.push('Reference existing architectural diagrams for consistency');
    }
  }

  // General recommendations
  if (contexts.some(ctx => ctx.confidence < 0.5)) {
    recommendations.push('Some visual analyses have low confidence - consider manual verification');
  }

  return recommendations;
}

/**
 * Calculate overall confidence from contexts
 * @param {Array<Object>} contexts - Visual contexts
 * @returns {number} Overall confidence
 */
function calculateOverallConfidence(contexts) {
  if (contexts.length === 0) return 0;

  const totalConfidence = contexts.reduce((sum, ctx) => sum + (ctx.confidence || 0), 0);
  return totalConfidence / contexts.length;
}

/**
 * Calculate average confidence from contexts
 * @param {Array<Object>} contexts - Visual contexts
 * @returns {number} Average confidence
 */
function calculateAverageConfidence(contexts) {
  return calculateOverallConfidence(contexts);
}

/**
 * Calculate average relevance from contexts
 * @param {Array<Object>} contexts - Visual contexts
 * @returns {number} Average relevance
 */
function calculateAverageRelevance(contexts) {
  if (contexts.length === 0) return 0;

  const totalRelevance = contexts.reduce((sum, ctx) => sum + (ctx.relevanceScore || 0), 0);
  return totalRelevance / contexts.length;
}

/**
 * Log context injection metrics
 * @param {Object} task - Agent task
 * @param {Object} contextEnhancement - Generated context enhancement
 * @param {Object} agentDb - AgentDB access
 * @param {Object} logger - Logger instance
 */
async function logContextInjectionMetrics(task, contextEnhancement, agentDb, logger) {
  try {
    const metrics = {
      taskId: task.id,
      taskType: task.type,
      contextCount: contextEnhancement.metadata.contextCount,
      confidence: contextEnhancement.metadata.confidence,
      relevanceScore: contextEnhancement.metadata.relevanceScore,
      elementsFound: contextEnhancement.visualElements.length,
      relationshipsFound: contextEnhancement.relationships.length,
      insightsGenerated: contextEnhancement.insights.length,
      recommendationsGenerated: contextEnhancement.recommendations.length,
      injectedAt: new Date().toISOString()
    };

    await agentDb.store({
      namespace: 'visual-cache',
      key: `context-injection:${task.id}:${Date.now()}`,
      value: metrics,
      ttl: 3600 // 1 hour
    });

  } catch (error) {
    logger.warn('Failed to log context injection metrics:', error);
  }
}

module.exports = {
  handleAgentTaskContextInjection,
  analyzeContextRequirement,
  extractSearchQueries,
  searchRelevantContexts,
  rankContextsByRelevance,
  generateContextEnhancement
};