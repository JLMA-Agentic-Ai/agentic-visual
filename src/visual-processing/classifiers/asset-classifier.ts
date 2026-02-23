/**
 * Visual Asset Classifier
 * Intelligent classification of visual assets for optimized processing
 */

import { readFileSync } from 'fs';
import { extname, basename } from 'path';
import sharp from 'sharp';

import {
  VisualAsset,
  VisualAnalysisType,
  ProcessingPriority
} from '../types.js';

export class VisualAssetClassifier {
  private static readonly SUPPORTED_FORMATS = new Set([
    '.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.pdf'
  ]);

  private static readonly ANALYSIS_TYPE_PATTERNS = new Map([
    // Flowchart indicators
    ['flowchart', [
      'flow', 'process', 'workflow', 'diagram',
      'decision', 'chart', 'logic'
    ]],

    // UI/UX mockups
    ['ui-mockup', [
      'mockup', 'wireframe', 'ui', 'ux', 'interface',
      'screen', 'app', 'web', 'mobile'
    ]],

    // Technical diagrams
    ['technical-diagram', [
      'architecture', 'system', 'network', 'database',
      'api', 'service', 'infrastructure', 'deployment'
    ]],

    // Screenshots
    ['screenshot', [
      'screenshot', 'screen', 'capture', 'snap'
    ]]
  ]);

  constructor(private config: ClassifierConfig = {}) {
    this.config = {
      enableFileAnalysis: true,
      enableMetadataExtraction: true,
      enableContentHinting: true,
      ...config
    };
  }

  /**
   * Classify a visual asset and determine optimal processing approach
   */
  async classify(asset: VisualAsset): Promise<ClassificationResult> {
    try {
      // Basic validation
      this.validateAsset(asset);

      const classification: ClassificationResult = {
        analysisType: 'general',
        confidence: 0.5,
        priority: 'normal',
        processingHints: {},
        metadata: {},
        isSupported: true,
        estimatedComplexity: 'medium'
      };

      // File-based classification
      await this.classifyByFilename(asset, classification);

      // Content-based classification (if enabled)
      if (this.config.enableFileAnalysis) {
        await this.classifyByContent(asset, classification);
      }

      // Metadata extraction
      if (this.config.enableMetadataExtraction) {
        await this.extractMetadata(asset, classification);
      }

      // Processing hints generation
      this.generateProcessingHints(classification);

      // Final confidence and priority adjustment
      this.adjustConfidenceAndPriority(classification);

      return classification;

    } catch (error) {
      return {
        analysisType: 'general',
        confidence: 0.1,
        priority: 'low',
        processingHints: {},
        metadata: { error: (error as Error).message },
        isSupported: false,
        estimatedComplexity: 'unknown'
      };
    }
  }

  /**
   * Batch classify multiple assets
   */
  async batchClassify(assets: VisualAsset[]): Promise<ClassificationResult[]> {
    const results: ClassificationResult[] = [];

    for (const asset of assets) {
      const result = await this.classify(asset);
      results.push(result);
    }

    return results;
  }

  /**
   * Get classification confidence for a specific analysis type
   */
  static getTypeConfidence(filename: string, analysisType: VisualAnalysisType): number {
    const patterns = this.ANALYSIS_TYPE_PATTERNS.get(analysisType) || [];
    const lowerFilename = filename.toLowerCase();

    let matches = 0;
    for (const pattern of patterns) {
      if (lowerFilename.includes(pattern)) {
        matches++;
      }
    }

    return Math.min(matches / patterns.length, 1.0);
  }

  /**
   * Determine if an asset is supported
   */
  static isSupported(asset: VisualAsset): boolean {
    const ext = extname(asset.filePath).toLowerCase();
    return this.SUPPORTED_FORMATS.has(ext);
  }

  // Private classification methods

  private validateAsset(asset: VisualAsset): void {
    if (!asset.filePath || !asset.fileName) {
      throw new Error('Invalid asset: missing file path or name');
    }

    const ext = extname(asset.filePath).toLowerCase();
    if (!VisualAssetClassifier.SUPPORTED_FORMATS.has(ext)) {
      throw new Error(`Unsupported file format: ${ext}`);
    }

    if (asset.size > 50 * 1024 * 1024) { // 50MB limit
      throw new Error('File size exceeds maximum limit');
    }
  }

  private async classifyByFilename(
    asset: VisualAsset,
    classification: ClassificationResult
  ): Promise<void> {
    const filename = asset.fileName.toLowerCase();
    let highestConfidence = 0;

    // Test each analysis type
    for (const [type, patterns] of VisualAssetClassifier.ANALYSIS_TYPE_PATTERNS.entries()) {
      let confidence = 0;

      for (const pattern of patterns) {
        if (filename.includes(pattern)) {
          confidence += 0.8 / patterns.length;
        }
      }

      if (confidence > highestConfidence) {
        highestConfidence = confidence;
        classification.analysisType = type as VisualAnalysisType;
        classification.confidence = confidence;
      }
    }

    // Special handling for specific extensions
    const ext = extname(asset.filePath).toLowerCase();
    if (ext === '.svg') {
      classification.analysisType = 'diagram';
      classification.confidence = Math.max(classification.confidence, 0.7);
      classification.processingHints.vectorGraphics = true;
    } else if (ext === '.pdf') {
      classification.processingHints.multiPage = true;
      classification.estimatedComplexity = 'high';
    }
  }

  private async classifyByContent(
    asset: VisualAsset,
    classification: ClassificationResult
  ): Promise<void> {
    try {
      if (extname(asset.filePath).toLowerCase() === '.pdf') {
        // PDF requires special handling
        await this.analyzePdfContent(asset, classification);
        return;
      }

      // For image files, analyze using sharp
      const imageBuffer = readFileSync(asset.filePath);
      const metadata = await sharp(imageBuffer).metadata();

      // Image size analysis
      if (metadata.width && metadata.height) {
        const aspectRatio = metadata.width / metadata.height;

        // Wide images often indicate flowcharts or process diagrams
        if (aspectRatio > 2.0) {
          if (classification.analysisType === 'general') {
            classification.analysisType = 'flowchart';
            classification.confidence = 0.6;
          }
        }

        // Square or portrait images often indicate UI mockups
        if (aspectRatio <= 1.2) {
          if (classification.analysisType === 'general' || classification.confidence < 0.5) {
            classification.analysisType = 'ui-mockup';
            classification.confidence = 0.5;
          }
        }

        // Resolution-based complexity estimation
        const pixels = metadata.width * metadata.height;
        if (pixels > 2000000) { // > 2MP
          classification.estimatedComplexity = 'high';
        } else if (pixels < 500000) { // < 0.5MP
          classification.estimatedComplexity = 'low';
        }
      }

      // Color depth analysis
      if (metadata.channels === 1) {
        // Grayscale images might be technical diagrams
        classification.processingHints.grayscale = true;
      }

    } catch (error) {
      // Content analysis failed, rely on filename classification
      classification.metadata.contentAnalysisError = (error as Error).message;
    }
  }

  private async analyzePdfContent(
    asset: VisualAsset,
    classification: ClassificationResult
  ): Promise<void> {
    // In production, this would use PDF parsing libraries
    // For now, basic heuristics based on size and filename
    classification.processingHints.multiPage = true;
    classification.estimatedComplexity = 'high';

    if (asset.size > 10 * 1024 * 1024) { // 10MB+
      classification.estimatedComplexity = 'very-high';
      classification.priority = 'low'; // Lower priority for large PDFs
    }
  }

  private async extractMetadata(
    asset: VisualAsset,
    classification: ClassificationResult
  ): Promise<void> {
    try {
      // Basic file metadata
      classification.metadata.fileSize = asset.size;
      classification.metadata.mimeType = asset.mimeType;
      classification.metadata.extension = extname(asset.filePath);

      // Extract image metadata if it's an image
      if (asset.mimeType.startsWith('image/') && asset.mimeType !== 'image/svg+xml') {
        const imageBuffer = readFileSync(asset.filePath);
        const metadata = await sharp(imageBuffer).metadata();

        classification.metadata.dimensions = {
          width: metadata.width,
          height: metadata.height
        };
        classification.metadata.colorSpace = metadata.space;
        classification.metadata.hasAlpha = metadata.hasAlpha;
        classification.metadata.channels = metadata.channels;
      }

    } catch (error) {
      classification.metadata.metadataError = (error as Error).message;
    }
  }

  private generateProcessingHints(classification: ClassificationResult): void {
    const hints = classification.processingHints;

    // Analysis type specific hints
    switch (classification.analysisType) {
      case 'flowchart':
        hints.prioritizeRelationships = true;
        hints.detectFlowDirection = true;
        hints.extractProcessSteps = true;
        break;

      case 'ui-mockup':
        hints.detectUIComponents = true;
        hints.analyzeLayers = true;
        hints.extractInteractionElements = true;
        break;

      case 'technical-diagram':
        hints.identifyComponents = true;
        hints.analyzeConnections = true;
        hints.extractTechnicalTerms = true;
        break;

      case 'diagram':
        hints.analyzeStructure = true;
        hints.identifyHierarchy = true;
        break;

      case 'screenshot':
        hints.extractUIText = true;
        hints.detectWindows = true;
        break;
    }

    // Complexity-based hints
    switch (classification.estimatedComplexity) {
      case 'low':
        hints.fastProcessing = true;
        hints.reduceTokenUsage = true;
        break;

      case 'high':
      case 'very-high':
        hints.enableDeepAnalysis = true;
        hints.useMaxTokens = true;
        hints.enableRetries = true;
        break;
    }

    // File format specific hints
    if (classification.metadata.extension === '.svg') {
      hints.parseVectorElements = true;
    }

    if (classification.processingHints.multiPage) {
      hints.processPageByPage = true;
    }
  }

  private adjustConfidenceAndPriority(classification: ClassificationResult): void {
    // Boost confidence for strong filename indicators
    const filename = classification.metadata.filename || '';
    if (filename && classification.confidence < 0.8) {
      const additionalConfidence = VisualAssetClassifier.getTypeConfidence(
        filename,
        classification.analysisType
      );
      classification.confidence = Math.min(
        classification.confidence + additionalConfidence * 0.3,
        0.95
      );
    }

    // Adjust priority based on analysis type and complexity
    if (classification.analysisType === 'flowchart' || classification.analysisType === 'technical-diagram') {
      if (classification.priority === 'normal') {
        classification.priority = 'high';
      }
    }

    if (classification.estimatedComplexity === 'very-high') {
      if (classification.priority === 'high') {
        classification.priority = 'normal'; // Balance load
      }
    }

    // Ensure minimum confidence for supported files
    if (classification.isSupported && classification.confidence < 0.3) {
      classification.confidence = 0.3;
    }
  }
}

// Supporting interfaces

interface ClassifierConfig {
  enableFileAnalysis?: boolean;
  enableMetadataExtraction?: boolean;
  enableContentHinting?: boolean;
}

export interface ClassificationResult {
  analysisType: VisualAnalysisType;
  confidence: number;
  priority: ProcessingPriority;
  processingHints: ProcessingHints;
  metadata: Record<string, any>;
  isSupported: boolean;
  estimatedComplexity: ComplexityLevel;
}

interface ProcessingHints {
  // Analysis hints
  prioritizeRelationships?: boolean;
  detectFlowDirection?: boolean;
  extractProcessSteps?: boolean;
  detectUIComponents?: boolean;
  analyzeLayers?: boolean;
  extractInteractionElements?: boolean;
  identifyComponents?: boolean;
  analyzeConnections?: boolean;
  extractTechnicalTerms?: boolean;
  analyzeStructure?: boolean;
  identifyHierarchy?: boolean;
  extractUIText?: boolean;
  detectWindows?: boolean;

  // Processing hints
  fastProcessing?: boolean;
  reduceTokenUsage?: boolean;
  enableDeepAnalysis?: boolean;
  useMaxTokens?: boolean;
  enableRetries?: boolean;

  // Format hints
  parseVectorElements?: boolean;
  multiPage?: boolean;
  processPageByPage?: boolean;
  vectorGraphics?: boolean;
  grayscale?: boolean;

  [key: string]: any;
}

type ComplexityLevel = 'low' | 'medium' | 'high' | 'very-high' | 'unknown';