/**
 * Visual Processing Engine Types
 * Core type definitions for multimodal LLM integration and semantic vectorization
 */

export interface VisualAsset {
  id: string;
  filePath: string;
  fileName: string;
  mimeType: string;
  size: number;
  uploadedAt: Date;
  metadata?: Record<string, unknown>;
}

export interface VisionRequest {
  asset: VisualAsset;
  analysisType: VisualAnalysisType;
  options?: VisionRequestOptions;
}

export interface VisionRequestOptions {
  maxTokens?: number;
  temperature?: number;
  extractText?: boolean;
  analyzeStructure?: boolean;
  identifyRelationships?: boolean;
  generateSummary?: boolean;
}

export type VisualAnalysisType =
  | 'flowchart'
  | 'diagram'
  | 'ui-mockup'
  | 'screenshot'
  | 'technical-diagram'
  | 'general';

export interface VisualElement {
  type: string;
  content: string;
  position?: BoundingBox;
  confidence: number;
  metadata?: Record<string, unknown>;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface VisualRelationship {
  fromElement: string;
  toElement: string;
  relationshipType: RelationshipType;
  confidence: number;
  description?: string;
}

export type RelationshipType =
  | 'connects-to'
  | 'contains'
  | 'references'
  | 'flows-to'
  | 'depends-on';

export interface VisualAnalysis {
  id: string;
  assetId: string;
  analysisType: VisualAnalysisType;

  // Core Analysis Results
  elements: VisualElement[];
  relationships: VisualRelationship[];
  extractedText: string[];
  summary: string;

  // Classification
  classification: {
    type: VisualAnalysisType;
    confidence: number;
    subtype?: string;
  };

  // Semantic Information
  semanticEmbedding: number[];
  keyTopics: string[];
  intentDetection?: string;

  // Metadata
  processingTime: number;
  apiVersion: string;
  modelUsed: string;
  createdAt: Date;
  qualityScore: number;
}

export interface ProcessingRequest {
  id: string;
  asset: VisualAsset;
  analysisType: VisualAnalysisType;
  priority: ProcessingPriority;
  options: VisionRequestOptions;
  createdAt: Date;
  status: ProcessingStatus;
  retryCount: number;
  maxRetries: number;
}

export type ProcessingPriority = 'low' | 'normal' | 'high' | 'critical';

export type ProcessingStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'timeout'
  | 'cancelled';

export interface ProcessingResult {
  requestId: string;
  analysis?: VisualAnalysis;
  error?: ProcessingError;
  metrics: ProcessingMetrics;
}

export interface ProcessingError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  retryable: boolean;
}

export interface ProcessingMetrics {
  processingTime: number;
  apiLatency: number;
  tokensUsed: number;
  retries: number;
  cacheHit: boolean;
}

export interface VisionProvider {
  name: string;
  analyze(request: VisionRequest): Promise<VisualAnalysis>;
  isAvailable(): Promise<boolean>;
  getCapabilities(): VisionCapabilities;
}

export interface VisionCapabilities {
  supportedFormats: string[];
  maxFileSize: number;
  maxResolution: { width: number; height: number };
  features: VisionFeature[];
  rateLimit: RateLimit;
}

export type VisionFeature =
  | 'text-extraction'
  | 'object-detection'
  | 'relationship-analysis'
  | 'diagram-parsing'
  | 'ui-analysis'
  | 'flowchart-parsing';

export interface RateLimit {
  requestsPerMinute: number;
  tokensPerMinute: number;
  concurrentRequests: number;
}

export interface VisionCache {
  get(assetId: string): Promise<VisualAnalysis | null>;
  set(assetId: string, analysis: VisualAnalysis, ttl?: number): Promise<void>;
  invalidate(assetId: string): Promise<void>;
  clear(): Promise<void>;
  getMetrics(): CacheMetrics;
}

export interface CacheMetrics {
  hits: number;
  misses: number;
  hitRate: number;
  size: number;
  memoryUsage: number;
}

export interface ProcessingEngineConfig {
  provider: {
    name: string;
    apiKey: string;
    endpoint?: string;
    modelVersion: string;
    timeout: number;
  };

  processing: {
    maxConcurrentRequests: number;
    defaultTimeout: number;
    retryAttempts: number;
    retryDelay: number;
    batchSize: number;
  };

  cache: {
    enabled: boolean;
    ttl: number;
    maxSize: number;
    strategy: 'memory' | 'redis' | 'hybrid';
  };

  features: {
    enableTextExtraction: boolean;
    enableStructureAnalysis: boolean;
    enableRelationshipDetection: boolean;
    enableSemanticEmbedding: boolean;
    enableQualityAssessment: boolean;
  };

  performance: {
    targetProcessingTime: number; // 2-3 seconds
    enableMetrics: boolean;
    enableProfiling: boolean;
  };
}

export interface EngineMetrics {
  requests: {
    total: number;
    successful: number;
    failed: number;
    averageTime: number;
  };

  cache: CacheMetrics;

  performance: {
    p95ProcessingTime: number;
    p99ProcessingTime: number;
    throughputPerSecond: number;
  };

  errors: {
    byType: Record<string, number>;
    rateLimitHits: number;
    timeouts: number;
  };
}