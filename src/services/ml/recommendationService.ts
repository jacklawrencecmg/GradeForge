import { BigQuery } from '@google-cloud/bigquery';
import { Logger } from '../../utils/logger';

export interface Recommendation {
  listingId: string;
  cardId: string;
  score: number;
  reasoning: string;
  type: 'similar' | 'trending' | 'personalized';
}

export interface RecommendationResult {
  userId: string;
  recommendations: Recommendation[];
  computedAt: Date;
}

/**
 * Recommendation Service
 * Provides personalized recommendations using collaborative filtering
 */
export class RecommendationService {
  private logger = new Logger('RecommendationService');
  private bigquery: BigQuery;

  // Weights for hybrid algorithm
  private readonly COLLABORATIVE_WEIGHT = 0.6;
  private readonly CONTENT_WEIGHT = 0.4;

  constructor(projectId: string) {
    this.bigquery = new BigQuery({ projectId });
  }

  /**
   * Get personalized recommendations for user
   */
  async getRecommendations(
    userId: string,
    type: 'similar' | 'trending' | 'personalized' = 'personalized',
    limit: number = 10
  ): Promise<RecommendationResult> {
    let recommendations: Recommendation[] = [];

    switch (type) {
      case 'similar':
        recommendations = await this.getSimilarRecommendations(userId, limit);
        break;
      case 'trending':
        recommendations = await this.getTrendingRecommendations(limit);
        break;
      case 'personalized':
        recommendations = await this.getHybridRecommendations(userId, limit);
        break;
    }

    // Log recommendations for tracking
    await this.logRecommendations(userId, recommendations, type);

    return {
      userId,
      recommendations,
      computedAt: new Date()
    };
  }

  /**
   * Similar items based on collaborative filtering
   */
  private async getSimilarRecommendations(userId: string, limit: number): Promise<Recommendation[]> {
    // Find cards user has viewed/purchased
    const userCardsQuery = `
      SELECT DISTINCT card_id
      FROM user_events
      WHERE user_id = @user_id
        AND event_type IN ('view', 'favorite', 'purchase')
        AND created_at > CURRENT_DATE() - INTERVAL '90 DAYS'
      LIMIT 20
    `;

    const userCardsResult = await this.bigquery.query({
      query: userCardsQuery,
      params: { user_id: userId }
    });

    const cardIds = userCardsResult[0].map((row: any) => row.card_id);

    if (cardIds.length === 0) {
      // No history, return trending
      return this.getTrendingRecommendations(limit);
    }

    // Find similar cards based on attributes
    const similarQuery = `
      WITH user_cards AS (
        SELECT
          player,
          year,
          manufacturer,
          ARRAY_AGG(DISTINCT card_id) as card_ids
        FROM cards
        WHERE card_id IN (${cardIds.map((_, i) => `@card_${i}`).join(',')})
        GROUP BY player, year, manufacturer
      )
      SELECT
        l.listing_id,
        l.card_id,
        c.player,
        c.year,
        COUNT(*) as cooccurrence_score
      FROM listings l
      JOIN cards c ON l.card_id = c.card_id
      WHERE (
        (c.player IN (SELECT player FROM user_cards) AND c.year IN (SELECT year FROM user_cards))
        OR (c.manufacturer IN (SELECT manufacturer FROM user_cards))
      )
        AND l.user_id != @user_id
        AND l.status = 'active'
        AND l.created_at > CURRENT_DATE() - INTERVAL '30 DAYS'
      GROUP BY l.listing_id, l.card_id, c.player, c.year
      ORDER BY cooccurrence_score DESC
      LIMIT @limit
    `;

    const params: any = { user_id: userId, limit };
    cardIds.forEach((cardId, i) => {
      params[`card_${i}`] = cardId;
    });

    const result = await this.bigquery.query({
      query: similarQuery,
      params
    });

    return result[0].map((row: any, idx: number) => ({
      listingId: row.listing_id,
      cardId: row.card_id,
      score: 1 - idx * 0.05,
      reasoning: `Similar to cards you've viewed (${row.player}, ${row.year})`,
      type: 'similar' as const
    }));
  }

  /**
   * Trending items based on popularity
   */
  private async getTrendingRecommendations(limit: number): Promise<Recommendation[]> {
    const query = `
      WITH trending_cards AS (
        SELECT
          l.listing_id,
          l.card_id,
          COUNT(DISTINCT CASE WHEN ue.event_type IN ('view', 'favorite') THEN ue.user_id END) as engagement_score,
          COUNT(DISTINCT CASE WHEN t.created_at > CURRENT_DATE() - INTERVAL '7 DAYS' THEN t.id END) as recent_sales
        FROM listings l
        LEFT JOIN user_events ue ON l.listing_id = ue.listing_id
          AND ue.created_at > CURRENT_DATE() - INTERVAL '7 DAYS'
        LEFT JOIN transactions t ON l.listing_id = t.listing_id
        WHERE l.status = 'active'
          AND l.created_at > CURRENT_DATE() - INTERVAL '30 DAYS'
        GROUP BY l.listing_id, l.card_id
      )
      SELECT
        listing_id,
        card_id,
        (engagement_score + recent_sales * 5) as popularity_score
      FROM trending_cards
      ORDER BY popularity_score DESC
      LIMIT @limit
    `;

    const result = await this.bigquery.query({
      query,
      params: { limit }
    });

    return result[0].map((row: any, idx: number) => ({
      listingId: row.listing_id,
      cardId: row.card_id,
      score: 1 - idx * 0.05,
      reasoning: `Trending now - popular this week`,
      type: 'trending' as const
    }));
  }

  /**
   * Hybrid recommendations (60% collaborative, 40% content-based)
   */
  private async getHybridRecommendations(userId: string, limit: number): Promise<Recommendation[]> {
    // Get collaborative scores (item-item similarity)
    const collabQuery = `
      WITH user_interactions AS (
        SELECT
          l.card_id,
          COUNT(*) as interaction_count
        FROM listings l
        JOIN user_events ue ON l.listing_id = ue.listing_id
        WHERE ue.user_id = @user_id
          AND ue.created_at > CURRENT_DATE() - INTERVAL '90 DAYS'
        GROUP BY l.card_id
      ),
      similar_items AS (
        SELECT
          l1.card_id as card_1,
          l2.card_id as card_2,
          COUNT(DISTINCT ue.user_id) as cooccurrence
        FROM listings l1
        JOIN listings l2 ON l1.card_id != l2.card_id
        JOIN user_events ue ON l1.listing_id = ue.listing_id
        WHERE l1.card_id IN (SELECT card_id FROM user_interactions)
          AND ue.created_at > CURRENT_DATE() - INTERVAL '30 DAYS'
        GROUP BY card_1, card_2
      )
      SELECT
        l.listing_id,
        l.card_id,
        SUM(si.cooccurrence) / COUNT(*) as collab_score
      FROM listings l
      JOIN similar_items si ON l.card_id = si.card_2
      WHERE l.user_id != @user_id
        AND l.status = 'active'
      GROUP BY l.listing_id, l.card_id
      ORDER BY collab_score DESC
      LIMIT @limit
    `;

    const collabResult = await this.bigquery.query({
      query: collabQuery,
      params: { user_id: userId, limit }
    });

    const collabScores = new Map<string, number>();
    collabResult[0].forEach((row: any) => {
      collabScores.set(row.listing_id, row.collab_score || 0);
    });

    // Get content-based scores
    const contentQuery = `
      WITH user_preferences AS (
        SELECT
          c.year,
          c.player,
          c.grade,
          COUNT(*) as preference_weight
        FROM user_events ue
        JOIN listings l ON ue.listing_id = l.listing_id
        JOIN cards c ON l.card_id = c.card_id
        WHERE ue.user_id = @user_id
          AND ue.event_type IN ('view', 'favorite')
          AND ue.created_at > CURRENT_DATE() - INTERVAL '90 DAYS'
        GROUP BY c.year, c.player, c.grade
      )
      SELECT
        l.listing_id,
        l.card_id,
        SUM(CASE WHEN c.year IN (SELECT year FROM user_preferences) THEN 2 ELSE 0 END) +
        SUM(CASE WHEN c.player IN (SELECT player FROM user_preferences) THEN 3 ELSE 0 END) +
        SUM(CASE WHEN c.grade >= (SELECT AVG(grade) FROM user_preferences) THEN 1 ELSE 0 END) as content_score
      FROM listings l
      JOIN cards c ON l.card_id = c.card_id
      WHERE l.user_id != @user_id
        AND l.status = 'active'
      GROUP BY l.listing_id, l.card_id
      ORDER BY content_score DESC
      LIMIT @limit
    `;

    const contentResult = await this.bigquery.query({
      query: contentQuery,
      params: { user_id: userId, limit }
    });

    const contentScores = new Map<string, number>();
    contentResult[0].forEach((row: any) => {
      contentScores.set(row.listing_id, row.content_score || 0);
    });

    // Combine scores
    const recommendations: Recommendation[] = [];
    const seen = new Set<string>();

    // Merge both result sets, prioritizing by hybrid score
    const allListings = Array.from(
      new Set([
        ...collabResult[0].map((r: any) => r.listing_id),
        ...contentResult[0].map((r: any) => r.listing_id)
      ])
    );

    allListings.forEach((listingId: string) => {
      if (seen.has(listingId)) return;
      seen.add(listingId);

      const collabScore = (collabScores.get(listingId) || 0) / 100;
      const contentScore = (contentScores.get(listingId) || 0) / 100;
      const hybridScore =
        collabScore * this.COLLABORATIVE_WEIGHT + contentScore * this.CONTENT_WEIGHT;

      if (hybridScore > 0) {
        recommendations.push({
          listingId,
          cardId: '', // Would be populated from listing
          score: Math.min(1, hybridScore),
          reasoning: `Recommended based on your interests`,
          type: 'personalized'
        });
      }
    });

    return recommendations.slice(0, limit);
  }

  /**
   * Log recommendations for performance tracking
   */
  private async logRecommendations(
    userId: string,
    recommendations: Recommendation[],
    type: string
  ): Promise<void> {
    const table = this.bigquery.dataset('ml').table('recommendation_logs');
    await table.insert({
      user_id: userId,
      recommendation_type: type,
      items: JSON.stringify(recommendations.map((r) => r.listingId)),
      scores: JSON.stringify(recommendations.map((r) => r.score)),
      clicked: false,
      converted: false,
      created_at: new Date()
    });
  }

  /**
   * Track recommendation click
   */
  async trackClick(userId: string, listingId: string, type: string): Promise<void> {
    const query = `
      UPDATE ml.recommendation_logs
      SET clicked = TRUE
      WHERE user_id = @user_id
        AND recommendation_type = @type
        AND JSON_EXTRACT_SCALAR(items, '$[0]') = @listing_id
        AND created_at > CURRENT_TIMESTAMP() - INTERVAL '1 HOUR'
      LIMIT 1
    `;

    await this.bigquery.query({
      query,
      params: {
        user_id: userId,
        listing_id: listingId,
        type
      }
    });
  }

  /**
   * Track recommendation conversion (purchase)
   */
  async trackConversion(userId: string, listingId: string): Promise<void> {
    const query = `
      UPDATE ml.recommendation_logs
      SET converted = TRUE
      WHERE user_id = @user_id
        AND JSON_EXTRACT_SCALAR(items, '$[0]') = @listing_id
        AND created_at > CURRENT_TIMESTAMP() - INTERVAL '7 DAYS'
      LIMIT 1
    `;

    await this.bigquery.query({
      query,
      params: {
        user_id: userId,
        listing_id: listingId
      }
    });
  }

  /**
   * Get recommendation performance metrics
   */
  async getMetrics(days: number = 7): Promise<Record<string, number>> {
    const query = `
      SELECT
        recommendation_type,
        COUNT(*) as impressions,
        SUM(CASE WHEN clicked THEN 1 ELSE 0 END) as clicks,
        SUM(CASE WHEN converted THEN 1 ELSE 0 END) as conversions,
        SUM(CASE WHEN clicked THEN 1 ELSE 0 END) / COUNT(*) * 100 as ctr,
        SUM(CASE WHEN converted THEN 1 ELSE 0 END) / SUM(CASE WHEN clicked THEN 1 ELSE 0 END) * 100 as cvr
      FROM ml.recommendation_logs
      WHERE created_at > CURRENT_TIMESTAMP() - INTERVAL '@days DAYS'
      GROUP BY recommendation_type
    `;

    const result = await this.bigquery.query({
      query,
      params: { days }
    });

    const metrics: Record<string, number> = {};
    result[0].forEach((row: any) => {
      metrics[`${row.recommendation_type}_ctr`] = row.ctr || 0;
      metrics[`${row.recommendation_type}_cvr`] = row.cvr || 0;
    });

    return metrics;
  }
}
