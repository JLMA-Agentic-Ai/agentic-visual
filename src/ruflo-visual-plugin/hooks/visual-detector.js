/**
 * Visual Asset Detection Hook Handler
 *
 * Triggered on: post-file-upload
 * Purpose: Detect visual assets and trigger processing pipeline
 * Integration: Plugin Integration Context -> Visual Processing Context
 */

const path = require('path');
const fs = require('fs').promises;

// Supported visual asset types
const VISUAL_ASSET_PATTERNS = {
  images: /\.(jpg|jpeg|png|gif|webp|bmp|tiff)$/i,
  vectors: /\.(svg|ai|eps)$/i,
  documents: /\.pdf$/i,
  diagrams: /\.(drawio|vsd|vsdx)$/i
};

// Visual asset classification
const ASSET_TYPES = {
  DIAGRAM: 'diagram',
  FLOWCHART: 'flowchart',
  UI_MOCKUP: 'ui-mockup',
  SCREENSHOT: 'screenshot',
  DOCUMENT: 'document',
  CHART: 'chart',
  UNKNOWN: 'unknown'
};

/**
 * Main hook handler for visual asset detection
 * @param {Object} context - Hook execution context
 * @param {Object} context.file - Uploaded file information
 * @param {Object} context.agentDb - AgentDB access
 * @param {Object} context.session - Current session context
 * @param {Object} context.logger - Plugin logger
 * @returns {Promise<void>}
 */
async function handleFileUpload(context) {
  const { file, agentDb, session, logger } = context;

  try {
    logger.info(`Visual detector analyzing file: ${file.name}`);

    // 1. Check if file is a visual asset
    if (!isVisualAsset(file)) {
      logger.debug(`File ${file.name} is not a visual asset, skipping`);
      return;
    }

    // 2. Validate file constraints
    const validation = await validateFile(file);
    if (!validation.valid) {
      logger.warn(`File validation failed for ${file.name}: ${validation.error}`);
      return;
    }

    // 3. Check for existing analysis
    const existingAnalysis = await checkExistingAnalysis(file, agentDb);
    if (existingAnalysis) {
      logger.info(`Existing analysis found for ${file.name}, updating metadata`);
      await updateFileMetadata(file, existingAnalysis, agentDb);
      return;
    }

    // 4. Classify visual asset type
    const assetType = await classifyVisualAsset(file);
    logger.info(`Visual asset classified as: ${assetType}`);

    // 5. Create processing job
    const processingJob = {
      id: generateJobId(file),
      assetId: generateAssetId(file),
      filePath: file.path,
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.mimeType,
      assetType: assetType,
      sessionId: session.id,
      timestamp: new Date().toISOString(),
      status: 'pending',
      metadata: {
        uploadedBy: session.agent?.id,
        originalPath: file.originalPath,
        hash: file.hash || await generateFileHash(file)
      }
    };

    // 6. Store processing job in cache
    await agentDb.store({
      namespace: 'visual-cache',
      key: `job:${processingJob.id}`,
      value: processingJob,
      ttl: 900 // 15 minutes
    });

    // 7. Trigger visual processing pipeline
    await context.emit('visual-asset-detected', {
      job: processingJob,
      file: file,
      assetType: assetType
    });

    logger.info(`Visual asset detection completed for ${file.name}, job ID: ${processingJob.id}`);

  } catch (error) {
    logger.error(`Visual detection failed for ${file.name}:`, error);

    // Store error for debugging
    await context.agentDb.store({
      namespace: 'visual-cache',
      key: `error:${file.name}:${Date.now()}`,
      value: {
        error: error.message,
        file: file.name,
        timestamp: new Date().toISOString()
      },
      ttl: 3600 // 1 hour
    });

    throw error;
  }
}

/**
 * Check if uploaded file is a visual asset
 * @param {Object} file - File information
 * @returns {boolean}
 */
function isVisualAsset(file) {
  const { name, mimeType } = file;

  // Check by MIME type
  if (mimeType) {
    const visualMimeTypes = [
      'image/jpeg', 'image/png', 'image/gif', 'image/webp',
      'image/svg+xml', 'image/bmp', 'image/tiff',
      'application/pdf'
    ];
    if (visualMimeTypes.includes(mimeType)) {
      return true;
    }
  }

  // Check by file extension
  for (const pattern of Object.values(VISUAL_ASSET_PATTERNS)) {
    if (pattern.test(name)) {
      return true;
    }
  }

  return false;
}

/**
 * Validate file against constraints
 * @param {Object} file - File information
 * @returns {Promise<Object>} Validation result
 */
async function validateFile(file) {
  try {
    // Check file size (10MB limit)
    const MAX_SIZE = 10 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      return { valid: false, error: `File size ${file.size} exceeds limit ${MAX_SIZE}` };
    }

    // Check if file exists and is readable
    if (file.path) {
      try {
        await fs.access(file.path, fs.constants.R_OK);
      } catch {
        return { valid: false, error: 'File is not readable or does not exist' };
      }
    }

    return { valid: true };
  } catch (error) {
    return { valid: false, error: error.message };
  }
}

/**
 * Check if visual analysis already exists for this file
 * @param {Object} file - File information
 * @param {Object} agentDb - AgentDB access
 * @returns {Promise<Object|null>} Existing analysis or null
 */
async function checkExistingAnalysis(file, agentDb) {
  try {
    const assetId = generateAssetId(file);
    const existing = await agentDb.retrieve({
      namespace: 'visual-contexts',
      key: assetId
    });
    return existing;
  } catch {
    return null;
  }
}

/**
 * Update metadata for existing file analysis
 * @param {Object} file - File information
 * @param {Object} existingAnalysis - Existing analysis
 * @param {Object} agentDb - AgentDB access
 */
async function updateFileMetadata(file, existingAnalysis, agentDb) {
  const updatedMetadata = {
    ...existingAnalysis.metadata,
    lastAccessed: new Date().toISOString(),
    accessCount: (existingAnalysis.metadata.accessCount || 0) + 1,
    currentPath: file.path
  };

  await agentDb.store({
    namespace: 'visual-contexts',
    key: existingAnalysis.key,
    value: {
      ...existingAnalysis.value,
      metadata: updatedMetadata
    }
  });
}

/**
 * Classify visual asset type based on file characteristics
 * @param {Object} file - File information
 * @returns {Promise<string>} Asset type
 */
async function classifyVisualAsset(file) {
  const { name, mimeType } = file;

  // Basic classification by file name patterns
  const namePatterns = {
    [ASSET_TYPES.FLOWCHART]: /flow|process|workflow|sequence|state/i,
    [ASSET_TYPES.DIAGRAM]: /diagram|architecture|system|model|uml|erd/i,
    [ASSET_TYPES.UI_MOCKUP]: /mockup|wireframe|prototype|ui|ux|screen/i,
    [ASSET_TYPES.SCREENSHOT]: /screenshot|capture|screen/i,
    [ASSET_TYPES.CHART]: /chart|graph|plot|data|analytics/i
  };

  for (const [type, pattern] of Object.entries(namePatterns)) {
    if (pattern.test(name)) {
      return type;
    }
  }

  // Classification by file type
  if (mimeType === 'application/pdf') {
    return ASSET_TYPES.DOCUMENT;
  }

  if (mimeType === 'image/svg+xml') {
    return ASSET_TYPES.DIAGRAM; // SVGs are often diagrams
  }

  return ASSET_TYPES.UNKNOWN;
}

/**
 * Generate unique job ID
 * @param {Object} file - File information
 * @returns {string} Job ID
 */
function generateJobId(file) {
  const timestamp = Date.now();
  const hash = require('crypto')
    .createHash('md5')
    .update(`${file.name}:${file.size}:${timestamp}`)
    .digest('hex')
    .substring(0, 8);
  return `visual-job-${hash}-${timestamp}`;
}

/**
 * Generate unique asset ID
 * @param {Object} file - File information
 * @returns {string} Asset ID
 */
function generateAssetId(file) {
  const hash = require('crypto')
    .createHash('sha256')
    .update(`${file.name}:${file.size}:${file.mimeType}`)
    .digest('hex')
    .substring(0, 16);
  return `visual-asset-${hash}`;
}

/**
 * Generate file hash for content verification
 * @param {Object} file - File information
 * @returns {Promise<string>} File hash
 */
async function generateFileHash(file) {
  if (!file.path) {
    return null;
  }

  try {
    const crypto = require('crypto');
    const fileBuffer = await fs.readFile(file.path);
    return crypto.createHash('sha256').update(fileBuffer).digest('hex');
  } catch (error) {
    return null;
  }
}

module.exports = {
  handleFileUpload,
  isVisualAsset,
  validateFile,
  classifyVisualAsset,
  ASSET_TYPES
};