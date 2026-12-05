import { BigQuery } from '@google-cloud/bigquery';
import { Logger } from '../../utils/logger';

export interface ModelDeploymentConfig {
  modelId: string;
  currentVersion: string;
  newVersion: string;
  strategy: 'shadow' | 'canary' | 'blueGreen';
  trafficSplit?: {
    current: number;
    new: number;
  };
  rollbackOnErrorRate?: number;
  rollbackOnLatency?: number;
}

export interface ModelMetrics {
  modelId: string;
  version: string;
  errorRate: number; // 0-100
  latencyP95: number; // ms
  latencyP99: number; // ms
  throughput: number; // req/s
  accuracy?: number;
}

/**
 * Model Registry & Deployment Service
 * Manages model versioning, canary/shadow deployments, and rollback
 */
export class ModelRegistry {
  private logger = new Logger('ModelRegistry');
  private bigquery: BigQuery;

  // Default thresholds
  private readonly DEFAULT_ERROR_THRESHOLD = 2; // 2% error rate
  private readonly DEFAULT_LATENCY_THRESHOLD = 1000; // 1 second

  constructor(projectId: string) {
    this.bigquery = new BigQuery({ projectId });
  }

  /**
   * Register a new model version
   */
  async registerModel(
    modelId: string,
    version: string,
    metadata: Record<string, any>
  ): Promise<void> {
    const table = this.bigquery.dataset('ml').table('model_registry');

    await table.insert({
      model_id: modelId,
      version,
      status: 'registered',
      metadata: JSON.stringify(metadata),
      registered_at: new Date(),
      last_updated: new Date()
    });

    this.logger.info(`Registered model: ${modelId}@${version}`);
  }

  /**
   * Start shadow deployment
   */
  async startShadowDeployment(config: ModelDeploymentConfig): Promise<void> {
    const { modelId, currentVersion, newVersion } = config;

    this.logger.info(
      `Starting shadow deployment: ${modelId} ${currentVersion} → ${newVersion}`
    );

    // Create deployment record
    const table = this.bigquery.dataset('ml').table('model_deployments');
    await table.insert({
      model_id: modelId,
      deployment_id: `${modelId}-${Date.now()}`,
      strategy: 'shadow',
      current_version: currentVersion,
      new_version: newVersion,
      status: 'running',
      started_at: new Date(),
      expected_completion: new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours
    });

    // Update routing config
    await this.updateRoutingConfig(modelId, {
      current_version: currentVersion,
      shadow_version: newVersion,
      shadow_enabled: true,
      traffic_split: { current: 100, shadow: 0 } // Shadow gets no traffic, just runs in parallel
    });
  }

  /**
   * Start canary deployment
   */
  async startCanaryDeployment(config: ModelDeploymentConfig): Promise<string> {
    const { modelId, currentVersion, newVersion } = config;

    this.logger.info(
      `Starting canary deployment: ${modelId} ${currentVersion} → ${newVersion}`
    );

    const deploymentId = `${modelId}-canary-${Date.now()}`;

    // Create deployment record
    const table = this.bigquery.dataset('ml').table('model_deployments');
    await table.insert({
      model_id: modelId,
      deployment_id: deploymentId,
      strategy: 'canary',
      current_version: currentVersion,
      new_version: newVersion,
      status: 'in_progress',
      current_traffic: 95,
      new_traffic: 5,
      started_at: new Date()
    });

    // Update routing to 5% new model
    await this.updateRoutingConfig(modelId, {
      current_version: currentVersion,
      canary_version: newVersion,
      traffic_split: { current: 95, canary: 5 }
    });

    return deploymentId;
  }

  /**
   * Progress canary deployment to next stage
   */
  async progressCanary(deploymentId: string, newTrafficPercentage: number): Promise<void> {
    const query = `
      UPDATE ml.model_deployments
      SET
        current_traffic = 100 - @new_traffic,
        new_traffic = @new_traffic,
        last_updated = CURRENT_TIMESTAMP()
      WHERE deployment_id = @deployment_id
    `;

    await this.bigquery.query({
      query,
      params: {
        deployment_id: deploymentId,
        new_traffic: newTrafficPercentage
      }
    });

    this.logger.info(`Progressed canary deployment ${deploymentId} to ${newTrafficPercentage}% traffic`);
  }

  /**
   * Complete canary deployment
   */
  async completeCanary(deploymentId: string): Promise<void> {
    // Get deployment info
    const query = `
      SELECT
        model_id,
        new_version
      FROM ml.model_deployments
      WHERE deployment_id = @deployment_id
    `;

    const result = await this.bigquery.query({
      query,
      params: { deployment_id: deploymentId }
    });

    if (result[0].length === 0) {
      throw new Error(`Deployment ${deploymentId} not found`);
    }

    const { model_id, new_version } = result[0][0];

    // Update routing to 100% new model
    await this.updateRoutingConfig(model_id, {
      current_version: new_version,
      traffic_split: { current: 100 }
    });

    // Mark deployment as complete
    const deploymentTable = this.bigquery.dataset('ml').table('model_deployments');
    await deploymentTable.update({
      deployment_id: deploymentId,
      status: 'completed',
      completed_at: new Date()
    });

    this.logger.info(`Completed canary deployment ${deploymentId}`);
  }

  /**
   * Rollback deployment
   */
  async rollback(modelId: string, reason: string): Promise<void> {
    // Get current deployment
    const query = `
      SELECT
        deployment_id,
        current_version
      FROM ml.model_deployments
      WHERE model_id = @model_id
        AND status IN ('in_progress', 'running')
      ORDER BY started_at DESC
      LIMIT 1
    `;

    const result = await this.bigquery.query({
      query,
      params: { model_id: modelId }
    });

    if (result[0].length === 0) {
      this.logger.warn(`No active deployment found for ${modelId}`);
      return;
    }

    const { deployment_id, current_version } = result[0][0];

    // Revert routing
    await this.updateRoutingConfig(modelId, {
      current_version,
      traffic_split: { current: 100 }
    });

    // Mark deployment as rolled back
    const deploymentTable = this.bigquery.dataset('ml').table('model_deployments');
    await deploymentTable.update({
      deployment_id,
      status: 'rolled_back',
      rollback_reason: reason,
      rolled_back_at: new Date()
    });

    this.logger.error(`Rolled back deployment ${deployment_id}: ${reason}`);
  }

  /**
   * Monitor deployment and auto-rollback if needed
   */
  async monitorDeployment(
    deploymentId: string,
    errorThreshold: number = this.DEFAULT_ERROR_THRESHOLD,
    latencyThreshold: number = this.DEFAULT_LATENCY_THRESHOLD
  ): Promise<boolean> {
    // Get latest metrics for new model
    const metricsQuery = `
      SELECT
        error_rate,
        latency_p95,
        latency_p99
      FROM ml.model_metrics
      WHERE deployment_id = @deployment_id
      ORDER BY recorded_at DESC
      LIMIT 1
    `;

    const metricsResult = await this.bigquery.query({
      query: metricsQuery,
      params: { deployment_id: deploymentId }
    });

    if (metricsResult[0].length === 0) {
      return true; // No metrics yet, continue
    }

    const metrics = metricsResult[0][0];

    // Check thresholds
    if (metrics.error_rate > errorThreshold) {
      this.logger.error(
        `Error rate ${metrics.error_rate.toFixed(2)}% exceeds threshold ${errorThreshold}%`
      );
      return false;
    }

    if (metrics.latency_p95 > latencyThreshold) {
      this.logger.error(
        `P95 latency ${metrics.latency_p95}ms exceeds threshold ${latencyThreshold}ms`
      );
      return false;
    }

    return true;
  }

  /**
   * Log model metrics
   */
  async logMetrics(metrics: ModelMetrics, deploymentId?: string): Promise<void> {
    const table = this.bigquery.dataset('ml').table('model_metrics');

    await table.insert({
      model_id: metrics.modelId,
      version: metrics.version,
      deployment_id: deploymentId,
      error_rate: metrics.errorRate,
      latency_p95: metrics.latencyP95,
      latency_p99: metrics.latencyP99,
      throughput: metrics.throughput,
      accuracy: metrics.accuracy,
      recorded_at: new Date()
    });
  }

  /**
   * Get model performance comparison
   */
  async compareModels(modelId: string, version1: string, version2: string): Promise<any> {
    const query = `
      SELECT
        version,
        AVG(error_rate) as avg_error_rate,
        AVG(latency_p95) as avg_latency_p95,
        AVG(throughput) as avg_throughput,
        AVG(accuracy) as avg_accuracy,
        COUNT(*) as sample_count
      FROM ml.model_metrics
      WHERE model_id = @model_id
        AND version IN (@version1, @version2)
        AND recorded_at > CURRENT_TIMESTAMP() - INTERVAL '24 HOURS'
      GROUP BY version
    `;

    const result = await this.bigquery.query({
      query,
      params: {
        model_id: modelId,
        version1,
        version2
      }
    });

    const comparison: Record<string, any> = {};
    result[0].forEach((row: any) => {
      comparison[row.version] = {
        avgErrorRate: row.avg_error_rate,
        avgLatencyP95: row.avg_latency_p95,
        avgThroughput: row.avg_throughput,
        avgAccuracy: row.avg_accuracy,
        sampleCount: row.sample_count
      };
    });

    return comparison;
  }

  /**
   * Update routing configuration
   */
  private async updateRoutingConfig(modelId: string, config: Record<string, any>): Promise<void> {
    const table = this.bigquery.dataset('ml').table('routing_config');

    await table.insert({
      model_id: modelId,
      config: JSON.stringify(config),
      updated_at: new Date()
    });

    this.logger.info(`Updated routing config for ${modelId}:`, config);
  }

  /**
   * Get model deployment history
   */
  async getDeploymentHistory(modelId: string, limit: number = 10): Promise<any[]> {
    const query = `
      SELECT
        deployment_id,
        strategy,
        current_version,
        new_version,
        status,
        started_at,
        completed_at,
        rolled_back_at
      FROM ml.model_deployments
      WHERE model_id = @model_id
      ORDER BY started_at DESC
      LIMIT @limit
    `;

    const result = await this.bigquery.query({
      query,
      params: { model_id: modelId, limit }
    });

    return result[0];
  }

  /**
   * Promote model version to production
   */
  async promoteToProduction(modelId: string, version: string): Promise<void> {
    const table = this.bigquery.dataset('ml').table('model_registry');

    // Update status
    await this.bigquery.query({
      query: `
        UPDATE ml.model_registry
        SET status = 'production', last_updated = CURRENT_TIMESTAMP()
        WHERE model_id = @model_id AND version = @version
      `,
      params: { model_id: modelId, version }
    });

    this.logger.info(`Promoted ${modelId}@${version} to production`);
  }
}
