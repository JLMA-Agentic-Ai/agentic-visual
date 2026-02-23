/**
 * Vision Processing Cache
 * High-performance caching for visual analysis results with TTL and LRU eviction
 */

import { LRUCache } from 'lru-cache';
import { createHash } from 'crypto';

import {
  VisionCache,
  VisualAnalysis,
  CacheMetrics
} from '../types.js';

export class VisionCacheImpl implements VisionCache {
  private cache: LRUCache<string, CacheEntry>;
  private metrics: CacheMetrics;

  constructor(private config: {
    maxSize: number;
    defaultTtl: number;
    enableMetrics: boolean;
  }) {
    this.cache = new LRUCache({
      max: config.maxSize,
      maxAge: config.defaultTtl,
      updateAgeOnGet: true,
      noDeleteOnFetchRejection: true
    });

    this.metrics = {
      hits: 0,
      misses: 0,
      hitRate: 0,
      size: 0,
      memoryUsage: 0
    };
  }

  async get(assetId: string): Promise<VisualAnalysis | null> {
    const cacheKey = this.generateCacheKey(assetId);
    const entry = this.cache.get(cacheKey);

    if (entry && !this.isExpired(entry)) {
      if (this.config.enableMetrics) {
        this.metrics.hits++;
        this.updateHitRate();
      }
      return entry.analysis;
    }

    if (this.config.enableMetrics) {
      this.metrics.misses++;
      this.updateHitRate();
    }

    // Clean up expired entry if it exists
    if (entry) {
      this.cache.delete(cacheKey);
    }

    return null;
  }

  async set(
    assetId: string,
    analysis: VisualAnalysis,
    ttl?: number
  ): Promise<void> {
    const cacheKey = this.generateCacheKey(assetId);
    const expiresAt = Date.now() + (ttl || this.config.defaultTtl);

    const entry: CacheEntry = {
      analysis: this.deepClone(analysis),
      createdAt: Date.now(),
      expiresAt,
      accessCount: 0,
      lastAccessed: Date.now()
    };

    this.cache.set(cacheKey, entry);

    if (this.config.enableMetrics) {
      this.updateMetrics();
    }
  }

  async invalidate(assetId: string): Promise<void> {
    const cacheKey = this.generateCacheKey(assetId);
    this.cache.delete(cacheKey);

    if (this.config.enableMetrics) {
      this.updateMetrics();
    }
  }

  async clear(): Promise<void> {
    this.cache.clear();

    if (this.config.enableMetrics) {
      this.metrics = {
        hits: 0,
        misses: 0,
        hitRate: 0,
        size: 0,
        memoryUsage: 0
      };
    }
  }

  getMetrics(): CacheMetrics {
    if (this.config.enableMetrics) {
      this.updateMetrics();
    }
    return { ...this.metrics };
  }

  // Enhanced cache operations

  async getWithMetadata(assetId: string): Promise<{
    analysis: VisualAnalysis | null;
    cacheHit: boolean;
    metadata?: CacheEntryMetadata;
  }> {
    const cacheKey = this.generateCacheKey(assetId);
    const entry = this.cache.get(cacheKey);

    if (entry && !this.isExpired(entry)) {
      entry.accessCount++;
      entry.lastAccessed = Date.now();

      return {
        analysis: entry.analysis,
        cacheHit: true,
        metadata: {
          createdAt: entry.createdAt,
          expiresAt: entry.expiresAt,
          accessCount: entry.accessCount,
          lastAccessed: entry.lastAccessed
        }
      };
    }

    return {
      analysis: null,
      cacheHit: false
    };
  }

  async bulkGet(assetIds: string[]): Promise<Map<string, VisualAnalysis | null>> {
    const results = new Map<string, VisualAnalysis | null>();

    for (const assetId of assetIds) {
      const analysis = await this.get(assetId);
      results.set(assetId, analysis);
    }

    return results;
  }

  async bulkSet(entries: Array<{
    assetId: string;
    analysis: VisualAnalysis;
    ttl?: number;
  }>): Promise<void> {
    for (const entry of entries) {
      await this.set(entry.assetId, entry.analysis, entry.ttl);
    }
  }

  async getExpiringSoon(thresholdMs: number = 300000): Promise<string[]> {
    const expiringSoon: string[] = [];
    const now = Date.now();

    for (const [key, entry] of this.cache.entries()) {
      if (entry.expiresAt - now < thresholdMs) {
        // Extract asset ID from cache key
        const assetId = this.extractAssetIdFromKey(key);
        if (assetId) {
          expiringSoon.push(assetId);
        }
      }
    }

    return expiringSoon;
  }

  async refreshEntry(assetId: string, ttl?: number): Promise<boolean> {
    const cacheKey = this.generateCacheKey(assetId);
    const entry = this.cache.get(cacheKey);

    if (entry) {
      entry.expiresAt = Date.now() + (ttl || this.config.defaultTtl);
      return true;
    }

    return false;
  }

  // Cache warming and preloading
  async warmCache(
    analysisResults: Array<{ assetId: string; analysis: VisualAnalysis }>
  ): Promise<void> {
    for (const { assetId, analysis } of analysisResults) {
      await this.set(assetId, analysis);
    }
  }

  // Cache statistics and analysis
  async getDetailedStats(): Promise<CacheDetailedStats> {
    let totalSize = 0;
    let oldestEntry = Date.now();
    let newestEntry = 0;
    const entryAges: number[] = [];

    for (const entry of this.cache.values()) {
      totalSize += this.estimateEntrySize(entry);
      entryAges.push(Date.now() - entry.createdAt);

      if (entry.createdAt < oldestEntry) {
        oldestEntry = entry.createdAt;
      }
      if (entry.createdAt > newestEntry) {
        newestEntry = entry.createdAt;
      }
    }

    const averageAge = entryAges.length > 0
      ? entryAges.reduce((sum, age) => sum + age, 0) / entryAges.length
      : 0;

    return {
      ...this.getMetrics(),
      totalEntries: this.cache.size,
      oldestEntryAge: oldestEntry === Date.now() ? 0 : Date.now() - oldestEntry,
      newestEntryAge: newestEntry === 0 ? 0 : Date.now() - newestEntry,
      averageEntryAge: averageAge,
      estimatedMemoryUsage: totalSize
    };
  }

  // Private helper methods

  private generateCacheKey(assetId: string): string {
    return `visual_analysis:${assetId}`;
  }

  private extractAssetIdFromKey(cacheKey: string): string | null {
    const match = cacheKey.match(/^visual_analysis:(.+)$/);
    return match ? match[1] : null;
  }

  private isExpired(entry: CacheEntry): boolean {
    return Date.now() > entry.expiresAt;
  }

  private updateHitRate(): void {
    const total = this.metrics.hits + this.metrics.misses;
    this.metrics.hitRate = total > 0 ? this.metrics.hits / total : 0;
  }

  private updateMetrics(): void {
    this.metrics.size = this.cache.size;
    this.metrics.memoryUsage = this.estimateMemoryUsage();
  }

  private estimateMemoryUsage(): number {
    let total = 0;
    for (const entry of this.cache.values()) {
      total += this.estimateEntrySize(entry);
    }
    return total;
  }

  private estimateEntrySize(entry: CacheEntry): number {
    // Rough estimation of entry size in bytes
    const analysisStr = JSON.stringify(entry.analysis);
    return analysisStr.length * 2 + 100; // UTF-16 + metadata overhead
  }

  private deepClone<T>(obj: T): T {
    return JSON.parse(JSON.stringify(obj));
  }
}

interface CacheEntry {
  analysis: VisualAnalysis;
  createdAt: number;
  expiresAt: number;
  accessCount: number;
  lastAccessed: number;
}

interface CacheEntryMetadata {
  createdAt: number;
  expiresAt: number;
  accessCount: number;
  lastAccessed: number;
}

interface CacheDetailedStats extends CacheMetrics {
  totalEntries: number;
  oldestEntryAge: number;
  newestEntryAge: number;
  averageEntryAge: number;
  estimatedMemoryUsage: number;
}

// Redis-based cache implementation for distributed scenarios
export class RedisCacheImpl implements VisionCache {
  private client: any; // Redis client would be injected
  private keyPrefix = 'visual_analysis:';
  private metrics: CacheMetrics = {
    hits: 0,
    misses: 0,
    hitRate: 0,
    size: 0,
    memoryUsage: 0
  };

  constructor(private config: {
    redisClient: any;
    defaultTtl: number;
    keyPrefix?: string;
  }) {
    this.client = config.redisClient;
    if (config.keyPrefix) {
      this.keyPrefix = config.keyPrefix;
    }
  }

  async get(assetId: string): Promise<VisualAnalysis | null> {
    const key = `${this.keyPrefix}${assetId}`;

    try {
      const data = await this.client.get(key);

      if (data) {
        this.metrics.hits++;
        this.updateHitRate();
        return JSON.parse(data);
      } else {
        this.metrics.misses++;
        this.updateHitRate();
        return null;
      }
    } catch (error) {
      this.metrics.misses++;
      this.updateHitRate();
      return null;
    }
  }

  async set(assetId: string, analysis: VisualAnalysis, ttl?: number): Promise<void> {
    const key = `${this.keyPrefix}${assetId}`;
    const value = JSON.stringify(analysis);
    const expiration = ttl || this.config.defaultTtl;

    await this.client.setex(key, Math.floor(expiration / 1000), value);
  }

  async invalidate(assetId: string): Promise<void> {
    const key = `${this.keyPrefix}${assetId}`;
    await this.client.del(key);
  }

  async clear(): Promise<void> {
    const keys = await this.client.keys(`${this.keyPrefix}*`);
    if (keys.length > 0) {
      await this.client.del(keys);
    }

    this.metrics = {
      hits: 0,
      misses: 0,
      hitRate: 0,
      size: 0,
      memoryUsage: 0
    };
  }

  getMetrics(): CacheMetrics {
    return { ...this.metrics };
  }

  private updateHitRate(): void {
    const total = this.metrics.hits + this.metrics.misses;
    this.metrics.hitRate = total > 0 ? this.metrics.hits / total : 0;
  }
}