/**
 * Visual Engine Plugin - Post Visual Analysis Hook Handler
 *
 * Stores visual analysis results in AgentDB after processing completion
 * Performance target: <0.1ms execution time
 */

/**
 * Post visual analysis hook handler
 * @param {Object} context - Hook execution context
 * @param {Object} context.analysis - Visual analysis results
 * @param {Object} context.asset - Original asset information
 * @param {Object} context.agentDB - Direct AgentDB access
 * @param {Object} context.session - Current session context
 * @param {Object} context.metrics - Performance metrics collector
 * @returns {Promise<Object>} Storage result
 */
async function postVisualAnalysisHandler(context) {
  const startTime = performance.now();
  const { analysis, asset, agentDB, session, metrics, logger } = context;

  try {
    // Validate analysis results
    if (!analysis || !analysis.semanticVectors) {
      return {
        success: false,
        error: 'Invalid analysis results - missing semantic vectors',
        executionTime: performance.now() - startTime
      };
    }

    // Build visual context record
    const visualContext = buildVisualContextRecord(analysis, asset, session);

    // Store in AgentDB with HNSW indexing
    const storageResult = await storeVisualContext(
      visualContext,
      agentDB,
      logger
    );

    // Create cross-references
    await createCrossReferences(
      visualContext,
      analysis,
      agentDB,
      logger
    );

    // Update asset processing status
    await updateAssetStatus(asset.id, 'completed', agentDB, logger);

    // Update metrics
    if (metrics) {
      metrics.increment('visual-engine.hooks.post-visual-analysis.stored');
      metrics.histogram('visual-engine.hooks.execution-time',
        performance.now() - startTime);
      metrics.histogram('visual-engine.context.vector-dimensions',
        analysis.semanticVectors.length);
    }

    const executionTime = performance.now() - startTime;
    logger.info('Visual analysis results stored', {
      assetId: asset.id,
      contextId: visualContext.id,
      vectorDimensions: analysis.semanticVectors.length,
      executionTime
    });

    return {
      success: true,
      contextId: visualContext.id,
      storageResult,
      executionTime
    };

  } catch (error) {
    const executionTime = performance.now() - startTime;

    if (metrics) {
      metrics.increment('visual-engine.hooks.post-visual-analysis.error');
    }

    logger.error('Post visual analysis hook failed', {
      error: error.message,
      stack: error.stack,
      assetId: asset?.id,
      executionTime
    });

    // Mark asset processing as failed
    if (asset?.id) {
      await updateAssetStatus(asset.id, 'storage_failed', agentDB, logger)
        .catch(err => logger.error('Failed to update asset status', { error: err.message }));
    }

    return {
      success: false,
      error: error.message,
      executionTime
    };
  }
}

/**
 * Build visual context record for storage
 * @param {Object} analysis - Visual analysis results
 * @param {Object} asset - Original asset information
 * @param {Object} session - Session context
 * @returns {Object} Visual context record
 */
function buildVisualContextRecord(analysis, asset, session) {
  const now = new Date().toISOString();

  return {
    id: `vc_${asset.id}_${Date.now()}`,
    assetId: asset.id,
    type: 'visual-context',

    // Core data
    data: {
      semanticVectors: analysis.semanticVectors,
      insights: analysis.insights || [],
      elements: analysis.elements || [],
      relationships: analysis.relationships || [],
      textContent: analysis.textContent || '',
      structuredData: analysis.structuredData || {}
    },

    // Metadata for search and filtering
    metadata: {
      sessionId: session.id,
      projectId: session.projectId || null,
      visualType: analysis.visualType || 'unknown',
      description: analysis.description || `Visual content from ${asset.fileName}`,
      fileName: asset.fileName,
      filePath: asset.filePath,
      mimeType: asset.mimeType,
      fileSize: asset.size,
      createdAt: now,
      updatedAt: now,
      version: '1.0.0',

      // Analysis metadata
      processingDuration: analysis.processingDuration,
      confidence: analysis.confidence || 0.8,
      modelVersion: analysis.modelVersion || 'unknown',

      // Categorization
      categories: analysis.categories || [],
      tags: analysis.tags || [],

      // Quality metrics
      quality: {
        completeness: analysis.quality?.completeness || 0.8,
        accuracy: analysis.quality?.accuracy || 0.8,
        clarity: analysis.quality?.clarity || 0.8
      }
    },

    // Search optimization
    searchTerms: buildSearchTerms(analysis, asset),

    // HNSW vector index configuration
    vectorConfig: {
      dimensions: analysis.semanticVectors.length,
      metric: 'cosine',
      efConstruction: 200,
      maxConnections: 16
    }
  };
}

/**
 * Build search terms for optimized retrieval
 * @param {Object} analysis - Visual analysis results
 * @param {Object} asset - Asset information
 * @returns {Array} Search terms
 */
function buildSearchTerms(analysis, asset) {
  const terms = [];

  // Add file-based terms
  terms.push(asset.fileName);
  terms.push(asset.mimeType);

  // Add analysis-based terms
  if (analysis.visualType) {
    terms.push(analysis.visualType);
  }

  if (analysis.categories) {
    terms.push(...analysis.categories);
  }

  if (analysis.tags) {
    terms.push(...analysis.tags);
  }

  if (analysis.elements) {
    terms.push(...analysis.elements);
  }

  if (analysis.textContent) {
    // Extract key terms from text content
    const keyTerms = extractKeyTerms(analysis.textContent);
    terms.push(...keyTerms);
  }

  // Remove duplicates and empty terms
  return [...new Set(terms.filter(term => term && term.length > 0))];
}

/**
 * Extract key terms from text content
 * @param {string} text - Text content
 * @returns {Array} Key terms
 */
function extractKeyTerms(text) {
  if (!text || typeof text !== 'string') {
    return [];
  }

  // Simple keyword extraction - split by spaces/punctuation and filter
  const words = text.toLowerCase()
    .split(/[\s.,;:!?()[\]{}'"]+/)
    .filter(word => word.length > 2 && word.length < 20)
    .filter(word => !/^\d+$/.test(word)); // Remove pure numbers

  // Remove common stop words
  const stopWords = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
    'of', 'with', 'by', 'is', 'are', 'was', 'were', 'be', 'been', 'have',
    'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should',
    'this', 'that', 'these', 'those'
  ]);

  const filteredWords = words.filter(word => !stopWords.has(word));

  // Return top unique terms (limit to avoid bloat)
  return [...new Set(filteredWords)].slice(0, 20);
}

/**
 * Store visual context in AgentDB with HNSW indexing
 * @param {Object} visualContext - Visual context record
 * @param {Object} agentDB - AgentDB instance
 * @param {Object} logger - Logger instance
 * @returns {Promise<Object>} Storage result
 */
async function storeVisualContext(visualContext, agentDB, logger) {
  try {
    // Store main visual context record
    const mainResult = await agentDB.store({
      namespace: 'visual-contexts',
      key: `context:${visualContext.id}`,
      value: visualContext,
      vectorData: {
        vectors: visualContext.data.semanticVectors,
        metadata: visualContext.metadata
      },
      ttl: null // Permanent storage
    });

    // Store asset-to-context mapping
    await agentDB.store({
      namespace: 'visual-contexts',
      key: `asset:${visualContext.assetId}`,
      value: {
        contextId: visualContext.id,
        assetId: visualContext.assetId,
        createdAt: visualContext.metadata.createdAt
      }
    });

    // Store session-based index
    await agentDB.store({
      namespace: 'visual-contexts',
      key: `session:${visualContext.metadata.sessionId}:${visualContext.id}`,
      value: {
        contextId: visualContext.id,
        assetId: visualContext.assetId,
        visualType: visualContext.metadata.visualType,
        createdAt: visualContext.metadata.createdAt
      }
    });

    logger.debug('Visual context stored successfully', {
      contextId: visualContext.id,
      namespace: 'visual-contexts',
      vectorDimensions: visualContext.data.semanticVectors.length
    });

    return mainResult;

  } catch (error) {
    logger.error('Failed to store visual context', {
      contextId: visualContext.id,
      error: error.message
    });
    throw error;
  }
}

/**
 * Create cross-references between related visual contexts
 * @param {Object} visualContext - Current visual context
 * @param {Object} analysis - Analysis results
 * @param {Object} agentDB - AgentDB instance
 * @param {Object} logger - Logger instance
 */
async function createCrossReferences(visualContext, analysis, agentDB, logger) {
  try {
    // Find similar existing contexts using HNSW search
    const similarContexts = await agentDB.search({
      namespace: 'visual-contexts',
      vectors: visualContext.data.semanticVectors,
      limit: 5,
      threshold: 0.8,
      excludeKeys: [`context:${visualContext.id}`]
    });

    if (similarContexts.length === 0) {
      return;
    }

    // Store bidirectional relationships
    for (const similar of similarContexts) {
      const relationshipId = `rel_${visualContext.id}_${similar.id}`;

      await agentDB.store({
        namespace: 'visual-relationships',
        key: relationshipId,
        value: {
          sourceId: visualContext.id,
          targetId: similar.id,
          similarity: similar.score,
          relationshipType: 'semantic_similarity',
          createdAt: new Date().toISOString()
        }
      });
    }

    logger.debug('Cross-references created', {
      contextId: visualContext.id,
      similarContextCount: similarContexts.length
    });

  } catch (error) {
    logger.error('Failed to create cross-references', {
      contextId: visualContext.id,
      error: error.message
    });
    // Don't throw - cross-references are nice-to-have
  }
}

/**
 * Update asset processing status
 * @param {string} assetId - Asset ID
 * @param {string} status - New status
 * @param {Object} agentDB - AgentDB instance
 * @param {Object} logger - Logger instance
 */
async function updateAssetStatus(assetId, status, agentDB, logger) {
  try {
    const jobKey = `job:${assetId}`;
    const existingJob = await agentDB.retrieve({
      namespace: 'visual-processing',
      key: jobKey
    });

    if (existingJob) {
      await agentDB.store({
        namespace: 'visual-processing',
        key: jobKey,
        value: {
          ...existingJob,
          status,
          updatedAt: new Date().toISOString()
        }
      });

      logger.debug('Asset status updated', { assetId, status });
    }

  } catch (error) {
    logger.error('Failed to update asset status', {
      assetId,
      status,
      error: error.message
    });
    // Don't throw - status update is not critical
  }
}

module.exports = {
  handler: postVisualAnalysisHandler,
  metadata: {
    name: 'post-visual-analysis',
    version: '1.0.0',
    description: 'Store visual analysis results in AgentDB',
    targetExecutionTime: '0.1ms',
    maxExecutionTime: '0.5ms',
    gracefulDegradation: false
  }
};