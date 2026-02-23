/**
 * Visual Engine Plugin - Post File Upload Hook Handler
 *
 * Automatically processes visual assets after file upload with semantic vectorization
 * Performance target: <0.5ms execution time
 */

const path = require('path');
const crypto = require('crypto');

/**
 * Post file upload hook handler
 * @param {Object} context - Hook execution context
 * @param {Object} context.file - Uploaded file information
 * @param {Object} context.agentDB - Direct AgentDB access
 * @param {Object} context.session - Current session context
 * @param {Object} context.metrics - Performance metrics collector
 * @returns {Promise<Object>} Hook execution result
 */
async function postFileUploadHandler(context) {
  const startTime = performance.now();
  const { file, agentDB, session, metrics, logger } = context;

  try {
    // Validate visual asset
    if (!isVisualAsset(file)) {
      return {
        success: true,
        skipped: true,
        reason: 'Not a visual asset',
        executionTime: performance.now() - startTime
      };
    }

    // Generate unique asset ID
    const assetId = generateAssetId(file);

    // Check if already processed
    const existingAsset = await agentDB.retrieve({
      namespace: 'visual-contexts',
      key: `asset:${assetId}`
    });

    if (existingAsset) {
      logger.debug('Visual asset already processed', { assetId, file: file.name });
      return {
        success: true,
        cached: true,
        assetId,
        executionTime: performance.now() - startTime
      };
    }

    // Create processing job (non-blocking)
    const processingJob = {
      assetId,
      filePath: file.path,
      fileName: file.name,
      mimeType: file.mimeType,
      size: file.size,
      uploadedAt: new Date().toISOString(),
      sessionId: session.id,
      status: 'pending',
      priority: calculatePriority(file)
    };

    // Store processing job in AgentDB
    await agentDB.store({
      namespace: 'visual-processing',
      key: `job:${assetId}`,
      value: processingJob,
      ttl: 3600 // 1 hour TTL for processing jobs
    });

    // Trigger async visual processing (non-blocking)
    setImmediate(() => {
      triggerVisualProcessing(assetId, processingJob, context)
        .catch(error => {
          logger.error('Async visual processing failed', {
            assetId,
            error: error.message
          });
        });
    });

    // Update metrics
    if (metrics) {
      metrics.increment('visual-engine.hooks.post-file-upload.triggered');
      metrics.histogram('visual-engine.hooks.execution-time',
        performance.now() - startTime);
    }

    const executionTime = performance.now() - startTime;
    logger.info('Visual asset queued for processing', {
      assetId,
      file: file.name,
      executionTime
    });

    return {
      success: true,
      assetId,
      processingJobId: `job:${assetId}`,
      status: 'queued',
      executionTime
    };

  } catch (error) {
    const executionTime = performance.now() - startTime;

    if (metrics) {
      metrics.increment('visual-engine.hooks.post-file-upload.error');
    }

    logger.error('Post file upload hook failed', {
      error: error.message,
      stack: error.stack,
      file: file?.name,
      executionTime
    });

    // Graceful degradation - don't block file upload
    return {
      success: false,
      error: error.message,
      gracefulDegradation: true,
      executionTime
    };
  }
}

/**
 * Check if file is a visual asset
 * @param {Object} file - File information
 * @returns {boolean} True if visual asset
 */
function isVisualAsset(file) {
  const visualMimeTypes = [
    'image/png',
    'image/jpeg',
    'image/svg+xml',
    'application/pdf',
    'image/gif',
    'image/webp'
  ];

  const visualExtensions = ['.png', '.jpg', '.jpeg', '.svg', '.pdf', '.gif', '.webp'];
  const extension = path.extname(file.name).toLowerCase();

  return visualMimeTypes.includes(file.mimeType) ||
         visualExtensions.includes(extension);
}

/**
 * Generate unique asset ID
 * @param {Object} file - File information
 * @returns {string} Unique asset ID
 */
function generateAssetId(file) {
  const hash = crypto.createHash('sha256');
  hash.update(file.name);
  hash.update(file.size.toString());
  hash.update(file.path);
  return hash.digest('hex').substring(0, 16);
}

/**
 * Calculate processing priority
 * @param {Object} file - File information
 * @returns {number} Priority score (1-10)
 */
function calculatePriority(file) {
  let priority = 5; // Default priority

  // Increase priority for smaller files (faster processing)
  if (file.size < 1024 * 1024) { // < 1MB
    priority += 2;
  } else if (file.size < 10 * 1024 * 1024) { // < 10MB
    priority += 1;
  }

  // Increase priority for common image formats
  if (file.mimeType?.startsWith('image/')) {
    priority += 1;
  }

  // SVG files are typically lighter to process
  if (file.mimeType === 'image/svg+xml') {
    priority += 1;
  }

  return Math.min(10, priority);
}

/**
 * Trigger async visual processing
 * @param {string} assetId - Asset ID
 * @param {Object} job - Processing job
 * @param {Object} context - Hook context
 */
async function triggerVisualProcessing(assetId, job, context) {
  const { agentDB, logger } = context;

  try {
    // Import visual processing engine (lazy load)
    const { VisualProcessingEngine } = require('../../processing/visual-processing-engine');
    const engine = new VisualProcessingEngine({ agentDB, logger });

    // Process the visual asset
    await engine.processAsset({
      assetId,
      filePath: job.filePath,
      fileName: job.fileName,
      mimeType: job.mimeType,
      sessionId: job.sessionId
    });

    // Update job status
    await agentDB.store({
      namespace: 'visual-processing',
      key: `job:${assetId}`,
      value: {
        ...job,
        status: 'completed',
        completedAt: new Date().toISOString()
      }
    });

    logger.info('Visual asset processing completed', { assetId });

  } catch (error) {
    // Update job status with error
    await agentDB.store({
      namespace: 'visual-processing',
      key: `job:${assetId}`,
      value: {
        ...job,
        status: 'failed',
        error: error.message,
        failedAt: new Date().toISOString()
      }
    });

    logger.error('Visual asset processing failed', {
      assetId,
      error: error.message
    });

    throw error;
  }
}

module.exports = {
  handler: postFileUploadHandler,
  metadata: {
    name: 'post-file-upload',
    version: '1.0.0',
    description: 'Automatically process visual assets after file upload',
    targetExecutionTime: '0.5ms',
    maxExecutionTime: '2ms',
    gracefulDegradation: true
  }
};