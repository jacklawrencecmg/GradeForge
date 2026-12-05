import Redis from 'ioredis';
import { BigQuery } from '@google-cloud/bigquery';
import { Logger } from '../../utils/logger';

export interface Feature {
  key: string;
  value: any;
  timestamp: Date;
  ttl?: number; // seconds
}

export interface FeatureGroup {
  name: string;
  features: Feature[];
  version: string;
  refreshedAt: Date;
}

/**
 * Feature Store
 * Centralized management of online and offline features
 */
export class FeatureStore {
  private logger = new Logger('FeatureStore');
  private redis: Redis;
  private bigquery: BigQuery;

  // Configuration
  private readonly ONLINE_TTL = 3600; // 1 hour
  private readonly OFFLINE_TTL = 2592000; // 30 days

  constructor(redisUrl: string, projectId: string) {
    this.redis = new Redis(redisUrl);
    this.bigquery = new BigQuery({ projectId });

    this.redis.on('error', (err) => {
      this.logger.error('Redis connection error:', err);
    });
  }

  /**
   * Get online feature for user
   */
  async getOnlineFeature(userId: string, featureName: string): Promise<any> {
    const key = `feature:${userId}:${featureName}`;

    try {
      const value = await this.redis.get(key);
      if (value) {
        this.logger.debug(`Feature cache hit: ${key}`);
        return JSON.parse(value);
      }
    } catch (err) {
      this.logger.error(`Failed to get feature from cache: ${key}`, err);
    }

    return null;
  }

  /**
   * Set online feature for user
   */
  async setOnlineFeature(
    userId: string,
    featureName: string,
    value: any,
    ttl: number = this.ONLINE_TTL
  ): Promise<void> {
    const key = `feature:${userId}:${featureName}`;

    try {
      await this.redis.setex(key, ttl, JSON.stringify(value));
      this.logger.debug(`Feature cached: ${key} (TTL: ${ttl}s)`);
    } catch (err) {
      this.logger.error(`Failed to set feature: ${key}`, err);
    }
  }

  /**
   * Get feature group for user (all features)
   */
  async getFeatureGroup(userId: string, groupName: string): Promise<Record<string, any>> {
    const query = `
      SELECT
        feature_name,
        feature_value,
        created_at
      FROM ml.features
      WHERE user_id = @user_id
        AND feature_group = @group_name
        AND created_at > CURRENT_TIMESTAMP() - INTERVAL '24 HOURS'
      ORDER BY created_at DESC
    `;

    try {
      const result = await this.bigquery.query({
        query,
        params: { user_id: userId, group_name: groupName }
      });

      const features: Record<string, any> = {};
      result[0].forEach((row: any) => {
        features[row.feature_name] = JSON.parse(row.feature_value);
      });

      return features;
    } catch (err) {
      this.logger.error(`Failed to get feature group: ${groupName}`, err);
      return {};
    }
  }

  /**
   * Store feature group in both online and offline stores
   */
  async putFeatureGroup(userId: string, groupName: string, features: Record<string, any>): Promise<void> {
    const timestamp = new Date();

    // Online store (Redis)
    for (const [featureName, value] of Object.entries(features)) {
      await this.setOnlineFeature(userId, featureName, value);
    }

    // Offline store (BigQuery)
    const table = this.bigquery.dataset('ml').table('features');
    const rows = Object.entries(features).map(([featureName, value]) => ({
      user_id: userId,
      feature_group: groupName,
      feature_name: featureName,
      feature_value: JSON.stringify(value),
      created_at: timestamp
    }));

    try {
      await table.insert(rows);
      this.logger.info(`Stored feature group: ${groupName} for user ${userId}`);
    } catch (err) {
      this.logger.error(`Failed to store feature group:`, err);
    }
  }

  /**
   * Compute user features (aggregations, transformations)
   */
  async computeUserFeatures(userId: string): Promise<Record<string, any>> {
    const query = `
      SELECT
        users.id as user_id,
        COALESCE(SUM(transactions.total_amount), 0) as lifetime_value,
        COALESCE(COUNT(transactions.id), 0) as transaction_count,
        COALESCE(AVG(transactions.total_amount), 0) as avg_transaction_value,
        COALESCE(DATE_DIFF(CURRENT_DATE(), MAX(transactions.created_at), DAY), 999) as days_since_purchase,
        COALESCE(COUNT(DISTINCT CASE WHEN transactions.created_at >= CURRENT_DATE() - INTERVAL '7 DAYS' THEN transactions.id END), 0) as purchases_7d,
        COALESCE(COUNT(DISTINCT CASE WHEN user_events.event_type = 'login' AND user_events.created_at >= CURRENT_DATE() - INTERVAL '7 DAYS' THEN user_events.id END), 0) as logins_7d,
        COALESCE((SELECT COUNT(*) FROM favorites WHERE user_id = users.id), 0) as favorite_count,
        COALESCE(DATE_DIFF(CURRENT_DATE(), MAX(user_events.created_at), DAY), 999) as days_since_activity
      FROM users
      LEFT JOIN transactions ON users.id = transactions.user_id AND transactions.status = 'completed'
      LEFT JOIN user_events ON users.id = user_events.user_id
      WHERE users.id = @user_id
      GROUP BY users.id
    `;

    try {
      const result = await this.bigquery.query({
        query,
        params: { user_id: userId }
      });

      if (result[0].length === 0) {
        return {};
      }

      return result[0][0];
    } catch (err) {
      this.logger.error(`Failed to compute user features:`, err);
      return {};
    }
  }

  /**
   * Compute item features
   */
  async computeItemFeatures(listingId: string): Promise<Record<string, any>> {
    const query = `
      SELECT
        l.listing_id,
        l.price as current_price,
        DATE_DIFF(CURRENT_DATE(), DATE(l.created_at), DAY) as days_live,
        COALESCE(COUNT(DISTINCT CASE WHEN ue.event_type = 'view' THEN ue.user_id END), 0) as view_count,
        COALESCE(COUNT(DISTINCT CASE WHEN ue.event_type = 'favorite' THEN ue.user_id END), 0) as favorite_count,
        COALESCE(COUNT(DISTINCT CASE WHEN ue.event_type IN ('offer', 'purchase') THEN ue.user_id END), 0) as conversion_count,
        c.grade,
        c.year,
        c.player
      FROM listings l
      LEFT JOIN user_events ue ON l.listing_id = ue.listing_id
      LEFT JOIN cards c ON l.card_id = c.card_id
      WHERE l.listing_id = @listing_id
      GROUP BY l.listing_id, l.price, l.created_at, c.grade, c.year, c.player
    `;

    try {
      const result = await this.bigquery.query({
        query,
        params: { listing_id: listingId }
      });

      if (result[0].length === 0) {
        return {};
      }

      return result[0][0];
    } catch (err) {
      this.logger.error(`Failed to compute item features:`, err);
      return {};
    }
  }

  /**
   * Compute market features
   */
  async computeMarketFeatures(cardId: string): Promise<Record<string, any>> {
    const query = `
      SELECT
        PERCENTILE_CONT(l.price, 0.5) OVER() as median_price,
        AVG(l.price) as mean_price,
        COUNT(DISTINCT l.listing_id) as active_listings,
        COUNT(DISTINCT CASE WHEN ue.event_type IN ('view', 'favorite') THEN ue.user_id END) as market_interest,
        COUNT(DISTINCT CASE WHEN t.created_at >= CURRENT_DATE() - INTERVAL '7 DAYS' THEN t.id END) as sales_7d
      FROM listings l
      LEFT JOIN user_events ue ON l.listing_id = ue.listing_id
        AND ue.created_at >= CURRENT_DATE() - INTERVAL '7 DAYS'
      LEFT JOIN transactions t ON l.listing_id = t.listing_id
      WHERE l.card_id = @card_id
        AND l.status = 'active'
      LIMIT 1
    `;

    try {
      const result = await this.bigquery.query({
        query,
        params: { card_id: cardId }
      });

      if (result[0].length === 0) {
        return {};
      }

      return result[0][0];
    } catch (err) {
      this.logger.error(`Failed to compute market features:`, err);
      return {};
    }
  }

  /**
   * Warm cache for all users (batch)
   */
  async warmUserFeatures(limit: number = 10000): Promise<void> {
    this.logger.info(`Warming feature cache for ${limit} users`);

    const query = `
      SELECT DISTINCT user_id
      FROM users
      WHERE created_at < CURRENT_DATE() - INTERVAL '7 DAYS'
      LIMIT @limit
    `;

    const result = await this.bigquery.query({
      query,
      params: { limit }
    });

    const userIds = result[0].map((row: any) => row.user_id);

    for (const userId of userIds) {
      try {
        const features = await this.computeUserFeatures(userId);
        await this.putFeatureGroup(userId, 'user', features);
      } catch (err) {
        this.logger.error(`Failed to warm features for user ${userId}:`, err);
      }
    }

    this.logger.info(`Feature cache warming complete`);
  }

  /**
   * Get feature freshness
   */
  async getFeatureFreshness(userId: string, featureName: string): Promise<number> {
    const query = `
      SELECT
        created_at
      FROM ml.features
      WHERE user_id = @user_id
        AND feature_name = @feature_name
      ORDER BY created_at DESC
      LIMIT 1
    `;

    try {
      const result = await this.bigquery.query({
        query,
        params: { user_id: userId, feature_name: featureName }
      });

      if (result[0].length === 0) {
        return Infinity; // Never computed
      }

      const createdAt = new Date(result[0][0].created_at);
      const ageHours = (Date.now() - createdAt.getTime()) / (1000 * 60 * 60);
      return ageHours;
    } catch (err) {
      this.logger.error(`Failed to get feature freshness:`, err);
      return Infinity;
    }
  }

  /**
   * Close connections
   */
  async close(): Promise<void> {
    await this.redis.quit();
    this.logger.info('Feature store closed');
  }
}
