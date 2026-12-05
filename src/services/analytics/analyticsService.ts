import { BigQuery } from '@google-cloud/bigquery';
import { Logger } from '../utils/logger';

export interface DashboardMetrics {
  activeUsers: number;
  newUsers: number;
  marketplaceGMV: number;
  averageOrderValue: number;
  conversionRate: number;
  userRetention: number;
}

/**
 * Business Intelligence & Analytics Service
 * Provides real-time metrics, cohort analysis, and predictive insights
 */
export class AnalyticsService {
  private bigquery: BigQuery;
  private logger = new Logger('AnalyticsService');

  constructor(projectId: string) {
    this.bigquery = new BigQuery({ projectId });
  }

  /**
   * Get dashboard metrics for time period
   */
  async getDashboardMetrics(timeRange: 'day' | 'week' | 'month'): Promise<DashboardMetrics> {
    const startTime = this.getStartTime(timeRange);
    const now = new Date();

    const [
      activeUsers,
      newUsers,
      marketplaceGMV,
      averageOrderValue,
      conversionRate,
      userRetention
    ] = await Promise.all([
      this.getActiveUsers(startTime, now),
      this.getNewUsers(startTime, now),
      this.getMarketplaceGMV(startTime, now),
      this.getAverageOrderValue(startTime, now),
      this.getConversionRate(startTime, now),
      this.getUserRetention(timeRange)
    ]);

    return {
      activeUsers,
      newUsers,
      marketplaceGMV,
      averageOrderValue,
      conversionRate,
      userRetention,
      timestamp: now
    };
  }

  /**
   * Get active users in period
   */
  async getActiveUsers(startTime: Date, endTime: Date): Promise<number> {
    const query = `
      SELECT COUNT(DISTINCT user_id) as count
      FROM user_events
      WHERE event_timestamp >= @start_time
        AND event_timestamp < @end_time
        AND event_type IN ('login', 'grading_session', 'purchase')
    `;

    const result = await this.bigquery.query({
      query,
      params: {
        start_time: startTime,
        end_time: endTime
      }
    });

    return result[0][0]?.count || 0;
  }

  /**
   * Get new users in period
   */
  async getNewUsers(startTime: Date, endTime: Date): Promise<number> {
    const query = `
      SELECT COUNT(DISTINCT user_id) as count
      FROM users
      WHERE created_at >= @start_time
        AND created_at < @end_time
    `;

    const result = await this.bigquery.query({
      query,
      params: {
        start_time: startTime,
        end_time: endTime
      }
    });

    return result[0][0]?.count || 0;
  }

  /**
   * Get marketplace GMV (Gross Merchandise Value)
   */
  async getMarketplaceGMV(startTime: Date, endTime: Date): Promise<number> {
    const query = `
      SELECT SUM(total_amount) as gmv
      FROM transactions
      WHERE created_at >= @start_time
        AND created_at < @end_time
        AND status = 'completed'
    `;

    const result = await this.bigquery.query({
      query,
      params: {
        start_time: startTime,
        end_time: endTime
      }
    });

    return result[0][0]?.gmv || 0;
  }

  /**
   * Get average order value
   */
  async getAverageOrderValue(startTime: Date, endTime: Date): Promise<number> {
    const query = `
      SELECT AVG(total_amount) as aov
      FROM transactions
      WHERE created_at >= @start_time
        AND created_at < @end_time
        AND status = 'completed'
    `;

    const result = await this.bigquery.query({
      query,
      params: {
        start_time: startTime,
        end_time: endTime
      }
    });

    return result[0][0]?.aov || 0;
  }

  /**
   * Get conversion rate
   */
  async getConversionRate(startTime: Date, endTime: Date): Promise<number> {
    const query = `
      SELECT
        COUNT(DISTINCT CASE WHEN status = 'completed' THEN user_id END) /
        COUNT(DISTINCT user_id) as conversion_rate
      FROM (
        SELECT user_id, status
        FROM transactions
        WHERE created_at >= @start_time
          AND created_at < @end_time
      )
    `;

    const result = await this.bigquery.query({
      query,
      params: {
        start_time: startTime,
        end_time: endTime
      }
    });

    return (result[0][0]?.conversion_rate || 0) * 100;
  }

  /**
   * Get user retention rate
   */
  async getUserRetention(timeRange: 'day' | 'week' | 'month'): Promise<number> {
    const cohortPeriod = timeRange === 'day' ? 'DAY' : timeRange === 'week' ? 'WEEK' : 'MONTH';

    const query = `
      SELECT
        COUNT(DISTINCT cohort_users.user_id) /
        COUNT(DISTINCT new_users.user_id) as retention_rate
      FROM (
        SELECT DISTINCT user_id
        FROM users
        WHERE DATE_TRUNC(created_at, ${cohortPeriod}) = DATE_TRUNC(CURRENT_DATE(), ${cohortPeriod})
      ) new_users
      LEFT JOIN (
        SELECT DISTINCT user_id
        FROM user_events
        WHERE DATE_TRUNC(event_timestamp, ${cohortPeriod}) =
              DATE_TRUNC(CURRENT_DATE(), ${cohortPeriod})
      ) cohort_users
      ON new_users.user_id = cohort_users.user_id
    `;

    const result = await this.bigquery.query({ query });

    return (result[0][0]?.retention_rate || 0) * 100;
  }

  /**
   * Cohort analysis
   */
  async getCohortAnalysis(cohortDate: Date): Promise<any[]> {
    const query = `
      SELECT
        DATE_TRUNC('week', users.created_at) as cohort_week,
        EXTRACT(WEEK FROM user_events.event_timestamp) -
        EXTRACT(WEEK FROM users.created_at) as weeks_since_signup,
        COUNT(DISTINCT users.user_id) as users,
        AVG(transactions.total_amount) as avg_order_value
      FROM users
      LEFT JOIN user_events ON users.user_id = user_events.user_id
      LEFT JOIN transactions ON users.user_id = transactions.user_id
      WHERE DATE_TRUNC('week', users.created_at) = @cohort_date
      GROUP BY cohort_week, weeks_since_signup
      ORDER BY weeks_since_signup ASC
    `;

    const result = await this.bigquery.query({
      query,
      params: { cohort_date: cohortDate }
    });

    return result[0];
  }

  /**
   * Funnel analysis (grading workflow)
   */
  async getGradingFunnel(timeRange: 'day' | 'week' | 'month'): Promise<any> {
    const startTime = this.getStartTime(timeRange);

    const funnelQuery = `
      SELECT
        'session_created' as step,
        COUNT(DISTINCT session_id) as count
      FROM grading_sessions
      WHERE created_at >= @start_time
      UNION ALL
      SELECT
        'card_identified',
        COUNT(DISTINCT session_id)
      FROM grading_sessions
      WHERE created_at >= @start_time AND card_id IS NOT NULL
      UNION ALL
      SELECT
        'images_uploaded',
        COUNT(DISTINCT session_id)
      FROM grading_sessions
      WHERE created_at >= @start_time AND images IS NOT NULL
      UNION ALL
      SELECT
        'analysis_completed',
        COUNT(DISTINCT session_id)
      FROM grading_sessions
      WHERE created_at >= @start_time AND status = 'analyzed'
      UNION ALL
      SELECT
        'report_generated',
        COUNT(DISTINCT session_id)
      FROM grading_sessions
      WHERE created_at >= @start_time AND status = 'completed'
    `;

    const result = await this.bigquery.query({
      query: funnelQuery,
      params: { start_time: startTime }
    });

    return result[0];
  }

  /**
   * User segmentation
   */
  async getUserSegments(): Promise<any> {
    const query = `
      SELECT
        CASE
          WHEN total_gmv > 10000 THEN 'whales'
          WHEN total_gmv BETWEEN 1000 AND 10000 THEN 'dolphins'
          WHEN total_gmv < 1000 THEN 'minnows'
          ELSE 'inactive'
        END as segment,
        COUNT(DISTINCT user_id) as count,
        AVG(total_gmv) as avg_gmv,
        AVG(purchase_frequency) as avg_frequency
      FROM user_summary
      GROUP BY segment
    `;

    const result = await this.bigquery.query({ query });

    return result[0];
  }

  /**
   * Helper to get start time for period
   */
  private getStartTime(timeRange: 'day' | 'week' | 'month'): Date {
    const now = new Date();

    switch (timeRange) {
      case 'day':
        return new Date(now.getTime() - 24 * 60 * 60 * 1000);
      case 'week':
        return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      case 'month':
        return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }
  }

  /**
   * Log event for analytics
   */
  async logEvent(event: any): Promise<void> {
    const table = this.bigquery.dataset('analytics').table('events');

    await table.insert({
      ...event,
      timestamp: new Date(),
      sessionId: event.sessionId || null
    });
  }

  /**
   * Query raw analytics data
   */
  async query(sql: string, params: any = {}): Promise<any[]> {
    const result = await this.bigquery.query({
      query: sql,
      params
    });

    return result[0];
  }
}
