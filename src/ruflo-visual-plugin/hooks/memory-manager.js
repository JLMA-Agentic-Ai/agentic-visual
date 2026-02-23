/**
 * Visual Memory Manager Hook Handler
 *
 * Triggered on: post-visual-analysis
 * Purpose: Store visual analysis results in AgentDB with HNSW indexing
 * Integration: Visual Processing Context -> Visual Memory Context
 */

const crypto = require('crypto');

/**
 * Main hook handler for storing visual analysis results
 * @param {Object} context - Hook execution context
 * @param {Object} context.analysis - Visual analysis results
 * @param {Object} context.agentDb - AgentDB access
 * @param {Object} context.session - Current session context
 * @param {Object} context.logger - Plugin logger
 * @returns {Promise<void>}
 */
async function handleVisualAnalysisStorage(context) {
  const { analysis, agentDb, session, logger } = context;

  try {
    logger.info(`Storing visual analysis for asset: ${analysis.assetId}`);

    // 1. Generate semantic embedding for HNSW indexing
    const semanticEmbedding = await generateSemanticEmbedding(analysis);

    // 2. Create visual context record
    const visualContext = {
      assetId: analysis.assetId,
      assetType: analysis.assetType,
      fileName: analysis.fileName,
      semanticEmbedding: semanticEmbedding,
      extractedElements: analysis.extractedElements || [],
      relationships: analysis.relationships || [],
      textContent: analysis.textContent || '',
      structuralInfo: analysis.structuralInfo || {},
      confidence: analysis.confidence || 0.0,
      processingMetadata: {
        processedAt: new Date().toISOString(),
        processingTime: analysis.processingTime,
        llmModel: analysis.llmModel,
        sessionId: session.id,
        version: '1.0'
      },
      accessMetadata: {
        createdAt: new Date().toISOString(),
        accessCount: 0,
        lastAccessed: null
      }
    };

    // 3. Store in visual-contexts namespace with HNSW indexing
    await agentDb.store({
      namespace: 'visual-contexts',
      key: analysis.assetId,
      vector: semanticEmbedding,
      value: visualContext,
      metadata: {
        type: analysis.assetType,
        fileName: analysis.fileName,
        confidence: analysis.confidence,
        elements: analysis.extractedElements?.length || 0,
        relationships: analysis.relationships?.length || 0,
        sessionId: session.id
      }
    });

    logger.info(`Visual context stored with HNSW indexing: ${analysis.assetId}`);

    // 4. Store element relationships if they exist
    if (analysis.relationships?.length > 0) {
      await storeVisualRelationships(analysis, agentDb, logger);
    }

    // 5. Create searchable text index
    await createTextualIndex(analysis, agentDb, logger);

    // 6. Link with similar visual contexts
    await linkSimilarContexts(analysis, semanticEmbedding, agentDb, logger);

    // 7. Update storage metrics
    await updateStorageMetrics(analysis, agentDb, logger);

    // 8. Clean up processing job from cache
    await cleanupProcessingJob(analysis.jobId, agentDb, logger);

    logger.info(`Visual memory storage completed for ${analysis.assetId}`);

  } catch (error) {
    logger.error(`Visual memory storage failed for ${analysis.assetId}:`, error);

    // Store error information for debugging
    await storeAnalysisError(analysis, error, agentDb, logger);

    throw error;
  }
}

/**
 * Generate semantic embedding for visual content
 * @param {Object} analysis - Visual analysis results
 * @returns {Promise<Array<number>>} Semantic embedding vector
 */
async function generateSemanticEmbedding(analysis) {
  // Combine all textual and structural information
  const textualContent = [
    analysis.textContent || '',
    analysis.extractedElements?.map(e => e.text || '').join(' ') || '',
    analysis.structuralInfo?.description || '',
    analysis.assetType || '',
    analysis.relationships?.map(r => `${r.from} ${r.type} ${r.to}`).join(' ') || ''
  ].filter(Boolean).join(' ');

  // Create a simple embedding based on content hash and features
  // In production, this would use a proper embedding model
  const contentHash = crypto.createHash('sha256').update(textualContent).digest();
  const embedding = Array.from(contentHash.slice(0, 128)).map(byte => (byte - 127.5) / 127.5);

  // Add structural features to embedding
  const structuralFeatures = [
    (analysis.extractedElements?.length || 0) / 100.0, // Normalize element count
    (analysis.relationships?.length || 0) / 50.0,      // Normalize relationship count
    analysis.confidence || 0.0,                        // Confidence score
    getAssetTypeVector(analysis.assetType)             // Asset type encoding
  ];

  return [...embedding, ...structuralFeatures];
}

/**
 * Get vector representation for asset type
 * @param {string} assetType - Visual asset type
 * @returns {number} Encoded asset type
 */
function getAssetTypeVector(assetType) {
  const typeMapping = {
    'diagram': 0.9,
    'flowchart': 0.8,
    'ui-mockup': 0.7,
    'screenshot': 0.6,
    'document': 0.5,
    'chart': 0.4,
    'unknown': 0.0
  };
  return typeMapping[assetType] || 0.0;
}

/**
 * Store visual element relationships
 * @param {Object} analysis - Visual analysis results
 * @param {Object} agentDb - AgentDB access
 * @param {Object} logger - Logger instance
 */
async function storeVisualRelationships(analysis, agentDb, logger) {
  try {
    const relationshipKey = `relationships:${analysis.assetId}`;

    const relationshipData = {
      assetId: analysis.assetId,
      relationships: analysis.relationships.map(rel => ({
        id: `${analysis.assetId}:${rel.from}:${rel.to}`,
        from: rel.from,
        to: rel.to,
        type: rel.type,
        confidence: rel.confidence || 0.0,
        metadata: rel.metadata || {}
      })),
      createdAt: new Date().toISOString()
    };

    await agentDb.store({
      namespace: 'visual-links',
      key: relationshipKey,
      value: relationshipData,
      ttl: 2592000 // 30 days
    });

    logger.debug(`Stored ${analysis.relationships.length} relationships for ${analysis.assetId}`);

  } catch (error) {
    logger.warn(`Failed to store relationships for ${analysis.assetId}:`, error);
  }
}

/**
 * Create textual search index for visual content
 * @param {Object} analysis - Visual analysis results
 * @param {Object} agentDb - AgentDB access
 * @param {Object} logger - Logger instance
 */
async function createTextualIndex(analysis, agentDb, logger) {
  try {
    const textIndex = {
      assetId: analysis.assetId,
      textContent: analysis.textContent || '',
      keywords: extractKeywords(analysis),
      tags: generateTags(analysis),
      searchableText: generateSearchableText(analysis),
      createdAt: new Date().toISOString()
    };

    await agentDb.store({
      namespace: 'visual-cache',
      key: `text-index:${analysis.assetId}`,
      value: textIndex,
      ttl: 86400 // 24 hours
    });

    logger.debug(`Created textual index for ${analysis.assetId}`);

  } catch (error) {
    logger.warn(`Failed to create textual index for ${analysis.assetId}:`, error);
  }
}

/**
 * Extract keywords from visual analysis
 * @param {Object} analysis - Visual analysis results
 * @returns {Array<string>} Extracted keywords
 */
function extractKeywords(analysis) {
  const text = [
    analysis.textContent || '',
    analysis.extractedElements?.map(e => e.text || '').join(' ') || '',
    analysis.structuralInfo?.description || ''
  ].join(' ');

  // Simple keyword extraction (in production, use NLP library)
  return text
    .toLowerCase()
    .split(/\W+/)
    .filter(word => word.length > 3)
    .filter(word => !['this', 'that', 'with', 'from', 'they', 'have', 'been', 'were'].includes(word))
    .slice(0, 20);
}

/**
 * Generate tags for visual content
 * @param {Object} analysis - Visual analysis results
 * @returns {Array<string>} Generated tags
 */
function generateTags(analysis) {
  const tags = [analysis.assetType];

  // Add element-based tags
  if (analysis.extractedElements?.length > 0) {
    tags.push('has-elements');
    if (analysis.extractedElements.length > 10) tags.push('complex');
  }

  // Add relationship-based tags
  if (analysis.relationships?.length > 0) {
    tags.push('has-relationships');
    if (analysis.relationships.length > 5) tags.push('interconnected');
  }

  // Add confidence-based tags
  if (analysis.confidence > 0.8) tags.push('high-confidence');
  else if (analysis.confidence > 0.5) tags.push('medium-confidence');
  else tags.push('low-confidence');

  return tags;
}

/**
 * Generate searchable text from analysis
 * @param {Object} analysis - Visual analysis results
 * @returns {string} Searchable text
 */
function generateSearchableText(analysis) {
  return [
    analysis.textContent || '',
    analysis.extractedElements?.map(e => e.text || '').join(' ') || '',
    analysis.structuralInfo?.description || '',
    analysis.assetType || '',
    analysis.fileName || ''
  ].filter(Boolean).join(' ').toLowerCase();
}

/**
 * Link with similar visual contexts using HNSW search
 * @param {Object} analysis - Visual analysis results
 * @param {Array<number>} embedding - Semantic embedding
 * @param {Object} agentDb - AgentDB access
 * @param {Object} logger - Logger instance
 */
async function linkSimilarContexts(analysis, embedding, agentDb, logger) {
  try {
    // Search for similar visual contexts
    const similarContexts = await agentDb.search({
      namespace: 'visual-contexts',
      vector: embedding,
      limit: 5,
      threshold: 0.7
    });

    if (similarContexts.length > 1) { // Exclude self
      const links = similarContexts
        .filter(ctx => ctx.key !== analysis.assetId)
        .map(ctx => ({
          targetAssetId: ctx.key,
          similarity: ctx.score,
          linkType: 'semantic-similarity',
          createdAt: new Date().toISOString()
        }));

      await agentDb.store({
        namespace: 'visual-links',
        key: `similar:${analysis.assetId}`,
        value: {
          assetId: analysis.assetId,
          similarAssets: links
        },
        ttl: 2592000 // 30 days
      });

      logger.debug(`Linked ${analysis.assetId} with ${links.length} similar contexts`);
    }

  } catch (error) {
    logger.warn(`Failed to link similar contexts for ${analysis.assetId}:`, error);
  }
}

/**
 * Update storage metrics
 * @param {Object} analysis - Visual analysis results
 * @param {Object} agentDb - AgentDB access
 * @param {Object} logger - Logger instance
 */
async function updateStorageMetrics(analysis, agentDb, logger) {
  try {
    const metricsKey = 'visual-engine-metrics';
    let metrics;

    try {
      metrics = await agentDb.retrieve({
        namespace: 'visual-cache',
        key: metricsKey
      });
    } catch {
      metrics = {
        totalAssetsStored: 0,
        totalElementsExtracted: 0,
        totalRelationshipsStored: 0,
        lastUpdated: null
      };
    }

    metrics.totalAssetsStored += 1;
    metrics.totalElementsExtracted += analysis.extractedElements?.length || 0;
    metrics.totalRelationshipsStored += analysis.relationships?.length || 0;
    metrics.lastUpdated = new Date().toISOString();

    await agentDb.store({
      namespace: 'visual-cache',
      key: metricsKey,
      value: metrics,
      ttl: 86400 // 24 hours
    });

  } catch (error) {
    logger.warn(`Failed to update storage metrics:`, error);
  }
}

/**
 * Clean up processing job from cache
 * @param {string} jobId - Processing job ID
 * @param {Object} agentDb - AgentDB access
 * @param {Object} logger - Logger instance
 */
async function cleanupProcessingJob(jobId, agentDb, logger) {
  if (!jobId) return;

  try {
    await agentDb.delete({
      namespace: 'visual-cache',
      key: `job:${jobId}`
    });
    logger.debug(`Cleaned up processing job: ${jobId}`);
  } catch (error) {
    logger.warn(`Failed to cleanup processing job ${jobId}:`, error);
  }
}

/**
 * Store analysis error information
 * @param {Object} analysis - Visual analysis results
 * @param {Error} error - Error that occurred
 * @param {Object} agentDb - AgentDB access
 * @param {Object} logger - Logger instance
 */
async function storeAnalysisError(analysis, error, agentDb, logger) {
  try {
    const errorKey = `storage-error:${analysis.assetId}:${Date.now()}`;
    const errorData = {
      assetId: analysis.assetId,
      error: {
        message: error.message,
        stack: error.stack,
        name: error.name
      },
      analysis: {
        assetType: analysis.assetType,
        fileName: analysis.fileName,
        confidence: analysis.confidence
      },
      timestamp: new Date().toISOString()
    };

    await agentDb.store({
      namespace: 'visual-cache',
      key: errorKey,
      value: errorData,
      ttl: 86400 // 24 hours
    });

  } catch (storageError) {
    logger.error(`Failed to store analysis error:`, storageError);
  }
}

module.exports = {
  handleVisualAnalysisStorage,
  generateSemanticEmbedding,
  storeVisualRelationships,
  createTextualIndex,
  linkSimilarContexts
};