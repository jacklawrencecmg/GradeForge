import { BigQuery } from '@google-cloud/bigquery';
import { Logger } from '../../utils/logger';

export interface AnomalyDetectionResult {
  isAnomaly: boolean;
  score: number; // 0-1, higher = more anomalous
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  reason: string;
  metadata: Record<string, any>;
}

/**
 * Anomaly Detection Service
 * Detects fraud, pricing anomalies, and unusual patterns
 */
export class AnomalyDetectionService {
  private logger = new Logger('AnomalyDetectionService');
  private bigquery: BigQuery;

  // Thresholds
  private readonly ANOMALY_THRESHOLD_HIGH = 0.7;
  private readonly ANOMALY_THRESHOLD_MEDIUM = 0.5;
  private readonly ANOMALY_THRESHOLD_LOW = 0.3;

  constructor(projectId: string) {
    this.bigquery = new BigQuery({ projectId });
  }

  /**
   * Check for transaction fraud
   */
  async checkTransactionFraud(transactionData: {
    userId: string;
    amount: number;
    timestamp: Date;
    paymentMethod: string;
    ipAddress: string;
    country: string;
  }): Promise<AnomalyDetectionResult> {
    const { userId, amount, timestamp, ipAddress, country } = transactionData;

    // Get user transaction history
    const historyQuery = `
      SELECT
        AVG(total_amount) as avg_amount,
        STDDEV(total_amount) as std_amount,
        MAX(total_amount) as max_amount,
        COUNT(*) as transaction_count,
        COUNT(DISTINCT DATE(created_at)) as days_active
      FROM transactions
      WHERE user_id = @user_id
        AND created_at > CURRENT_TIMESTAMP() - INTERVAL '90 DAYS'
    `;

    const historyResult = await this.bigquery.query({
      query: historyQuery,
      params: { user_id: userId }
    });

    if (historyResult[0].length === 0) {
      // New user, medium risk
      return {
        isAnomaly: false,
        score: 0.3,
        riskLevel: 'low',
        reason: 'New customer - no history to compare',
        metadata: { userHistory: null }
      };
    }

    const history = historyResult[0][0];
    const avgAmount = history.avg_amount || 0;
    const stdAmount = history.std_amount || 0;

    let score = 0;
    const reasons: string[] = [];

    // Check amount deviation
    if (stdAmount > 0) {
      const zScore = Math.abs((amount - avgAmount) / stdAmount);
      if (zScore > 3) {
        score += 0.3;
        reasons.push(`Amount $${amount} is ${zScore.toFixed(1)}σ from average`);
      }
    }

    // Check velocity (rapid transactions)
    const velocityQuery = `
      SELECT COUNT(*) as recent_count
      FROM transactions
      WHERE user_id = @user_id
        AND created_at > CURRENT_TIMESTAMP() - INTERVAL '1 HOUR'
    `;

    const velocityResult = await this.bigquery.query({
      query: velocityQuery,
      params: { user_id: userId }
    });

    const recentCount = velocityResult[0][0]?.recent_count || 0;
    if (recentCount > 5) {
      score += 0.2;
      reasons.push(`High transaction velocity: ${recentCount} in last hour`);
    }

    // Check geographic anomaly
    const geoQuery = `
      SELECT
        country,
        COUNT(*) as count,
        MAX(created_at) as last_seen
      FROM transactions
      WHERE user_id = @user_id
        AND created_at > CURRENT_TIMESTAMP() - INTERVAL '30 DAYS'
      GROUP BY country
      ORDER BY last_seen DESC
      LIMIT 1
    `;

    const geoResult = await this.bigquery.query({
      query: geoQuery,
      params: { user_id: userId }
    });

    if (geoResult[0].length > 0) {
      const lastCountry = geoResult[0][0].country;
      if (lastCountry !== country) {
        const timeDiff = Date.now() - new Date(geoResult[0][0].last_seen).getTime();
        const hoursDiff = timeDiff / (1000 * 60 * 60);

        // Impossible travel check
        if (hoursDiff < 2) {
          score += 0.4;
          reasons.push(`Impossible travel: ${lastCountry} to ${country} in ${hoursDiff.toFixed(1)} hours`);
        } else if (hoursDiff < 24) {
          score += 0.15;
          reasons.push(`Unusual geographic change to ${country}`);
        }
      }
    }

    // Check new payment method with high amount
    const paymentQuery = `
      SELECT COUNT(*) as uses
      FROM transactions
      WHERE user_id = @user_id
        AND payment_method = @payment_method
        AND created_at > CURRENT_TIMESTAMP() - INTERVAL '30 DAYS'
    `;

    const paymentResult = await this.bigquery.query({
      query: paymentQuery,
      params: { user_id: userId, payment_method: transactionData.paymentMethod }
    });

    const paymentUses = paymentResult[0][0]?.uses || 0;
    if (paymentUses === 0 && amount > avgAmount * 2) {
      score += 0.2;
      reasons.push('New payment method with high amount');
    }

    const riskLevel =
      score > this.ANOMALY_THRESHOLD_HIGH
        ? 'critical'
        : score > this.ANOMALY_THRESHOLD_MEDIUM
        ? 'high'
        : score > this.ANOMALY_THRESHOLD_LOW
        ? 'medium'
        : 'low';

    // Log potential fraud
    if (riskLevel !== 'low') {
      await this.logAnomaly('fraud', userId, score, reasons);
    }

    return {
      isAnomaly: score > this.ANOMALY_THRESHOLD_MEDIUM,
      score: Math.min(1, score),
      riskLevel,
      reason: reasons.join('; '),
      metadata: {
        userAvgAmount: avgAmount,
        userMaxAmount: history.max_amount,
        transactionCount: history.transaction_count,
        recentTransactions: recentCount
      }
    };
  }

  /**
   * Check for pricing anomalies
   */
  async checkPricingAnomaly(listingData: {
    listingId: string;
    cardId: string;
    price: number;
    condition: string;
  }): Promise<AnomalyDetectionResult> {
    const { cardId, price, condition } = listingData;

    // Get comparable pricing
    const query = `
      SELECT
        PERCENTILE_CONT(price, 0.25) OVER() as q1,
        PERCENTILE_CONT(price, 0.5) OVER() as median,
        PERCENTILE_CONT(price, 0.75) OVER() as q3,
        AVG(price) as mean,
        STDDEV(price) as std,
        COUNT(*) as count
      FROM listings
      WHERE card_id = @card_id
        AND condition = @condition
        AND status = 'active'
        AND created_at > CURRENT_DATE() - INTERVAL '30 DAYS'
      LIMIT 1
    `;

    const result = await this.bigquery.query({
      query,
      params: { card_id: cardId, condition }
    });

    if (result[0].length === 0 || result[0][0].count < 3) {
      // Not enough comparables
      return {
        isAnomaly: false,
        score: 0.2,
        riskLevel: 'low',
        reason: 'Insufficient comparable listings',
        metadata: { comparableCount: result[0][0]?.count || 0 }
      };
    }

    const stats = result[0][0];
    const iqr = stats.q3 - stats.q1;
    const lowerBound = stats.q1 - 1.5 * iqr;
    const upperBound = stats.q3 + 1.5 * iqr;

    let score = 0;
    const reasons: string[] = [];

    // IQR-based outlier detection
    if (price < lowerBound) {
      const pctBelowLower = ((lowerBound - price) / stats.median) * 100;
      score = Math.min(0.8, pctBelowLower / 100);
      reasons.push(`Price $${price} is ${pctBelowLower.toFixed(0)}% below market`);
    } else if (price > upperBound) {
      const pctAboveUpper = ((price - upperBound) / stats.median) * 100;
      score = Math.min(0.8, pctAboveUpper / 100);
      reasons.push(`Price $${price} is ${pctAboveUpper.toFixed(0)}% above market`);
    }

    const riskLevel =
      score > this.ANOMALY_THRESHOLD_HIGH
        ? 'high'
        : score > this.ANOMALY_THRESHOLD_MEDIUM
        ? 'medium'
        : 'low';

    if (riskLevel !== 'low') {
      await this.logAnomaly('pricing', listingData.listingId, score, reasons);
    }

    return {
      isAnomaly: score > this.ANOMALY_THRESHOLD_MEDIUM,
      score: Math.min(1, score),
      riskLevel,
      reason: reasons.join('; '),
      metadata: {
        marketMedian: stats.median,
        marketMean: stats.mean,
        q1: stats.q1,
        q3: stats.q3,
        comparableCount: stats.count
      }
    };
  }

  /**
   * Check for grading anomalies
   */
  async checkGradingAnomaly(gradingData: {
    sessionId: string;
    userId: string;
    grade: number;
    cardYear: number;
    cardPlayer: string;
    damageIndicators: string[];
  }): Promise<AnomalyDetectionResult> {
    const { grade, cardYear, damageIndicators } = gradingData;

    // Get historical grading for similar cards
    const query = `
      SELECT
        AVG(grade) as avg_grade,
        STDDEV(grade) as std_grade,
        PERCENTILE_CONT(grade, 0.95) OVER() as p95_grade,
        COUNT(*) as grade_count
      FROM grading_sessions
      WHERE card_year = @card_year
        AND status = 'completed'
        AND created_at > CURRENT_DATE() - INTERVAL '90 DAYS'
      LIMIT 1
    `;

    const result = await this.bigquery.query({
      query,
      params: { card_year: cardYear }
    });

    if (result[0].length === 0) {
      return {
        isAnomaly: false,
        score: 0,
        riskLevel: 'low',
        reason: 'No historical grading data',
        metadata: {}
      };
    }

    const stats = result[0][0];
    let score = 0;
    const reasons: string[] = [];

    // Check if grade is unusually high given damage
    if (damageIndicators.length > 2 && grade > stats.p95_grade) {
      score += 0.4;
      reasons.push(`High grade (${grade}) despite ${damageIndicators.length} damage indicators`);
    }

    // Z-score check
    if (stats.std_grade > 0) {
      const zScore = (grade - stats.avg_grade) / stats.std_grade;
      if (zScore > 2) {
        score += 0.2;
        reasons.push(`Grade ${grade} is ${zScore.toFixed(1)}σ above average`);
      }
    }

    const riskLevel =
      score > this.ANOMALY_THRESHOLD_HIGH
        ? 'high'
        : score > this.ANOMALY_THRESHOLD_MEDIUM
        ? 'medium'
        : 'low';

    if (riskLevel !== 'low') {
      await this.logAnomaly('grading', gradingData.sessionId, score, reasons);
    }

    return {
      isAnomaly: score > this.ANOMALY_THRESHOLD_MEDIUM,
      score: Math.min(1, score),
      riskLevel,
      reason: reasons.join('; '),
      metadata: {
        historicalAvgGrade: stats.avg_grade,
        p95Grade: stats.p95_grade,
        damageCount: damageIndicators.length
      }
    };
  }

  /**
   * Log anomaly for investigation
   */
  private async logAnomaly(
    type: string,
    entityId: string,
    score: number,
    reasons: string[]
  ): Promise<void> {
    const table = this.bigquery.dataset('ml').table('anomalies');
    await table.insert({
      type,
      entity_id: entityId,
      score,
      reasons: JSON.stringify(reasons),
      status: 'flagged',
      created_at: new Date()
    });
  }

  /**
   * Get anomaly statistics
   */
  async getAnomalyStats(type: string, days: number = 7): Promise<Record<string, number>> {
    const query = `
      SELECT
        COUNT(*) as total,
        COUNT(CASE WHEN score > 0.7 THEN 1 END) as high_risk,
        COUNT(CASE WHEN score > 0.5 AND score <= 0.7 THEN 1 END) as medium_risk,
        AVG(score) as avg_score
      FROM ml.anomalies
      WHERE type = @type
        AND created_at > CURRENT_TIMESTAMP() - INTERVAL '@days DAYS'
    `;

    const result = await this.bigquery.query({
      query,
      params: { type, days }
    });

    const stats = result[0][0] || {};
    return {
      total: stats.total || 0,
      highRisk: stats.high_risk || 0,
      mediumRisk: stats.medium_risk || 0,
      avgScore: stats.avg_score || 0
    };
  }
}
