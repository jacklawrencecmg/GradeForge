import { BigQuery } from '@google-cloud/bigquery';
import { Logger } from '../../utils/logger';

export interface ModelPerformanceMetrics {
  modelId: string;
  version: string;
  precision?: number;
  recall?: number;
  f1?: number;
  rmse?: number;
  mape?: number;
  accuracy?: number;
  latencyP50: number;
  latencyP95: number;
  latencyP99: number;
  errorRate: number; // 0-100
  throughput: number; // requests per second
  recordedAt: Date;
}

export interface DataDriftMetrics {
  featureName: string;
  currentMean: number;
  currentStd: number;
  historicalMean: number;
  historicalStd: number;
  kolmogorovSmirnovStatistic: number; // 0-1, >0.1 indicates drift
  detectedAt: Date;
}

/**
 * ML Monitoring & Observability Service
 * Tracks model performance, data drift, and system health
 */
export class MLMonitoring {
  private logger = new Logger('MLMonitoring');
  private bigquery: BigQuery;

  // Alert thresholds
  private readonly PERFORMANCE_DEGRADATION_THRESHOLD = 0.05; // 5%
  private readonly ERROR_RATE_THRESHOLD = 2; // 2%
  private readonly LATENCY_THRESHOLD = 1000; // 1 second
  private readonly DATA_DRIFT_THRESHOLD = 0.1; // KS statistic
  private readonly MODEL_STALENESS_THRESHOLD = 30; // days

  constructor(projectId: string) {
    this.bigquery = new BigQuery({ projectId });
  }

  /**
   * Log model metrics
   */
  async logMetrics(metrics: ModelPerformanceMetrics): Promise<void> {
    const table = this.bigquery.dataset('ml').table('model_metrics');

    await table.insert({
      model_id: metrics.modelId,
      version: metrics.version,
      precision: metrics.precision,
      recall: metrics.recall,
      f1: metrics.f1,
      rmse: metrics.rmse,
      mape: metrics.mape,
      accuracy: metrics.accuracy,
      latency_p50: metrics.latencyP50,
      latency_p95: metrics.latencyP95,
      latency_p99: metrics.latencyP99,
      error_rate: metrics.errorRate,
      throughput: metrics.throughput,
      recorded_at: metrics.recordedAt
    });
  }

  /**
   * Check for performance degradation
   */
  async checkPerformanceDegradation(modelId: string): Promise<string | null> {
    const query = `
      WITH recent_metrics AS (
        SELECT
          AVG(accuracy) as recent_accuracy,
          AVG(f1) as recent_f1
        FROM ml.model_metrics
        WHERE model_id = @model_id
          AND recorded_at > CURRENT_TIMESTAMP() - INTERVAL '24 HOURS'
      ),
      historical_metrics AS (
        SELECT
          AVG(accuracy) as historical_accuracy,
          AVG(f1) as historical_f1
        FROM ml.model_metrics
        WHERE model_id = @model_id
          AND recorded_at > CURRENT_TIMESTAMP() - INTERVAL '90 DAYS'
          AND recorded_at < CURRENT_TIMESTAMP() - INTERVAL '24 HOURS'
      )
      SELECT
        (1 - (recent_metrics.recent_accuracy / NULLIF(historical_metrics.historical_accuracy, 0))) as accuracy_degradation,
        (1 - (recent_metrics.recent_f1 / NULLIF(historical_metrics.historical_f1, 0))) as f1_degradation
      FROM recent_metrics, historical_metrics
    `;

    const result = await this.bigquery.query({
      query,
      params: { model_id: modelId }
    });

    if (result[0].length === 0) {
      return null;
    }

    const { accuracy_degradation, f1_degradation } = result[0][0];

    if (accuracy_degradation > this.PERFORMANCE_DEGRADATION_THRESHOLD) {
      return `Accuracy degraded by ${(accuracy_degradation * 100).toFixed(2)}%`;
    }

    if (f1_degradation > this.PERFORMANCE_DEGRADATION_THRESHOLD) {
      return `F1 score degraded by ${(f1_degradation * 100).toFixed(2)}%`;
    }

    return null;
  }

  /**
   * Detect data drift in features
   */
  async detectDataDrift(featureName: string): Promise<DataDriftMetrics | null> {
    const query = `
      WITH recent_data AS (
        SELECT
          AVG(CAST(feature_value AS FLOAT64)) as current_mean,
          STDDEV_SAMP(CAST(feature_value AS FLOAT64)) as current_std
        FROM ml.features
        WHERE feature_name = @feature_name
          AND created_at > CURRENT_TIMESTAMP() - INTERVAL '7 DAYS'
      ),
      historical_data AS (
        SELECT
          AVG(CAST(feature_value AS FLOAT64)) as historical_mean,
          STDDEV_SAMP(CAST(feature_value AS FLOAT64)) as historical_std
        FROM ml.features
        WHERE feature_name = @feature_name
          AND created_at > CURRENT_TIMESTAMP() - INTERVAL '90 DAYS'
          AND created_at < CURRENT_TIMESTAMP() - INTERVAL '7 DAYS'
      )
      SELECT
        recent_data.current_mean,
        recent_data.current_std,
        historical_data.historical_mean,
        historical_data.historical_std
      FROM recent_data, historical_data
    `;

    const result = await this.bigquery.query({
      query,
      params: { feature_name: featureName }
    });

    if (result[0].length === 0) {
      return null;
    }

    const data = result[0][0];

    // Simple KS statistic approximation
    const ksStatistic = Math.abs(
      (data.current_mean - data.historical_mean) /
      Math.max(data.current_std, data.historical_std, 1)
    );

    if (ksStatistic > this.DATA_DRIFT_THRESHOLD) {
      return {
        featureName,
        currentMean: data.current_mean,
        currentStd: data.current_std,
        historicalMean: data.historical_mean,
        historicalStd: data.historical_std,
        kolmogorovSmirnovStatistic: Math.min(ksStatistic, 1),
        detectedAt: new Date()
      };
    }

    return null;
  }

  /**
   * Check model staleness
   */
  async checkModelStaleness(modelId: string): Promise<number | null> {
    const query = `
      SELECT
        DATE_DIFF(CURRENT_DATE(), DATE(last_updated), DAY) as days_since_update
      FROM ml.model_registry
      WHERE model_id = @model_id
        AND status = 'production'
      ORDER BY last_updated DESC
      LIMIT 1
    `;

    const result = await this.bigquery.query({
      query,
      params: { model_id: modelId }
    });

    if (result[0].length === 0) {
      return null;
    }

    const daysSinceUpdate = result[0][0].days_since_update;

    if (daysSinceUpdate > this.MODEL_STALENESS_THRESHOLD) {
      return daysSinceUpdate;
    }

    return null;
  }

  /**
   * Get model comparison (current vs baseline)
   */
  async getModelComparison(
    modelId: string,
    baselineVersion: string,
    currentVersion: string
  ): Promise<Record<string, number>> {
    const query = `
      SELECT
        version,
        AVG(accuracy) as avg_accuracy,
        AVG(precision) as avg_precision,
        AVG(recall) as avg_recall,
        AVG(f1) as avg_f1,
        AVG(error_rate) as avg_error_rate,
        AVG(latency_p95) as avg_latency
      FROM ml.model_metrics
      WHERE model_id = @model_id
        AND version IN (@baseline_version, @current_version)
        AND recorded_at > CURRENT_TIMESTAMP() - INTERVAL '7 DAYS'
      GROUP BY version
    `;

    const result = await this.bigquery.query({
      query,
      params: {
        model_id: modelId,
        baseline_version: baselineVersion,
        current_version: currentVersion
      }
    });

    const comparison: Record<string, number> = {};

    result[0].forEach((row: any) => {
      const version = row.version;
      comparison[`${version}_accuracy`] = row.avg_accuracy || 0;
      comparison[`${version}_precision`] = row.avg_precision || 0;
      comparison[`${version}_recall`] = row.avg_recall || 0;
      comparison[`${version}_f1`] = row.avg_f1 || 0;
      comparison[`${version}_error_rate`] = row.avg_error_rate || 0;
      comparison[`${version}_latency`] = row.avg_latency || 0;
    });

    return comparison;
  }

  /**
   * Generate monitoring report
   */
  async generateReport(modelId: string): Promise<Record<string, any>> {
    const degradation = await this.checkPerformanceDegradation(modelId);
    const staleness = await this.checkModelStaleness(modelId);

    // Get latest metrics
    const metricsQuery = `
      SELECT
        version,
        accuracy,
        precision,
        recall,
        f1,
        error_rate,
        latency_p95,
        recorded_at
      FROM ml.model_metrics
      WHERE model_id = @model_id
      ORDER BY recorded_at DESC
      LIMIT 1
    `;

    const metricsResult = await this.bigquery.query({
      query: metricsQuery,
      params: { model_id: modelId }
    });

    const latestMetrics = metricsResult[0][0] || {};

    // Get alerts
    const alerts: string[] = [];

    if (degradation) {
      alerts.push(`ALERT: ${degradation}`);
    }

    if (staleness && staleness > this.MODEL_STALENESS_THRESHOLD) {
      alerts.push(`ALERT: Model not retrained in ${staleness} days`);
    }

    if (latestMetrics.error_rate > this.ERROR_RATE_THRESHOLD) {
      alerts.push(`ALERT: Error rate ${latestMetrics.error_rate.toFixed(2)}% exceeds threshold`);
    }

    if (latestMetrics.latency_p95 > this.LATENCY_THRESHOLD) {
      alerts.push(`ALERT: P95 latency ${latestMetrics.latency_p95}ms exceeds threshold`);
    }

    return {
      modelId,
      status: alerts.length === 0 ? 'healthy' : 'degraded',
      latestMetrics,
      alerts,
      staleness: staleness || 0,
      reportGeneratedAt: new Date()
    };
  }

  /**
   * Log event for debugging
   */
  async logEvent(
    type: string,
    modelId: string,
    details: Record<string, any>
  ): Promise<void> {
    const table = this.bigquery.dataset('ml').table('monitoring_events');

    await table.insert({
      type,
      model_id: modelId,
      details: JSON.stringify(details),
      created_at: new Date()
    });
  }
}
