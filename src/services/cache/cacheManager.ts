import Redis from 'ioredis';
import { Logger } from '../utils/logger';

export interface CacheOptions {
  ttl?: number;  // Time to live in seconds
  tags?: string[];  // For cache invalidation
}

/**
 * Multi-level caching strategy
 * Level 1: Application memory (fastest)
 * Level 2: Redis (fast, shared)
 * Level 3: Database (slow, authoritative)
 */
export class CacheManager {
  private redis: Redis;
  private memory: Map<string, { value: any; expiry: number }> = new Map();
  private logger = new Logger('CacheManager');

  // Configuration
  private readonly MEMORY_CACHE_SIZE = 10000;
  private readonly DEFAULT_TTL = 3600;  // 1 hour
  private readonly STAMPEDE_THRESHOLD = 300;  // 5 minutes

  constructor(redisUrl: string) {
    this.redis = new Redis(redisUrl);

    this.redis.on('error', (err) => {
      this.logger.error('Redis connection error:', err);
    });

    this.redis.on('connect', () => {
      this.logger.info('Connected to Redis');
    });
  }

  /**
   * Get with multi-level caching
   */
  async get(key: string): Promise<any> {
    // Level 1: Memory cache
    const memoryData = this.memory.get(key);
    if (memoryData && memoryData.expiry > Date.now()) {
      this.logger.debug(`Cache hit (memory): ${key}`);
      return memoryData.value;
    }

    // Level 2: Redis
    const redisData = await this.redis.get(key);
    if (redisData) {
      this.logger.debug(`Cache hit (redis): ${key}`);
      const parsed = JSON.parse(redisData);
      this.setMemory(key, parsed);  // Promote to memory
      return parsed;
    }

    this.logger.debug(`Cache miss: ${key}`);
    return null;
  }

  /**
   * Set in multi-level cache
   */
  async set(key: string, value: any, options: CacheOptions = {}): Promise<void> {
    const ttl = options.ttl || this.DEFAULT_TTL;

    // Level 1: Memory cache
    this.setMemory(key, value, ttl);

    // Level 2: Redis
    await this.redis.setex(key, ttl, JSON.stringify(value));

    // Add tags for cache invalidation
    if (options.tags && options.tags.length > 0) {
      for (const tag of options.tags) {
        await this.redis.sadd(`tag:${tag}`, key);
      }
    }

    this.logger.debug(`Cache set: ${key} (ttl: ${ttl}s)`);
  }

  /**
   * Cache stampede prevention (probabilistic early expiration)
   */
  async getWithStampedeProtection(
    key: string,
    regenerate: () => Promise<any>,
    options: CacheOptions = {}
  ): Promise<any> {
    const ttl = options.ttl || this.DEFAULT_TTL;
    const data = await this.get(key);

    if (data) {
      const redisData = await this.redis.ttl(key);

      // If TTL < 25% of original, regenerate in background
      if (redisData > 0 && redisData < ttl * 0.25) {
        this.logger.debug(`Regenerating cache (stampede prevention): ${key}`);

        // Regenerate asynchronously
        regenerate()
          .then((newData) => this.set(key, newData, options))
          .catch((err) => {
            this.logger.error(`Cache regeneration failed: ${key}`, err);
          });
      }

      return data;
    }

    // Cache miss - generate and cache
    const newData = await regenerate();
    await this.set(key, newData, options);
    return newData;
  }

  /**
   * Invalidate by tag
   */
  async invalidateByTag(tag: string): Promise<number> {
    const keys = await this.redis.smembers(`tag:${tag}`);

    if (keys.length === 0) {
      return 0;
    }

    const pipeline = this.redis.pipeline();

    for (const key of keys) {
      pipeline.del(key);
      this.memory.delete(key);
    }

    pipeline.del(`tag:${tag}`);

    await pipeline.exec();

    this.logger.info(`Invalidated ${keys.length} keys for tag: ${tag}`);
    return keys.length;
  }

  /**
   * Cache warming
   */
  async warmCache(
    keys: string[],
    loader: (key: string) => Promise<any>,
    options: CacheOptions = {}
  ): Promise<void> {
    this.logger.info(`Warming cache with ${keys.length} keys`);

    const promises = keys.map(async (key) => {
      try {
        const value = await loader(key);
        await this.set(key, value, options);
      } catch (err) {
        this.logger.error(`Failed to warm cache for key: ${key}`, err);
      }
    });

    await Promise.all(promises);
    this.logger.info('Cache warming complete');
  }

  /**
   * Cache statistics
   */
  async getStats(): Promise<any> {
    const redisInfo = await this.redis.info('stats');
    const memorySize = this.memory.size;
    const redisKeys = await this.redis.dbsize();

    return {
      memory: {
        entries: memorySize,
        maxSize: this.MEMORY_CACHE_SIZE
      },
      redis: {
        keys: redisKeys,
        info: redisInfo
      }
    };
  }

  /**
   * Memory cache management
   */
  private setMemory(key: string, value: any, ttl: number = this.DEFAULT_TTL): void {
    // Simple LRU eviction if size exceeds limit
    if (this.memory.size >= this.MEMORY_CACHE_SIZE) {
      const oldestKey = Array.from(this.memory.entries()).reduce((a, b) =>
        a[1].expiry < b[1].expiry ? a : b
      )[0];
      this.memory.delete(oldestKey);
    }

    this.memory.set(key, {
      value,
      expiry: Date.now() + ttl * 1000
    });
  }

  /**
   * Close Redis connection
   */
  async close(): Promise<void> {
    await this.redis.quit();
    this.memory.clear();
    this.logger.info('Cache manager closed');
  }
}
