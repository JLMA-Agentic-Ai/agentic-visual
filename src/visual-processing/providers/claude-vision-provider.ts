/**
 * Claude 3.5 Sonnet Vision Provider
 * Production integration with Anthropic's multimodal LLM for semantic visual analysis
 */

import Anthropic from '@anthropic-ai/sdk';
import { readFileSync } from 'fs';
import { extname } from 'path';
import sharp from 'sharp';

import {
  VisionProvider,
  VisionRequest,
  VisualAnalysis,
  VisualElement,
  VisualRelationship,
  VisionCapabilities,
  ProcessingError,
  VisualAnalysisType,
  RelationshipType
} from '../types.js';

export class ClaudeVisionProvider implements VisionProvider {
  public readonly name = 'claude-3.5-sonnet';
  private client: Anthropic;
  private readonly apiVersion = '2024-02-15';

  constructor(private config: {
    apiKey: string;
    endpoint?: string;
    timeout: number;
    maxTokens: number;
  }) {
    this.client = new Anthropic({
      apiKey: config.apiKey,
      baseURL: config.endpoint,
      timeout: config.timeout * 1000,
    });
  }

  async analyze(request: VisionRequest): Promise<VisualAnalysis> {
    const startTime = Date.now();

    try {
      // Preprocess the image
      const processedImage = await this.preprocessImage(request.asset);

      // Create vision request
      const prompt = this.buildAnalysisPrompt(request.analysisType, request.options);

      const response = await this.client.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: request.options?.maxTokens || this.config.maxTokens,
        temperature: request.options?.temperature || 0.1,
        messages: [{
          role: 'user',
          content: [
            {
              type: 'text',
              text: prompt
            },
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: this.getMimeType(request.asset.filePath),
                data: processedImage.toString('base64')
              }
            }
          ]
        }]
      });

      // Parse response
      const analysisResult = this.parseVisionResponse(
        response.content[0].type === 'text' ? response.content[0].text : '',
        request
      );

      const processingTime = Date.now() - startTime;

      return {
        ...analysisResult,
        id: `analysis_${Date.now()}_${Math.random().toString(36).slice(2)}`,
        assetId: request.asset.id,
        processingTime,
        apiVersion: this.apiVersion,
        modelUsed: 'claude-3-5-sonnet',
        createdAt: new Date(),
        qualityScore: this.calculateQualityScore(analysisResult)
      };

    } catch (error) {
      throw this.handleError(error, request);
    }
  }

  private async preprocessImage(asset: any): Promise<Buffer> {
    try {
      const imageBuffer = readFileSync(asset.filePath);

      // Optimize image for vision processing
      const processed = await sharp(imageBuffer)
        .resize(1568, 1568, {
          fit: 'inside',
          withoutEnlargement: true
        })
        .jpeg({
          quality: 85,
          progressive: true
        })
        .toBuffer();

      return processed;
    } catch (error) {
      throw new Error(`Image preprocessing failed: ${(error as Error).message}`);
    }
  }

  private buildAnalysisPrompt(
    analysisType: VisualAnalysisType,
    options: any = {}
  ): string {
    const basePrompt = `
You are an expert visual analyst. Analyze this image and provide a comprehensive JSON response with the following structure:

{
  "classification": {
    "type": "${analysisType}",
    "confidence": 0.95,
    "subtype": "detailed_classification"
  },
  "elements": [
    {
      "type": "element_type",
      "content": "extracted_text_or_description",
      "position": { "x": 0, "y": 0, "width": 100, "height": 50 },
      "confidence": 0.9,
      "metadata": {}
    }
  ],
  "relationships": [
    {
      "fromElement": "element_id",
      "toElement": "element_id",
      "relationshipType": "connects-to",
      "confidence": 0.85,
      "description": "relationship_description"
    }
  ],
  "extractedText": ["text1", "text2"],
  "summary": "comprehensive_summary",
  "keyTopics": ["topic1", "topic2"],
  "intentDetection": "detected_intent"
}`;

    let specificInstructions = '';

    switch (analysisType) {
      case 'flowchart':
        specificInstructions = `
Focus on:
- Process steps and decision points
- Flow directions and connections
- Start/end points
- Decision branches and conditions
- Sequential relationships`;
        break;

      case 'diagram':
        specificInstructions = `
Focus on:
- Components and their relationships
- Hierarchical structures
- System boundaries
- Data flows
- Dependencies and connections`;
        break;

      case 'ui-mockup':
        specificInstructions = `
Focus on:
- UI components (buttons, forms, menus)
- Layout structure and hierarchy
- Navigation elements
- User interaction flows
- Content areas and sections`;
        break;

      case 'technical-diagram':
        specificInstructions = `
Focus on:
- Technical components and services
- Network connections
- Data flow directions
- System architecture
- Integration points`;
        break;
    }

    const optionalInstructions = [];
    if (options.extractText) {
      optionalInstructions.push('- Extract all visible text accurately');
    }
    if (options.analyzeStructure) {
      optionalInstructions.push('- Analyze visual hierarchy and structure');
    }
    if (options.identifyRelationships) {
      optionalInstructions.push('- Identify all relationships between elements');
    }

    return `${basePrompt}

${specificInstructions}

Additional requirements:
${optionalInstructions.join('\n')}

Ensure all positions are relative coordinates (0-1 range) and confidence scores are realistic.
Respond ONLY with valid JSON.`;
  }

  private parseVisionResponse(responseText: string, request: VisionRequest): Partial<VisualAnalysis> {
    try {
      // Extract JSON from response
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No valid JSON found in response');
      }

      const parsed = JSON.parse(jsonMatch[0]);

      // Validate and transform the response
      return {
        analysisType: request.analysisType,
        elements: this.validateElements(parsed.elements || []),
        relationships: this.validateRelationships(parsed.relationships || []),
        extractedText: Array.isArray(parsed.extractedText) ? parsed.extractedText : [],
        summary: parsed.summary || 'No summary provided',
        classification: {
          type: request.analysisType,
          confidence: Math.min(Math.max(parsed.classification?.confidence || 0.8, 0), 1),
          subtype: parsed.classification?.subtype
        },
        semanticEmbedding: await this.generateSemanticEmbedding(parsed),
        keyTopics: Array.isArray(parsed.keyTopics) ? parsed.keyTopics : [],
        intentDetection: parsed.intentDetection
      };

    } catch (error) {
      throw new Error(`Failed to parse vision response: ${(error as Error).message}`);
    }
  }

  private validateElements(elements: any[]): VisualElement[] {
    return elements.map((el, index) => ({
      type: el.type || 'unknown',
      content: el.content || '',
      position: this.validateBoundingBox(el.position),
      confidence: Math.min(Math.max(el.confidence || 0.5, 0), 1),
      metadata: el.metadata || { index }
    }));
  }

  private validateRelationships(relationships: any[]): VisualRelationship[] {
    const validTypes: RelationshipType[] = [
      'connects-to', 'contains', 'references', 'flows-to', 'depends-on'
    ];

    return relationships.map(rel => ({
      fromElement: rel.fromElement || '',
      toElement: rel.toElement || '',
      relationshipType: validTypes.includes(rel.relationshipType)
        ? rel.relationshipType
        : 'connects-to',
      confidence: Math.min(Math.max(rel.confidence || 0.5, 0), 1),
      description: rel.description
    }));
  }

  private validateBoundingBox(position: any) {
    if (!position) return undefined;

    return {
      x: Math.min(Math.max(position.x || 0, 0), 1),
      y: Math.min(Math.max(position.y || 0, 0), 1),
      width: Math.min(Math.max(position.width || 0.1, 0.01), 1),
      height: Math.min(Math.max(position.height || 0.1, 0.01), 1)
    };
  }

  private async generateSemanticEmbedding(analysisData: any): Promise<number[]> {
    // Create semantic embedding from analysis results
    const textContent = [
      analysisData.summary,
      ...(analysisData.extractedText || []),
      ...(analysisData.keyTopics || []),
      analysisData.intentDetection
    ].filter(Boolean).join(' ');

    // For production, this would integrate with an embedding model
    // For now, create a deterministic hash-based embedding
    const hash = this.createTextHash(textContent);
    return Array.from({ length: 1536 }, (_, i) =>
      ((hash * (i + 1)) % 1000000) / 1000000 * 2 - 1
    );
  }

  private createTextHash(text: string): number {
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      const char = text.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash);
  }

  private calculateQualityScore(analysis: Partial<VisualAnalysis>): number {
    let score = 0.5; // Base score

    // Factor in classification confidence
    if (analysis.classification?.confidence) {
      score += analysis.classification.confidence * 0.3;
    }

    // Factor in number of elements found
    if (analysis.elements?.length) {
      score += Math.min(analysis.elements.length / 10, 0.2);
    }

    // Factor in relationships found
    if (analysis.relationships?.length) {
      score += Math.min(analysis.relationships.length / 5, 0.1);
    }

    // Factor in extracted text
    if (analysis.extractedText?.length) {
      score += Math.min(analysis.extractedText.length / 20, 0.1);
    }

    return Math.min(score, 1.0);
  }

  private getMimeType(filePath: string): string {
    const ext = extname(filePath).toLowerCase();
    const mimeTypes: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.webp': 'image/webp'
    };

    return mimeTypes[ext] || 'image/jpeg';
  }

  private handleError(error: any, request: VisionRequest): ProcessingError {
    if (error.status === 429) {
      return {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'API rate limit exceeded',
        details: { retryAfter: error.headers?.['retry-after'] },
        retryable: true
      };
    }

    if (error.status === 400) {
      return {
        code: 'INVALID_INPUT',
        message: 'Invalid image format or content',
        details: { error: error.message },
        retryable: false
      };
    }

    if (error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT') {
      return {
        code: 'NETWORK_ERROR',
        message: 'Network connection error',
        details: { originalError: error.code },
        retryable: true
      };
    }

    return {
      code: 'UNKNOWN_ERROR',
      message: error.message || 'An unknown error occurred',
      details: { error: error.toString() },
      retryable: true
    };
  }

  async isAvailable(): Promise<boolean> {
    try {
      // Simple health check - attempt to create a minimal request
      await this.client.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 1,
        messages: [{ role: 'user', content: 'ping' }]
      });
      return true;
    } catch {
      return false;
    }
  }

  getCapabilities(): VisionCapabilities {
    return {
      supportedFormats: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
      maxFileSize: 20 * 1024 * 1024, // 20MB
      maxResolution: { width: 8000, height: 8000 },
      features: [
        'text-extraction',
        'object-detection',
        'relationship-analysis',
        'diagram-parsing',
        'ui-analysis',
        'flowchart-parsing'
      ],
      rateLimit: {
        requestsPerMinute: 60,
        tokensPerMinute: 100000,
        concurrentRequests: 5
      }
    };
  }
}