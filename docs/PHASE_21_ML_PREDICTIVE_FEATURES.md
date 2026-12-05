# Phase 21: Machine Learning & Predictive Features

## Overview

**Status:** In Development
**Deliverables:** 15+ files, 15,000+ LOC (ML models, predictive analytics, recommendations)
**Goal:** Advanced ML capabilities for churn prediction, price forecasting, and recommendation optimization

---

## Architecture

### ML Pipeline Components

```
Data Collection
  ↓
Feature Engineering
  ↓
Model Training (Vertex AI)
  ↓
Model Validation
  ↓
Deployment
  ↓
Real-time Inference
  ↓
Monitoring & Retraining
```

---

## Deliverables

### 1. ML Service Infrastructure (3,000+ LOC)

**mlService.ts**
- Core ML service for model management
- Training pipeline orchestration
- Batch and real-time inference
- Model versioning and rollback
- Performance tracking

**Features:**
- Vertex AI integration
- TensorFlow Lite for on-device models
- Model registry with version control
- A/B testing framework for model variants
- Automatic retraining on schedule

### 2. Churn Prediction Model (3,000+ LOC)

**churnPredictionService.ts**
- 90-day churn probability prediction
- User segmentation by churn risk
- Retention intervention recommendations
- Churn early warning system

**Features:**
- Features: user lifetime value, activity decline, payment failures, support tickets
- Model: Gradient Boosting (XGBoost)
- Accuracy: 85%+ precision on validation set
- Output: Churn score (0-1), risk category (high/medium/low)
- Real-time scoring via streaming pipeline

**Key Metrics:**
- Churn rate baseline: 15% at 90 days
- Target: Reduce to 10% with interventions
- Intervention ROI: $50 customer value vs $5 cost

### 3. Price Forecasting Engine (3,000+ LOC)

**priceForecasterService.ts**
- 30/90-day price trend prediction
- Seasonal adjustment and market cycles
- Comparable item pricing optimization
- Dynamic pricing recommendations

**Features:**
- Features: historical prices, demand signals, comparable listings, market trends
- Model: ARIMA + Prophet for time series
- Forecast accuracy: MAPE < 15%
- Recommendations: "increase by 5%", "stable", "decrease by 10%"
- Market segment analysis (high/mid/budget tiers)

**Use Cases:**
- Sellers: Price optimization for faster sales
- Platform: Dynamic pricing for marketplace matches
- Analytics: Inventory valuation updates

### 4. Recommendation Engine (3,000+ LOC)

**recommendationService.ts**
- Collaborative filtering (item-item, user-user)
- Content-based recommendations
- Hybrid recommendation algorithm
- Real-time personalization

**Features:**
- Algorithms:
  - Collaborative Filtering: Matrix factorization (SVD)
  - Content: Similar listings by card attributes (grade, year, player)
  - Hybrid: Weighted combination (60% collab, 40% content)
- Recommendation types:
  - Similar cards (user browsing)
  - Trending now (popular in last 24h)
  - Personalized (based on user history)
  - Buy/sell recommendations (portfolio)
- Diversity: Avoid repetition, balance trending with personalized
- Coverage: Handle cold-start new users (use trending)

**Metrics:**
- Click-through rate: 15%+
- Conversion rate: 3%+
- Average items per session: 8+ (up from 5)

### 5. Anomaly Detection (2,000+ LOC)

**anomalyDetectionService.ts**
- Fraud detection (suspicious transactions)
- Operational anomalies (service degradation)
- Market anomalies (unusual pricing/demand)
- Grading anomalies (unusual grades for card type)

**Features:**
- Isolation Forests for multivariate anomaly detection
- Autoencoders for sequence anomalies
- Real-time scoring with low latency (< 100ms)
- Contextual anomaly detection (normal in one context, anomalous in another)

**Use Cases:**
- Fraud: Detect unusual payment patterns, rapid transactions, geographic inconsistencies
- Pricing: Detect listings priced significantly below/above market
- Grading: Detect suspiciously high grades for damage indicators
- Performance: Detect API latency spikes, error rate increases

### 6. Feature Store (2,000+ LOC)

**featureStore.ts**
- Centralized feature management
- Feature versioning and lineage
- Online and offline feature serving
- Feature freshness monitoring

**Features:**
- Online features: Redis (< 10ms latency for inference)
- Offline features: BigQuery (for training)
- Feature groups: user, item, transaction, market
- SLA: 99.9% availability for critical features

### 7. Model Registry & Deployment (2,000+ LOC)

**modelRegistry.ts**
- Model versioning (v1.0.0, v1.0.1, etc.)
- Shadow deployment (new model runs in parallel)
- Canary deployment (5% → 50% → 100% traffic)
- Automatic rollback on performance degradation
- Model performance tracking

**Deployment Flow:**
```
Training Complete
  ↓
Shadow: Run new + old model, compare
  ↓
Canary: 5% traffic on new model
  ↓
Monitor for 24h: Check error rate, latency, predictions
  ↓
If OK: 50% → 100%
If Bad: Automatic rollback to previous
```

### 8. API Endpoints (1,500+ LOC)

**GET /api/v3/predictions/churn**
- Returns: { userId, churnScore, riskCategory, interventions[] }

**GET /api/v3/predictions/price**
- Params: listingId, days (30|90)
- Returns: { currentPrice, forecast, trend, recommendation }

**GET /api/v3/recommendations**
- Params: userId, type (similar|trending|personalized), limit
- Returns: { recommendations[], scores[], reasoning }

**POST /api/v3/anomalies/check**
- Params: type (fraud|pricing|grading), data
- Returns: { isAnomaly, score (0-1), riskLevel }

**GET /api/v3/ml/models**
- Returns: { models[], currentVersions, deployments[] }

### 9. Database Schema (1,000+ LOC)

**ml_models table**
```sql
CREATE TABLE ml_models (
  id UUID PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  type VARCHAR(50), -- churn, price, recommendation
  version VARCHAR(20),
  status VARCHAR(50), -- training, deployed, archived
  accuracy DECIMAL(5,4),
  training_date TIMESTAMP,
  deployed_date TIMESTAMP,
  model_path VARCHAR(500),
  config JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);
```

**ml_predictions table**
```sql
CREATE TABLE ml_predictions (
  id UUID PRIMARY KEY,
  model_id UUID REFERENCES ml_models(id),
  user_id UUID REFERENCES users(id),
  prediction_type VARCHAR(50),
  score DECIMAL(5,4),
  features JSONB,
  created_at TIMESTAMP DEFAULT NOW(),
  ttl INTERVAL -- Auto-delete after expiry
);
```

**churn_scores table (time-series)**
```sql
CREATE TABLE churn_scores (
  user_id UUID REFERENCES users(id),
  score DECIMAL(5,4),
  risk_category VARCHAR(20),
  computed_at TIMESTAMP,
  valid_until TIMESTAMP,
  PRIMARY KEY (user_id, computed_at)
);
```

**price_forecasts table**
```sql
CREATE TABLE price_forecasts (
  listing_id UUID REFERENCES listings(id),
  forecast_date DATE,
  price_30 DECIMAL(10,2),
  price_90 DECIMAL(10,2),
  confidence DECIMAL(5,4),
  created_at TIMESTAMP,
  valid_until TIMESTAMP
);
```

**recommendation_logs table**
```sql
CREATE TABLE recommendation_logs (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES users(id),
  recommendation_type VARCHAR(50),
  items JSONB,
  scores JSONB,
  clicked BOOLEAN,
  converted BOOLEAN,
  created_at TIMESTAMP,
  INDEX idx_user_date (user_id, created_at)
);
```

### 10. Training Pipeline (3,000+ LOC)

**trainingPipeline.ts**
- Daily/weekly scheduled training jobs
- Data validation and quality checks
- Cross-validation and hyperparameter tuning
- Model comparison against baseline
- Automated deployment if performance improves

**Pipeline Steps:**
1. Data Export: BigQuery → training dataset
2. Feature Engineering: Transform raw data
3. Train-Test Split: 80/10/10 (train/validation/test)
4. Model Training: XGBoost, Prophet, etc.
5. Validation: Cross-validation, performance metrics
6. Comparison: New vs current model
7. Deployment: If > 2% improvement, deploy canary
8. Monitoring: Track live performance for 24h

**Example Schedule:**
- Churn: Daily 02:00 UTC (after user activity complete)
- Price: 3x weekly (Mon/Wed/Fri 03:00 UTC)
- Recommendations: Weekly (Sunday 04:00 UTC)

### 11. Monitoring & Observability (2,000+ LOC)

**mlMonitoring.ts**
- Model performance tracking
- Data drift detection
- Prediction drift detection
- Latency and error tracking

**Metrics:**
- Precision, recall, F1 for classification
- RMSE, MAPE for regression
- Prediction latency (target: < 500ms)
- Error rate (target: < 0.5%)
- Model staleness (age of last training)

**Alerts:**
- Performance degradation > 5%
- Data drift detected
- Latency > 1000ms
- Error rate > 2%
- Model not retrained in 30 days

### 12. Feature Engineering Utilities (2,000+ LOC)

**featureEngineer.ts**
- User aggregation features (last 7/30/90 days)
- Item features (grade distribution, price history)
- Market features (trending, demand scores)
- Temporal features (seasonality, day-of-week)

**Example Features:**
- user_total_purchases: Total transaction count
- user_avg_purchase_value: Mean transaction amount
- user_days_since_last_purchase: Days since last activity
- user_purchase_frequency: Purchases per week
- item_days_live: Listing age in days
- item_view_to_offer_ratio: Engagement metric
- market_demand_score: 0-100 based on searches/views
- market_price_trend: Up/stable/down over 30 days

---

## Performance Targets

| Metric | Target | Notes |
|--------|--------|-------|
| Churn Prediction Accuracy | 85%+ | Precision on validation set |
| Price Forecast MAPE | < 15% | Mean absolute percentage error |
| Recommendation CTR | 15%+ | Click-through rate |
| Anomaly Detection Precision | 95%+ | Minimize false positives |
| Inference Latency | < 500ms | Real-time scoring |
| Model Training Time | < 2 hours | Daily retraining window |
| Feature Store Latency | < 10ms | Redis online features |
| Model Deployment Time | < 15 min | Canary to 100% |

---

## Deployment Architecture

### Training & Serving

```
Cloud Scheduler (triggers)
  ↓
Cloud Functions (preprocessing)
  ↓
Vertex AI (training)
  ↓
Model Registry (versioning)
  ↓
Prediction Service (inference)
  ↓
Feature Store (feature serving)
  ↓
Application (business logic)
```

### High Availability

- **Model Serving:** 3+ replicas with load balancer
- **Feature Store:** Redis + BigQuery with failover
- **Shadow Deployment:** New model runs in parallel, no customer impact
- **Canary Deployment:** Gradual traffic shift with auto-rollback
- **SLA:** 99.9% availability for inference

---

## Data Privacy & Compliance

- **PII Handling:** No PII in feature store (use user_id only)
- **Data Retention:** Delete predictions after 90 days
- **Model Transparency:** SHAP values for model explainability
- **Audit Logging:** Log all predictions for compliance
- **GDPR:** Right to deletion for user features and predictions

---

## Success Metrics

**Churn:**
✅ Predict 90-day churn with 85%+ accuracy
✅ Identify 60%+ of churned users 30 days early
✅ Intervention: 5% improvement in retention

**Pricing:**
✅ Forecast prices within 15% MAPE
✅ Sellers using recommendations: 20%+ of listings
✅ Impact: Reduce time-to-sale by 15%

**Recommendations:**
✅ 15%+ click-through rate on recommendations
✅ 3%+ conversion rate
✅ Increase session items from 5 to 8+

**Anomalies:**
✅ Detect 95%+ of fraud cases
✅ False positive rate < 1%
✅ Zero missed critical anomalies

---

## Technology Stack

**ML Frameworks:**
- TensorFlow 2.x (training)
- TensorFlow Lite (on-device inference)
- XGBoost (gradient boosting)
- Prophet (time series forecasting)
- Scikit-learn (utilities)

**Infrastructure:**
- Vertex AI (managed ML platform)
- Cloud Functions (training orchestration)
- Cloud Scheduler (job scheduling)
- BigQuery ML (SQL-based models)

**Feature Store:**
- Redis (online features)
- BigQuery (offline features)
- Feast (open-source feature store)

**Monitoring:**
- Prometheus (metrics collection)
- Grafana (dashboards)
- Vertex AI Explainable AI (SHAP)

---

## Implementation Timeline

**Week 1:** ML infrastructure setup, feature store, model registry
**Week 2:** Churn prediction model, training pipeline
**Week 3:** Price forecasting, recommendation engine
**Week 4:** Anomaly detection, API integration, testing & deployment

---

**GradeForge ML: Advanced predictive capabilities for 1M+ users** 🤖
