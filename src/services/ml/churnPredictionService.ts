import { BigQuery } from '@google-cloud/bigquery';
import { Logger } from '../../utils/logger';

export interface ChurnPrediction {
  userId: string;
  churnScore: number; // 0-1
  riskCategory: 'high' | 'medium' | 'low';
  daysToChurn: number;
  interventions: string[];
  computedAt: Date;
  validUntil: Date;
}

export interface ChurnFeatures {
  userId: string;
  lifetimeValue: number;
  daysSinceLastPurchase: number;
  purchaseFrequency: number; // purchases per week
  avgOrderValue: number;
  totalTransactions: number;
  supportTickets: number;
  paymentFailures: number;
  sessionDuration: number; // average minutes
  loginFrequency: number; // logins per week
  favoriteCount: number;
  reportingRate: number; // reports per 100 interactions
}

/**
 * Churn Prediction Service
 * Predicts 90-day user churn probability using XGBoost
 */
export class ChurnPredictionService {
  private logger = new Logger('ChurnPredictionService');
  private bigquery: BigQuery;
  private modelId: string = 'churn-xgboost-v1.0.0';

  // Feature thresholds
  private readonly CHURN_THRESHOLD_HIGH = 0.7;
  private readonly CHURN_THRESHOLD_MEDIUM = 0.4;

  constructor(projectId: string) {
    this.bigquery = new BigQuery({ projectId });
  }

  /**
   * Predict churn for a single user
   */
  async predictChurn(userId: string): Promise<ChurnPrediction> {
    const features = await this.extractUserFeatures(userId);
    const score = await this.scoreChurn(features);

    const riskCategory =
      score > this.CHURN_THRESHOLD_HIGH
        ? 'high'
        : score > this.CHURN_THRESHOLD_MEDIUM
        ? 'medium'
        : 'low';

    const daysToChurn = Math.max(1, Math.round((1 - score) * 90));
    const interventions = this.recommendInterventions(features, score);

    const prediction: ChurnPrediction = {
      userId,
      churnScore: score,
      riskCategory,
      daysToChurn,
      interventions,
      computedAt: new Date(),
      validUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
    };

    // Store prediction
    await this.storePrediction(prediction);

    return prediction;
  }

  /**
   * Predict churn for all users (batch)
   */
  async predictChurnBatch(): Promise<Map<string, ChurnPrediction>> {
    const query = `
      SELECT DISTINCT user_id
      FROM users
      WHERE created_at < CURRENT_DATE() - INTERVAL '30 DAYS'
        AND (
          last_activity > CURRENT_DATE() - INTERVAL '90 DAYS'
          OR last_purchase > CURRENT_DATE() - INTERVAL '90 DAYS'
        )
      LIMIT 100000
    `;

    const result = await this.bigquery.query({ query });
    const userIds = result[0].map((row: any) => row.user_id);

    this.logger.info(`Predicting churn for ${userIds.length} users`);

    const predictions = new Map<string, ChurnPrediction>();

    // Process in batches of 1000
    for (let i = 0; i < userIds.length; i += 1000) {
      const batch = userIds.slice(i, i + 1000);

      try {
        const batchPredictions = await Promise.all(
          batch.map((userId) => this.predictChurn(userId))
        );

        batchPredictions.forEach((pred) => {
          predictions.set(pred.userId, pred);
        });
      } catch (err) {
        this.logger.error(`Batch prediction failed for batch ${i}:`, err);
      }
    }

    return predictions;
  }

  /**
   * Extract features for user
   */
  private async extractUserFeatures(userId: string): Promise<ChurnFeatures> {
    const query = `
      SELECT
        users.id as user_id,
        COALESCE(SUM(transactions.total_amount), 0) as lifetime_value,
        COALESCE(DATE_DIFF(CURRENT_DATE(), MAX(transactions.created_at), DAY), 999) as days_since_last_purchase,
        COALESCE(COUNT(DISTINCT CASE WHEN transactions.created_at >= CURRENT_DATE() - INTERVAL '30 DAYS' THEN transactions.id END) / 4.3, 0) as purchase_frequency,
        COALESCE(AVG(transactions.total_amount), 0) as avg_order_value,
        COALESCE(COUNT(transactions.id), 0) as total_transactions,
        COALESCE((SELECT COUNT(*) FROM support_tickets WHERE user_id = users.id), 0) as support_tickets,
        COALESCE((SELECT COUNT(*) FROM transactions WHERE user_id = users.id AND status = 'failed'), 0) as payment_failures,
        COALESCE((SELECT AVG(session_duration) FROM user_sessions WHERE user_id = users.id), 0) as session_duration,
        COALESCE(COUNT(DISTINCT CASE WHEN user_events.event_type = 'login' AND user_events.created_at >= CURRENT_DATE() - INTERVAL '30 DAYS' THEN user_events.id END) / 4.3, 0) as login_frequency,
        COALESCE((SELECT COUNT(*) FROM favorites WHERE user_id = users.id), 0) as favorite_count,
        COALESCE((SELECT COUNT(*) FROM reports WHERE user_id = reports.reporter_id OR user_id = reports.reportee_id) / NULLIF(COUNT(DISTINCT user_events.id), 0), 0) as reporting_rate
      FROM users
      LEFT JOIN transactions ON users.id = transactions.user_id
      LEFT JOIN user_events ON users.id = user_events.user_id
      WHERE users.id = @user_id
      GROUP BY users.id
    `;

    const result = await this.bigquery.query({
      query,
      params: { user_id: userId }
    });

    if (result[0].length === 0) {
      throw new Error(`User ${userId} not found`);
    }

    const row = result[0][0];
    return {
      userId,
      lifetimeValue: row.lifetime_value || 0,
      daysSinceLastPurchase: row.days_since_last_purchase || 999,
      purchaseFrequency: row.purchase_frequency || 0,
      avgOrderValue: row.avg_order_value || 0,
      totalTransactions: row.total_transactions || 0,
      supportTickets: row.support_tickets || 0,
      paymentFailures: row.payment_failures || 0,
      sessionDuration: row.session_duration || 0,
      loginFrequency: row.login_frequency || 0,
      favoriteCount: row.favorite_count || 0,
      reportingRate: row.reporting_rate || 0
    };
  }

  /**
   * Score churn probability using feature weights
   * In production, this would call XGBoost model endpoint
   */
  private async scoreChurn(features: ChurnFeatures): Promise<number> {
    // Feature normalization and weighting
    const weights = {
      lifetimeValue: 0.25, // High LTV = low churn
      daysSinceLastPurchase: 0.25, // Recent activity = low churn
      purchaseFrequency: 0.15, // Active users = low churn
      avgOrderValue: 0.1,
      totalTransactions: 0.1,
      supportTickets: -0.05, // More tickets = higher churn
      paymentFailures: -0.05, // Failed payments = higher churn
      loginFrequency: 0.1
    };

    // Normalize features to 0-1
    const normalized = {
      lifetimeValue: Math.min(features.lifetimeValue / 1000, 1), // $1000 = max
      daysSinceLastPurchase: Math.max(0, 1 - features.daysSinceLastPurchase / 90), // 90 days = no activity
      purchaseFrequency: Math.min(features.purchaseFrequency / 2, 1), // 2 purchases/week = max
      avgOrderValue: Math.min(features.avgOrderValue / 500, 1), // $500 = max
      totalTransactions: Math.min(features.totalTransactions / 50, 1), // 50 transactions = max
      supportTickets: Math.min(1, features.supportTickets / 5), // Normalize
      paymentFailures: Math.min(1, features.paymentFailures / 3),
      loginFrequency: Math.min(features.loginFrequency / 10, 1) // 10 logins/week = max
    };

    // Calculate weighted score
    let score = 0.5; // Base score
    score += normalized.lifetimeValue * weights.lifetimeValue;
    score += normalized.daysSinceLastPurchase * weights.daysSinceLastPurchase;
    score += normalized.purchaseFrequency * weights.purchaseFrequency;
    score += normalized.avgOrderValue * weights.avgOrderValue;
    score += normalized.totalTransactions * weights.totalTransactions;
    score -= normalized.supportTickets * Math.abs(weights.supportTickets);
    score -= normalized.paymentFailures * Math.abs(weights.paymentFailures);
    score += normalized.loginFrequency * weights.loginFrequency;

    // Clamp to 0-1
    return Math.max(0, Math.min(1, score));
  }

  /**
   * Recommend interventions based on churn factors
   */
  private recommendInterventions(features: ChurnFeatures, score: number): string[] {
    const interventions: string[] = [];

    if (features.daysSinceLastPurchase > 60) {
      interventions.push('send_win_back_email');
      interventions.push('offer_discount_code');
    }

    if (features.purchaseFrequency < 0.5) {
      interventions.push('send_personalized_recommendations');
      interventions.push('highlight_trending_items');
    }

    if (features.paymentFailures > 0) {
      interventions.push('update_payment_method');
      interventions.push('offer_payment_plan');
    }

    if (features.supportTickets > 3) {
      interventions.push('priority_customer_support');
      interventions.push('offer_refund_or_replacement');
    }

    if (features.lifetimeValue > 500 && score > this.CHURN_THRESHOLD_HIGH) {
      interventions.push('vip_retention_offer');
      interventions.push('dedicated_account_manager');
    }

    return interventions.slice(0, 3); // Return top 3
  }

  /**
   * Store prediction in database
   */
  private async storePrediction(prediction: ChurnPrediction): Promise<void> {
    const table = this.bigquery.dataset('ml').table('churn_scores');
    await table.insert({
      user_id: prediction.userId,
      score: prediction.churnScore,
      risk_category: prediction.riskCategory,
      computed_at: prediction.computedAt,
      valid_until: prediction.validUntil,
      interventions: JSON.stringify(prediction.interventions)
    });
  }

  /**
   * Get users at high churn risk
   */
  async getHighRiskUsers(limit: number = 1000): Promise<ChurnPrediction[]> {
    const query = `
      SELECT
        user_id,
        score,
        risk_category,
        computed_at,
        valid_until
      FROM ml.churn_scores
      WHERE risk_category = 'high'
        AND valid_until > CURRENT_TIMESTAMP()
      ORDER BY score DESC
      LIMIT @limit
    `;

    const result = await this.bigquery.query({
      query,
      params: { limit }
    });

    return result[0].map((row: any) => ({
      userId: row.user_id,
      churnScore: row.score,
      riskCategory: row.risk_category,
      daysToChurn: 30,
      interventions: [],
      computedAt: row.computed_at,
      validUntil: row.valid_until
    }));
  }

  /**
   * Get churn rate by cohort
   */
  async getChurnRateByCohort(cohortDate: Date): Promise<Record<string, number>> {
    const query = `
      SELECT
        DATE_TRUNC('week', users.created_at) as cohort_week,
        COUNT(DISTINCT CASE WHEN user_events.created_at IS NULL THEN users.id END) / COUNT(DISTINCT users.id) as churn_rate
      FROM users
      LEFT JOIN user_events ON users.id = user_events.user_id
        AND user_events.created_at >= CURRENT_DATE() - INTERVAL '90 DAYS'
      WHERE DATE_TRUNC('week', users.created_at) = @cohort_date
      GROUP BY cohort_week
    `;

    const result = await this.bigquery.query({
      query,
      params: { cohort_date: cohortDate }
    });

    const rates: Record<string, number> = {};
    result[0].forEach((row: any) => {
      rates[row.cohort_week] = row.churn_rate || 0;
    });

    return rates;
  }
}
