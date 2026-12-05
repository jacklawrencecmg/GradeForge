-- Phase 21: ML Infrastructure Tables
-- Creates database schema for model management, predictions, and monitoring

-- ML Model Registry
CREATE TABLE IF NOT EXISTS ml.model_registry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id VARCHAR(255) NOT NULL,
  name VARCHAR(255),
  type VARCHAR(50), -- churn, price, recommendation, anomaly
  version VARCHAR(20) NOT NULL,
  status VARCHAR(50), -- registered, training, deployed, archived
  accuracy DECIMAL(5,4),
  training_date TIMESTAMP,
  deployed_date TIMESTAMP,
  model_path VARCHAR(500),
  config JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(model_id, version)
);

-- ML Model Deployments
CREATE TABLE IF NOT EXISTS ml.model_deployments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id VARCHAR(255) NOT NULL,
  deployment_id VARCHAR(255) UNIQUE NOT NULL,
  strategy VARCHAR(50), -- shadow, canary, blue_green
  current_version VARCHAR(20),
  new_version VARCHAR(20),
  status VARCHAR(50), -- in_progress, running, completed, rolled_back
  current_traffic INTEGER DEFAULT 100,
  new_traffic INTEGER DEFAULT 0,
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  rolled_back_at TIMESTAMP,
  rollback_reason VARCHAR(500),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ML Predictions (audit log)
CREATE TABLE IF NOT EXISTS ml.predictions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id VARCHAR(255) NOT NULL,
  user_id UUID,
  entity_id VARCHAR(255),
  prediction_type VARCHAR(50),
  score DECIMAL(5,4),
  features JSONB,
  error_flag BOOLEAN DEFAULT FALSE,
  latency_ms BIGINT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_model_date (model_id, created_at),
  INDEX idx_user_date (user_id, created_at)
);

-- Churn Scores (time-series)
CREATE TABLE IF NOT EXISTS ml.churn_scores (
  user_id UUID REFERENCES users(id),
  score DECIMAL(5,4),
  risk_category VARCHAR(20), -- low, medium, high
  computed_at TIMESTAMP,
  valid_until TIMESTAMP,
  interventions JSONB,
  PRIMARY KEY (user_id, computed_at),
  INDEX idx_risk_category (risk_category, valid_until)
);

-- Price Forecasts
CREATE TABLE IF NOT EXISTS ml.price_forecasts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID REFERENCES listings(id),
  current_price DECIMAL(10,2),
  forecast_30 DECIMAL(10,2),
  forecast_90 DECIMAL(10,2),
  confidence DECIMAL(5,4),
  trend VARCHAR(20), -- up, stable, down
  recommendation TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  valid_until TIMESTAMP,
  INDEX idx_listing_valid (listing_id, valid_until)
);

-- Recommendation Logs
CREATE TABLE IF NOT EXISTS ml.recommendation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  recommendation_type VARCHAR(50), -- similar, trending, personalized
  items JSONB,
  scores JSONB,
  clicked BOOLEAN DEFAULT FALSE,
  converted BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_date (user_id, created_at),
  INDEX idx_conversion (converted, created_at)
);

-- Anomalies (fraud, pricing, grading)
CREATE TABLE IF NOT EXISTS ml.anomalies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type VARCHAR(50), -- fraud, pricing, grading
  entity_id VARCHAR(255),
  score DECIMAL(5,4),
  reasons JSONB,
  status VARCHAR(50), -- flagged, investigating, resolved, false_positive
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  resolved_at TIMESTAMP,
  INDEX idx_type_status (type, status),
  INDEX idx_created_date (created_at)
);

-- Feature Store (BigQuery-backed)
CREATE TABLE IF NOT EXISTS ml.features (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  feature_group VARCHAR(50), -- user, item, market
  feature_name VARCHAR(255),
  feature_value TEXT, -- JSON string
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_group (user_id, feature_group),
  INDEX idx_feature_date (feature_name, created_at)
);

-- Model Metrics (performance tracking)
CREATE TABLE IF NOT EXISTS ml.model_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id VARCHAR(255) NOT NULL,
  version VARCHAR(20),
  deployment_id VARCHAR(255),
  precision DECIMAL(5,4),
  recall DECIMAL(5,4),
  f1 DECIMAL(5,4),
  rmse DECIMAL(10,4),
  mape DECIMAL(5,4),
  accuracy DECIMAL(5,4),
  latency_p50 BIGINT,
  latency_p95 BIGINT,
  latency_p99 BIGINT,
  error_rate DECIMAL(5,2),
  throughput DECIMAL(10,2),
  recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_model_version (model_id, version),
  INDEX idx_recorded_date (recorded_at)
);

-- Routing Configuration
CREATE TABLE IF NOT EXISTS ml.routing_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id VARCHAR(255) UNIQUE NOT NULL,
  config JSONB,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Model Comparisons (shadow deployment)
CREATE TABLE IF NOT EXISTS ml.model_comparisons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  current_model_id VARCHAR(255),
  new_model_id VARCHAR(255),
  status VARCHAR(50), -- running, completed
  current_accuracy DECIMAL(5,4),
  new_accuracy DECIMAL(5,4),
  accuracy_improvement DECIMAL(5,4),
  started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expected_completion TIMESTAMP,
  completed_at TIMESTAMP
);

-- Monitoring Events
CREATE TABLE IF NOT EXISTS ml.monitoring_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type VARCHAR(50), -- alert, degradation, drift, staleness
  model_id VARCHAR(255),
  details JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_model_date (model_id, created_at)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_ml_predictions_model ON ml.predictions(model_id);
CREATE INDEX IF NOT EXISTS idx_ml_churn_scores_risk ON ml.churn_scores(risk_category);
CREATE INDEX IF NOT EXISTS idx_ml_price_forecasts_listing ON ml.price_forecasts(listing_id);
CREATE INDEX IF NOT EXISTS idx_ml_recommendations_ctr ON ml.recommendation_logs(clicked);
CREATE INDEX IF NOT EXISTS idx_ml_anomalies_type ON ml.anomalies(type);

-- Enable partitioning for time-series tables
-- Note: Requires manual partition setup in BigQuery if using that backend

-- Create views for common queries
CREATE OR REPLACE VIEW ml.churn_risk_summary AS
SELECT
  risk_category,
  COUNT(*) as user_count,
  AVG(score) as avg_score,
  MAX(computed_at) as last_computed
FROM ml.churn_scores
WHERE valid_until > CURRENT_TIMESTAMP
GROUP BY risk_category;

CREATE OR REPLACE VIEW ml.recommendation_metrics AS
SELECT
  recommendation_type,
  COUNT(*) as impressions,
  SUM(CASE WHEN clicked THEN 1 ELSE 0 END) as clicks,
  SUM(CASE WHEN converted THEN 1 ELSE 0 END) as conversions,
  SUM(CASE WHEN clicked THEN 1 ELSE 0 END)::FLOAT / COUNT(*) * 100 as ctr,
  SUM(CASE WHEN converted THEN 1 ELSE 0 END)::FLOAT /
    SUM(CASE WHEN clicked THEN 1 ELSE 0 END) * 100 as cvr,
  DATE(created_at) as date
FROM ml.recommendation_logs
GROUP BY recommendation_type, DATE(created_at);

CREATE OR REPLACE VIEW ml.model_health AS
SELECT
  model_id,
  version,
  AVG(accuracy) as avg_accuracy,
  AVG(error_rate) as avg_error_rate,
  PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY latency_p95) as p95_latency,
  COUNT(*) as sample_count,
  MAX(recorded_at) as last_recorded
FROM ml.model_metrics
WHERE recorded_at > CURRENT_TIMESTAMP - INTERVAL '24 hours'
GROUP BY model_id, version;
