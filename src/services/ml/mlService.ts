import { BigQuery } from '@google-cloud/bigquery';
import * as tf from '@tensorflow/tfjs';
import { Logger } from '../../utils/logger';

export interface MLModel {
  id: string;
  name: string;
  type: 'churn' | 'price' | 'recommendation' | 'anomaly';
  version: string;
  status: 'training' | 'deployed' | 'archived' | 'shadow';
  accuracy?: number;
  trainingDate?: Date;
  deployedDate?: Date;
  modelPath: string;
  config: Record<string, any>;
}

export interface PredictionResult {
  modelId: string;
  score: number;
  confidence: number;
  metadata?: Record<string, any>;
}

/**
 * Core ML Service
 * Manages model lifecycle, inference, and monitoring
 */
export class MLService {
  private logger = new Logger('MLService');
  private bigquery: BigQuery;
  private models: Map<string, MLModel> = new Map();
  private modelCache: Map<string, any> = new Map();

  constructor(projectId: string) {
    this.bigquery = new BigQuery({ projectId });
  }

  /**
   * Register a new ML model
   */
  async registerModel(model: MLModel): Promise<void> {
    this.models.set(model.id, model);
    this.logger.info(`Registered model: ${model.name} (${model.version})`);

    // Persist to database
    const table = this.bigquery.dataset('ml').table('models');
    await table.insert({
      id: model.id,
      name: model.name,
      type: model.type,
      version: model.version,
      status: model.status,
      accuracy: model.accuracy,
      training_date: model.trainingDate,
      deployed_date: model.deployedDate,
      model_path: model.modelPath,
      config: JSON.stringify(model.config),
      created_at: new Date()
    });
  }

  /**
   * Load model from storage
   */
  async loadModel(modelId: string): Promise<any> {
    // Check cache first
    if (this.modelCache.has(modelId)) {
      return this.modelCache.get(modelId);
    }

    const model = this.models.get(modelId);
    if (!model) {
      throw new Error(`Model ${modelId} not found`);
    }

    try {
      // Load from TensorFlow Hub or GCS
      const loadedModel = await tf.loadLayersModel(`file://${model.modelPath}`);
      this.modelCache.set(modelId, loadedModel);
      this.logger.info(`Loaded model: ${model.name}`);
      return loadedModel;
    } catch (err) {
      this.logger.error(`Failed to load model ${modelId}:`, err);
      throw err;
    }
  }

  /**
   * Run inference with model
   */
  async predict(modelId: string, input: number[][]): Promise<number[]> {
    const model = await this.loadModel(modelId);
    const tensor = tf.tensor2d(input);

    try {
      const prediction = model.predict(tensor) as tf.Tensor;
      const result = await prediction.data();
      prediction.dispose();
      return Array.from(result);
    } finally {
      tensor.dispose();
    }
  }

  /**
   * Batch predictions for multiple users/items
   */
  async batchPredict(
    modelId: string,
    inputs: { id: string; features: number[] }[]
  ): Promise<Map<string, number>> {
    const results = new Map<string, number>();

    // Process in batches of 100
    for (let i = 0; i < inputs.length; i += 100) {
      const batch = inputs.slice(i, i + 100);
      const features = batch.map((x) => x.features);

      try {
        const predictions = await this.predict(modelId, features);
        batch.forEach((input, idx) => {
          results.set(input.id, predictions[idx]);
        });
      } catch (err) {
        this.logger.error(`Batch prediction failed for batch ${i}:`, err);
      }
    }

    return results;
  }

  /**
   * Shadow deployment - run new model alongside current
   */
  async shadowDeploy(currentModelId: string, newModelId: string): Promise<void> {
    const currentModel = this.models.get(currentModelId);
    const newModel = this.models.get(newModelId);

    if (!currentModel || !newModel) {
      throw new Error('Models not found');
    }

    this.logger.info(
      `Starting shadow deployment: ${currentModel.version} → ${newModel.version}`
    );

    // Mark new model as shadow
    newModel.status = 'shadow';

    // Log comparisons for 24 hours
    const comparisonTable = this.bigquery.dataset('ml').table('model_comparisons');
    await comparisonTable.insert({
      current_model_id: currentModelId,
      new_model_id: newModelId,
      status: 'running',
      started_at: new Date(),
      expected_completion: new Date(Date.now() + 24 * 60 * 60 * 1000)
    });
  }

  /**
   * Canary deployment - gradually shift traffic
   */
  async canaryDeploy(
    currentModelId: string,
    newModelId: string,
    stages: number[] = [5, 50, 100]
  ): Promise<void> {
    for (const percentage of stages) {
      this.logger.info(
        `Canary deployment: shifting ${percentage}% traffic to new model`
      );

      // Update routing config
      const routingConfig = {
        current_model: currentModelId,
        new_model: newModelId,
        split_percentage: percentage,
        updated_at: new Date()
      };

      // Store in database
      const table = this.bigquery.dataset('ml').table('deployment_routing');
      await table.insert(routingConfig);

      // Monitor for N hours before next stage
      await this.monitorDeployment(newModelId, 1);
    }

    // Mark old model as archived
    const oldModel = this.models.get(currentModelId);
    if (oldModel) {
      oldModel.status = 'archived';
    }

    const newModel = this.models.get(newModelId);
    if (newModel) {
      newModel.status = 'deployed';
      newModel.deployedDate = new Date();
    }

    this.logger.info(`Canary deployment complete`);
  }

  /**
   * Monitor deployment performance
   */
  private async monitorDeployment(modelId: string, hours: number): Promise<void> {
    const endTime = Date.now() + hours * 60 * 60 * 1000;

    while (Date.now() < endTime) {
      try {
        const stats = await this.getModelPerformance(modelId);

        // Check for degradation
        if (stats.errorRate > 2) {
          this.logger.error(
            `Model ${modelId} error rate ${stats.errorRate}% exceeds threshold`
          );
          await this.rollback(modelId);
          break;
        }

        if (stats.latencyP95 > 1000) {
          this.logger.warn(`Model ${modelId} latency degradation detected`);
        }

        await this.sleep(5 * 60 * 1000); // Check every 5 minutes
      } catch (err) {
        this.logger.error(`Monitoring failed:`, err);
      }
    }
  }

  /**
   * Rollback to previous model
   */
  async rollback(deployedModelId: string): Promise<void> {
    this.logger.info(`Rolling back model ${deployedModelId}`);

    // Get previous version
    const model = this.models.get(deployedModelId);
    if (!model) return;

    // Find previous model of same type
    const previousModel = Array.from(this.models.values())
      .filter((m) => m.type === model.type && m.status === 'archived')
      .sort((a, b) => (b.deployedDate?.getTime() || 0) - (a.deployedDate?.getTime() || 0))[0];

    if (previousModel) {
      await this.canaryDeploy(deployedModelId, previousModel.id, [100]);
      this.logger.info(`Rolled back to ${previousModel.version}`);
    }
  }

  /**
   * Get model performance statistics
   */
  async getModelPerformance(modelId: string): Promise<any> {
    const query = `
      SELECT
        COUNT(*) as total_predictions,
        SUM(CASE WHEN error_flag THEN 1 ELSE 0 END) / COUNT(*) * 100 as error_rate,
        PERCENTILE_CONT(latency_ms, 0.95) OVER() as latency_p95,
        PERCENTILE_CONT(latency_ms, 0.99) OVER() as latency_p99,
        AVG(latency_ms) as avg_latency
      FROM ml.predictions
      WHERE model_id = @model_id
        AND created_at > CURRENT_TIMESTAMP() - INTERVAL '1 HOUR'
      LIMIT 1
    `;

    const result = await this.bigquery.query({
      query,
      params: { model_id: modelId }
    });

    return result[0][0] || {
      total_predictions: 0,
      error_rate: 0,
      latency_p95: 0,
      latency_p99: 0,
      avg_latency: 0
    };
  }

  /**
   * Log prediction for monitoring
   */
  async logPrediction(modelId: string, userId: string, score: number, latency: number): Promise<void> {
    const table = this.bigquery.dataset('ml').table('predictions');
    await table.insert({
      model_id: modelId,
      user_id: userId,
      score,
      latency_ms: latency,
      created_at: new Date(),
      error_flag: false
    });
  }

  /**
   * Get all models
   */
  getModels(): MLModel[] {
    return Array.from(this.models.values());
  }

  /**
   * Get current production model for type
   */
  getProductionModel(type: 'churn' | 'price' | 'recommendation' | 'anomaly'): MLModel | undefined {
    return Array.from(this.models.values()).find(
      (m) => m.type === type && m.status === 'deployed'
    );
  }

  /**
   * Clear model cache
   */
  clearCache(): void {
    for (const model of this.modelCache.values()) {
      if (model.dispose) {
        model.dispose();
      }
    }
    this.modelCache.clear();
  }

  /**
   * Helper to sleep
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
