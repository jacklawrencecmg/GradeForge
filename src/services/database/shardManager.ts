import { Pool } from 'pg';
import ConsistentHash from 'consistent-hash';
import { Logger } from '../utils/logger';

export interface ShardConfig {
  shardCount: number;
  hosts: string[];
  port: number;
  database: string;
  user: string;
  password: string;
}

/**
 * Manages database sharding with consistent hashing
 * Distributes user data across multiple shards
 */
export class ShardManager {
  private shards: Map<number, Pool>;
  private hashRing: ConsistentHash;
  private logger = new Logger('ShardManager');
  private shardCount: number;

  constructor(config: ShardConfig) {
    this.shardCount = config.shardCount;
    this.shards = new Map();
    this.hashRing = new ConsistentHash(config.shardCount);

    // Initialize connection pools for each shard
    for (let i = 0; i < config.shardCount; i++) {
      const pool = new Pool({
        host: config.hosts[i] || `shard-${i}.db.gradeforge.com`,
        port: config.port,
        database: `${config.database}_shard_${i}`,
        user: config.user,
        password: config.password,
        max: 20,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 2000
      });

      pool.on('error', (err) => {
        this.logger.error(`Shard ${i} connection error:`, err);
      });

      this.shards.set(i, pool);
    }

    this.logger.info(`Initialized ${config.shardCount} shards`);
  }

  /**
   * Get shard for user based on consistent hashing
   */
  private getShard(userId: string): Pool {
    const shardId = this.hashRing.getNode(userId) as number;
    const shard = this.shards.get(shardId);

    if (!shard) {
      throw new Error(`Shard ${shardId} not found for user ${userId}`);
    }

    return shard;
  }

  /**
   * Query user-sharded data
   */
  async querySharded(userId: string, query: string, params: any[]): Promise<any> {
    const shard = this.getShard(userId);

    try {
      const result = await shard.query(query, params);
      return result.rows;
    } catch (err) {
      this.logger.error(`Query failed for user ${userId}:`, err);
      throw err;
    }
  }

  /**
   * Execute query on all shards (expensive)
   */
  async queryAllShards(query: string, params: any[] = []): Promise<any[]> {
    const promises = Array.from(this.shards.values()).map((shard) =>
      shard.query(query, params).catch((err) => {
        this.logger.error('Cross-shard query failed:', err);
        return { rows: [] };
      })
    );

    const results = await Promise.all(promises);
    return results.flatMap((r) => r.rows);
  }

  /**
   * Get listings for user (sharded)
   */
  async getUserListings(userId: string, limit: number = 100): Promise<any[]> {
    return this.querySharded(
      userId,
      `SELECT * FROM listings WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2`,
      [userId, limit]
    );
  }

  /**
   * Create listing (sharded by user_id)
   */
  async createListing(userId: string, listing: any): Promise<any> {
    const shard = this.getShard(userId);

    try {
      const result = await shard.query(
        `INSERT INTO listings (user_id, card_id, listing_type, price, condition, description, images, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          userId,
          listing.cardId,
          listing.listingType,
          listing.price,
          listing.condition,
          listing.description,
          JSON.stringify(listing.images),
          'active',
          new Date()
        ]
      );

      return result.rows[0];
    } catch (err) {
      this.logger.error(`Failed to create listing for user ${userId}:`, err);
      throw err;
    }
  }

  /**
   * Search across all shards (cached if possible)
   */
  async searchListings(filters: any, limit: number = 100): Promise<any[]> {
    // This is expensive - should be cached at application level
    const results = await this.queryAllShards(
      `SELECT * FROM listings
       WHERE status = $1
       ${filters.minPrice ? 'AND price >= $2' : ''}
       ${filters.maxPrice ? 'AND price <= $3' : ''}
       ORDER BY created_at DESC
       LIMIT $${filters.maxPrice ? 4 : filters.minPrice ? 3 : 2}`,
      [
        'active',
        ...(filters.minPrice ? [filters.minPrice] : []),
        ...(filters.maxPrice ? [filters.maxPrice] : []),
        limit
      ]
    );

    return results.slice(0, limit);
  }

  /**
   * Get user transactions (may span shards)
   */
  async getUserTransactions(userId: string): Promise<any[]> {
    return this.querySharded(
      userId,
      `SELECT * FROM transactions
       WHERE buyer_id = $1 OR seller_id = $1
       ORDER BY created_at DESC
       LIMIT 100`,
      [userId]
    );
  }

  /**
   * Rebalance data across shards (resharding)
   */
  async rebalanceShards(newShardCount: number): Promise<void> {
    if (newShardCount === this.shardCount) {
      this.logger.info('No rebalancing needed - same shard count');
      return;
    }

    this.logger.info(`Starting rebalancing from ${this.shardCount} to ${newShardCount} shards`);

    // Create new shards
    const newShards = new Map<number, Pool>();
    for (let i = 0; i < newShardCount; i++) {
      newShards.set(
        i,
        new Pool({
          host: `shard-${i}.db.gradeforge.com`,
          database: `gradeforge_shard_${i}`,
          max: 20
        })
      );
    }

    const newHashRing = new ConsistentHash(newShardCount);

    try {
      // Copy data from old shards to new shards
      for (const [oldShardId, oldShard] of this.shards) {
        const result = await oldShard.query('SELECT * FROM listings');

        for (const row of result.rows) {
          const newShardId = newHashRing.getNode(row.user_id);
          const newShard = newShards.get(newShardId);

          if (newShard) {
            await newShard.query(
              `INSERT INTO listings (...) VALUES (...)
               ON CONFLICT DO NOTHING`,
              [/* data */]
            );
          }
        }

        this.logger.info(`Migrated data from shard ${oldShardId}`);
      }

      // Switch to new shards
      this.shards = newShards;
      this.hashRing = newHashRing;
      this.shardCount = newShardCount;

      this.logger.info('Rebalancing complete');
    } catch (err) {
      this.logger.error('Rebalancing failed:', err);
      // Close new shards on failure
      for (const pool of newShards.values()) {
        await pool.end();
      }
      throw err;
    }
  }

  /**
   * Health check for all shards
   */
  async healthCheck(): Promise<Map<number, boolean>> {
    const health = new Map<number, boolean>();

    for (const [shardId, shard] of this.shards) {
      try {
        await shard.query('SELECT 1');
        health.set(shardId, true);
      } catch (err) {
        health.set(shardId, false);
        this.logger.error(`Shard ${shardId} health check failed:`, err);
      }
    }

    return health;
  }

  /**
   * Close all connections
   */
  async close(): Promise<void> {
    for (const shard of this.shards.values()) {
      await shard.end();
    }
    this.logger.info('All shard connections closed');
  }
}
