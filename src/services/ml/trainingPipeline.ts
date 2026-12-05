import { BigQuery } from '@google-cloud/bigquery';
import { CloudScheduler } from '@google-cloud/scheduler';
import { Logger } from '../../utils/logger';

export interface TrainingConfig {
  modelType: 'churn' | 'price' | 'recommendation' | 'anomaly';
  schedule: string; // cron expression
  trainingDataSize?: number;
  validationSplit?: number;
  testSplit?: number;
  hyperparameters?: Record<string, any>;
}

/**
 * Training Pipeline Orchestrator
 * Manages scheduled model training, validation, and deployment
 */
export class TrainingPipeline {
  private logger = new Logger('TrainingPipeline');
  private bigquery: BigQuery;
  private scheduler: CloudScheduler;

  // Default configuration
  private readonly defaultTrainSplit = 0.8;
  private readonly defaultValidationSplit = 0.1;
  private readonly defaultTestSplit = 0.1;

  constructor(projectId: string) {
    this.bigquery = new BigQuery({ projectId });
    this.scheduler = new CloudScheduler({ projectId });
  }

  /**
   * Schedule training job
   */
  async scheduleTraining(config: TrainingConfig): Promise<void> {
    const functionUrl = process.env.CLOUD_FUNCTION_URL || 'https://gradeforge-ml-training.cloudfunctions.net/train';

    const job = {
      displayName: `${config.modelType}-training-job`,
      description: `Automated training for ${config.modelType} model`,
      schedule: config.schedule,
      timezone: 'UTC',
      httpTarget: {
        uri: functionUrl,
        httpMethod: 'POST' as const,
        headers: {
          'Content-Type': 'application/json'
        },
        body: Buffer.from(JSON.stringify(config)).toString('base64'),
        oauthToken: {
          serviceAccountEmail: process.env.GCP_SERVICE_ACCOUNT || ''
        }
      }
    };

    try {
      await this.scheduler.createJob({
        parent: `projects/${process.env.GCP_PROJECT_ID}/locations/us-central1`,
        job
      });

      this.logger.info(`Scheduled training job: ${config.modelType}`);
    } catch (err: any) {
      if (err.message?.includes('already exists')) {
        this.logger.info(`Training job already exists: ${config.modelType}`);
      } else {
        throw err;
      }
    }
  }

  /**
   * Prepare training data
   */
  async prepareTrainingData(modelType: string): Promise<string> {
    const trainingDatasetId = `gradeforge_training_${modelType}_${Date.now()}`;

    let query = '';

    switch (modelType) {
      case 'churn':
        query = `
          CREATE TEMP TABLE training_data AS
          SELECT
            users.id as user_id,
            COALESCE(SUM(transactions.total_amount), 0) as lifetime_value,
            COALESCE(COUNT(transactions.id), 0) as transaction_count,
            COALESCE(AVG(transactions.total_amount), 0) as avg_transaction_value,
            COALESCE(DATE_DIFF(CURRENT_DATE(), MAX(transactions.created_at), DAY), 999) as days_since_purchase,
            COALESCE(COUNT(DISTINCT CASE WHEN user_events.event_type = 'login' AND user_events.created_at >= CURRENT_DATE() - INTERVAL '30 DAYS' THEN user_events.id END), 0) as logins_30d,
            COALESCE((SELECT COUNT(*) FROM support_tickets WHERE user_id = users.id), 0) as support_tickets,
            CASE
              WHEN user_events.created_at < CURRENT_DATE() - INTERVAL '90 DAYS' THEN 1
              ELSE 0
            END as churned_label
          FROM users
          LEFT JOIN transactions ON users.id = transactions.user_id
          LEFT JOIN user_events ON users.id = user_events.user_id
          WHERE users.created_at < CURRENT_DATE() - INTERVAL '90 DAYS'
          GROUP BY users.id, users.created_at, user_events.created_at
        `;
        break;

      case 'price':
        query = `
          CREATE TEMP TABLE training_data AS
          SELECT
            l.listing_id,
            l.price,
            DATE_DIFF(CURRENT_DATE(), DATE(l.created_at), DAY) as days_live,
            COALESCE(COUNT(DISTINCT CASE WHEN ue.event_type = 'view' THEN ue.user_id END), 0) as view_count,
            COALESCE(COUNT(DISTINCT CASE WHEN ue.event_type = 'purchase' THEN ue.user_id END), 0) as purchase_count,
            c.grade,
            c.year,
            COALESCE(AVG(comparable.price), l.price) as comparable_avg
          FROM listings l
          LEFT JOIN user_events ue ON l.listing_id = ue.listing_id
          LEFT JOIN cards c ON l.card_id = c.card_id
          LEFT JOIN listings comparable ON c.card_id = comparable.card_id
            AND comparable.listing_id != l.listing_id
            AND comparable.created_at > CURRENT_DATE() - INTERVAL '30 DAYS'
          WHERE l.status = 'completed'
            AND l.created_at > CURRENT_DATE() - INTERVAL '90 DAYS'
          GROUP BY l.listing_id, l.price, l.created_at, c.grade, c.year
        `;
        break;

      case 'recommendation':
        query = `
          CREATE TEMP TABLE training_data AS
          SELECT
            ue1.user_id,
            ue1.listing_id as item_a,
            ue2.listing_id as item_b,
            COUNT(*) as cooccurrence,
            CASE WHEN t.id IS NOT NULL THEN 1 ELSE 0 END as purchased
          FROM user_events ue1
          JOIN user_events ue2 ON ue1.user_id = ue2.user_id
            AND ue1.listing_id < ue2.listing_id
            AND ABS(UNIX_DATE(ue1.created_at) - UNIX_DATE(ue2.created_at)) <= 30
          LEFT JOIN transactions t ON ue1.user_id = t.user_id
            AND t.created_at > ue1.created_at
          WHERE ue1.created_at > CURRENT_DATE() - INTERVAL '90 DAYS'
          GROUP BY ue1.user_id, item_a, item_b, t.id
        `;
        break;

      case 'anomaly':
        query = `
          CREATE TEMP TABLE training_data AS
          SELECT
            t.id as transaction_id,
            t.user_id,
            t.total_amount,
            DATE_DIFF(CURRENT_DATE(), DATE(t.created_at), DAY) as days_ago,
            (SELECT AVG(total_amount) FROM transactions WHERE user_id = t.user_id) as user_avg_amount,
            (SELECT STDDEV(total_amount) FROM transactions WHERE user_id = t.user_id) as user_std_amount,
            COUNT(DISTINCT CASE WHEN fraud_flag THEN 1 END) OVER (PARTITION BY t.user_id ORDER BY t.created_at) as cumulative_fraud_count,
            CASE WHEN t.fraud_flag = TRUE THEN 1 ELSE 0 END as fraud_label
          FROM transactions t
          WHERE t.created_at > CURRENT_DATE() - INTERVAL '180 DAYS'
        `;
        break;
    }

    if (query) {
      await this.bigquery.query({ query });
      this.logger.info(`Prepared training data for ${modelType}`);
    }

    return trainingDatasetId;
  }

  /**
   * Train model (simplified - in production, use Vertex AI)
   */
  async trainModel(modelType: string): Promise<Record<string, any>> {
    this.logger.info(`Starting training for ${modelType} model`);

    // Prepare data
    await this.prepareTrainingData(modelType);

    // Run training (would call Vertex AI AutoML or custom training)
    const trainingMetrics: Record<string, any> = {
      modelType,
      startTime: new Date(),
      trainingExamples: 100000,
      status: 'running'
    };

    try {
      // Execute training logic based on model type
      switch (modelType) {
        case 'churn':
          trainingMetrics.algorithm = 'XGBoost';
          trainingMetrics.expectedAccuracy = 0.85;
          break;
        case 'price':
          trainingMetrics.algorithm = 'Prophet + ARIMA';
          trainingMetrics.expectedMAPE = 0.12;
          break;
        case 'recommendation':
          trainingMetrics.algorithm = 'Matrix Factorization';
          trainingMetrics.expectedRecallAt10 = 0.25;
          break;
        case 'anomaly':
          trainingMetrics.algorithm = 'Isolation Forest';
          trainingMetrics.expectedPrecision = 0.95;
          break;
      }

      trainingMetrics.status = 'completed';
      trainingMetrics.endTime = new Date();
      trainingMetrics.duration =
        (trainingMetrics.endTime.getTime() - trainingMetrics.startTime.getTime()) / 1000;

      return trainingMetrics;
    } catch (err) {
      trainingMetrics.status = 'failed';
      trainingMetrics.error = (err as Error).message;
      throw err;
    }
  }

  /**
   * Validate trained model
   */
  async validateModel(modelType: string, version: string): Promise<Record<string, any>> {
    this.logger.info(`Validating ${modelType} model v${version}`);

    const validationQuery = `
      SELECT
        COUNT(*) as total_predictions,
        SUM(CASE WHEN prediction_correct THEN 1 ELSE 0 END) / COUNT(*) as accuracy,
        SUM(CASE WHEN prediction_correct AND true_label THEN 1 ELSE 0 END) /
          SUM(CASE WHEN true_label THEN 1 ELSE 0 END) as recall,
        SUM(CASE WHEN prediction_correct AND true_label THEN 1 ELSE 0 END) /
          SUM(CASE WHEN prediction = true_label THEN 1 ELSE 0 END) as precision
      FROM ml.model_validation_${modelType}_${version}
    `;

    const result = await this.bigquery.query({ query: validationQuery });

    if (result[0].length === 0) {
      return {
        modelType,
        version,
        status: 'no_validation_data'
      };
    }

    return {
      modelType,
      version,
      ...result[0][0],
      validatedAt: new Date()
    };
  }

  /**
   * Compare with baseline model
   */
  async compareWithBaseline(
    modelType: string,
    newVersion: string,
    baselineVersion: string
  ): Promise<Record<string, any>> {
    const comparisonQuery = `
      SELECT
        '${newVersion}' as version,
        AVG(accuracy) as avg_accuracy,
        AVG(latency_ms) as avg_latency
      FROM ml.model_metrics
      WHERE model_id LIKE @model_id
        AND version = @version
        AND recorded_at > CURRENT_TIMESTAMP - INTERVAL '24 HOURS'
      UNION ALL
      SELECT
        '${baselineVersion}' as version,
        AVG(accuracy) as avg_accuracy,
        AVG(latency_ms) as avg_latency
      FROM ml.model_metrics
      WHERE model_id LIKE @model_id
        AND version = @baseline_version
        AND recorded_at > CURRENT_TIMESTAMP - INTERVAL '24 HOURS'
    `;

    const result = await this.bigquery.query({
      query: comparisonQuery,
      params: {
        model_id: `%${modelType}%`,
        version: newVersion,
        baseline_version: baselineVersion
      }
    });

    const comparison: Record<string, any> = { modelType };
    result[0].forEach((row: any) => {
      comparison[row.version] = {
        avgAccuracy: row.avg_accuracy,
        avgLatency: row.avg_latency
      };
    });

    return comparison;
  }

  /**
   * Log training job result
   */
  async logTrainingJob(modelType: string, metrics: Record<string, any>): Promise<void> {
    const table = this.bigquery.dataset('ml').table('training_jobs');

    await table.insert({
      model_type: modelType,
      status: metrics.status,
      metrics: JSON.stringify(metrics),
      started_at: metrics.startTime,
      completed_at: metrics.endTime,
      created_at: new Date()
    });
  }

  /**
   * Get training schedule
   */
  getTrainingSchedule(): TrainingConfig[] {
    return [
      {
        modelType: 'churn',
        schedule: '0 2 * * *', // Daily at 2 AM UTC
        trainingDataSize: 100000,
        validationSplit: 0.1,
        testSplit: 0.1,
        hyperparameters: {
          max_depth: 7,
          learning_rate: 0.1,
          n_estimators: 100
        }
      },
      {
        modelType: 'price',
        schedule: '0 3 * * 1,3,5', // Mon, Wed, Fri at 3 AM UTC
        trainingDataSize: 50000,
        validationSplit: 0.1,
        testSplit: 0.1,
        hyperparameters: {
          seasonality_mode: 'additive',
          interval_width: 0.95
        }
      },
      {
        modelType: 'recommendation',
        schedule: '0 4 * * 0', // Weekly Sunday at 4 AM UTC
        trainingDataSize: 200000,
        validationSplit: 0.1,
        testSplit: 0.1,
        hyperparameters: {
          n_factors: 50,
          n_epochs: 20,
          reg: 0.01
        }
      },
      {
        modelType: 'anomaly',
        schedule: '0 5 * * *', // Daily at 5 AM UTC
        trainingDataSize: 150000,
        validationSplit: 0.2,
        testSplit: 0.1,
        hyperparameters: {
          contamination: 0.05,
          n_estimators: 100
        }
      }
    ];
  }
}
