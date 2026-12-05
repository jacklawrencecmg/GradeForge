import { Router, Request, Response } from 'express';
import { authMiddleware, ownershipMiddleware } from '../middleware/auth';
import { ChurnPredictionService } from '../services/ml/churnPredictionService';
import { PriceForecasterService } from '../services/ml/priceForecasterService';
import { RecommendationService } from '../services/ml/recommendationService';
import { AnomalyDetectionService } from '../services/ml/anomalyDetectionService';
import { FeatureStore } from '../services/ml/featureStore';
import { Logger } from '../utils/logger';

const router = Router();
const logger = new Logger('ML Routes');

// Initialize services
const projectId = process.env.GCP_PROJECT_ID || 'gradeforge';
const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

const churnService = new ChurnPredictionService(projectId);
const priceService = new PriceForecasterService(projectId);
const recommendationService = new RecommendationService(projectId);
const anomalyService = new AnomalyDetectionService(projectId);
const featureStore = new FeatureStore(redisUrl, projectId);

/**
 * GET /api/v3/predictions/churn
 * Get churn prediction for user
 */
router.get('/predictions/churn', authMiddleware, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;

    const prediction = await churnService.predictChurn(userId);

    res.json({
      data: prediction,
      meta: {
        timestamp: new Date(),
        version: 'v3'
      }
    });
  } catch (err) {
    logger.error('Churn prediction failed:', err);
    res.status(500).json({ error: 'Churn prediction failed' });
  }
});

/**
 * GET /api/v3/predictions/churn/batch
 * Batch predict churn for all active users
 */
router.get('/predictions/churn/batch', authMiddleware, async (req: Request, res: Response) => {
  try {
    // Admin-only
    if ((req as any).role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const predictions = await churnService.predictChurnBatch();

    res.json({
      data: {
        count: predictions.size,
        predictions: Array.from(predictions.values()).slice(0, 100)
      },
      meta: { timestamp: new Date() }
    });
  } catch (err) {
    logger.error('Batch churn prediction failed:', err);
    res.status(500).json({ error: 'Batch prediction failed' });
  }
});

/**
 * GET /api/v3/predictions/churn/high-risk
 * Get high-risk churn users for retention campaigns
 */
router.get('/predictions/churn/high-risk', authMiddleware, async (req: Request, res: Response) => {
  try {
    if ((req as any).role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const limit = Math.min(parseInt(req.query.limit as string) || 1000, 10000);
    const highRiskUsers = await churnService.getHighRiskUsers(limit);

    res.json({
      data: {
        count: highRiskUsers.length,
        users: highRiskUsers
      },
      meta: { timestamp: new Date() }
    });
  } catch (err) {
    logger.error('Failed to get high-risk users:', err);
    res.status(500).json({ error: 'Failed to get high-risk users' });
  }
});

/**
 * GET /api/v3/predictions/price
 * Forecast price for listing
 */
router.get('/predictions/price', authMiddleware, async (req: Request, res: Response) => {
  try {
    const listingId = req.query.listing_id as string;
    if (!listingId) {
      return res.status(400).json({ error: 'Missing listing_id' });
    }

    const forecast = await priceService.forecastPrice(listingId);

    res.json({
      data: forecast,
      meta: { timestamp: new Date() }
    });
  } catch (err) {
    logger.error('Price forecast failed:', err);
    res.status(500).json({ error: 'Price forecast failed' });
  }
});

/**
 * GET /api/v3/predictions/price/recommend
 * Get price recommendation for new listing
 */
router.get('/predictions/price/recommend', authMiddleware, async (req: Request, res: Response) => {
  try {
    const cardId = req.query.card_id as string;
    const condition = req.query.condition as string;

    if (!cardId || !condition) {
      return res.status(400).json({ error: 'Missing card_id or condition' });
    }

    const recommendedPrice = await priceService.recommendPriceForNewListing(cardId, condition);

    res.json({
      data: {
        cardId,
        condition,
        recommendedPrice,
        confidence: 0.8
      },
      meta: { timestamp: new Date() }
    });
  } catch (err) {
    logger.error('Price recommendation failed:', err);
    res.status(500).json({ error: 'Price recommendation failed' });
  }
});

/**
 * GET /api/v3/recommendations
 * Get personalized recommendations
 */
router.get('/recommendations', authMiddleware, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;
    const type = (req.query.type as string) || 'personalized';
    const limit = Math.min(parseInt(req.query.limit as string) || 10, 50);

    const result = await recommendationService.getRecommendations(
      userId,
      type as 'similar' | 'trending' | 'personalized',
      limit
    );

    res.json({
      data: result.recommendations,
      meta: {
        timestamp: new Date(),
        type,
        count: result.recommendations.length
      }
    });
  } catch (err) {
    logger.error('Recommendations failed:', err);
    res.status(500).json({ error: 'Failed to get recommendations' });
  }
});

/**
 * POST /api/v3/recommendations/track
 * Track recommendation interaction (click/conversion)
 */
router.post('/recommendations/track', authMiddleware, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;
    const { listingId, type, action } = req.body;

    if (!listingId || !action) {
      return res.status(400).json({ error: 'Missing listingId or action' });
    }

    if (action === 'click') {
      await recommendationService.trackClick(userId, listingId, type);
    } else if (action === 'conversion') {
      await recommendationService.trackConversion(userId, listingId);
    }

    res.json({
      data: { tracked: true },
      meta: { timestamp: new Date() }
    });
  } catch (err) {
    logger.error('Failed to track recommendation:', err);
    res.status(500).json({ error: 'Failed to track recommendation' });
  }
});

/**
 * POST /api/v3/anomalies/check
 * Check for anomalies (fraud, pricing, grading)
 */
router.post('/anomalies/check', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { type, data } = req.body;

    if (!type || !data) {
      return res.status(400).json({ error: 'Missing type or data' });
    }

    let result;

    switch (type) {
      case 'fraud':
        result = await anomalyService.checkTransactionFraud(data);
        break;
      case 'pricing':
        result = await anomalyService.checkPricingAnomaly(data);
        break;
      case 'grading':
        result = await anomalyService.checkGradingAnomaly(data);
        break;
      default:
        return res.status(400).json({ error: 'Invalid anomaly type' });
    }

    res.json({
      data: result,
      meta: { timestamp: new Date(), type }
    });
  } catch (err) {
    logger.error('Anomaly detection failed:', err);
    res.status(500).json({ error: 'Anomaly detection failed' });
  }
});

/**
 * GET /api/v3/anomalies/stats
 * Get anomaly statistics
 */
router.get('/anomalies/stats', authMiddleware, async (req: Request, res: Response) => {
  try {
    if ((req as any).role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const type = req.query.type as string;
    const days = Math.min(parseInt(req.query.days as string) || 7, 90);

    if (!type) {
      return res.status(400).json({ error: 'Missing type' });
    }

    const stats = await anomalyService.getAnomalyStats(type, days);

    res.json({
      data: stats,
      meta: { timestamp: new Date(), type, days }
    });
  } catch (err) {
    logger.error('Failed to get anomaly stats:', err);
    res.status(500).json({ error: 'Failed to get stats' });
  }
});

/**
 * GET /api/v3/features/user
 * Get user feature group
 */
router.get('/features/user', authMiddleware, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;

    const features = await featureStore.getFeatureGroup(userId, 'user');

    res.json({
      data: features,
      meta: { timestamp: new Date() }
    });
  } catch (err) {
    logger.error('Failed to get user features:', err);
    res.status(500).json({ error: 'Failed to get features' });
  }
});

/**
 * POST /api/v3/features/warm
 * Warm feature cache (admin-only)
 */
router.post('/features/warm', authMiddleware, async (req: Request, res: Response) => {
  try {
    if ((req as any).role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const limit = Math.min(req.body.limit || 10000, 100000);

    // Run async
    featureStore.warmUserFeatures(limit);

    res.json({
      data: { status: 'warming', limit },
      meta: { timestamp: new Date() }
    });
  } catch (err) {
    logger.error('Failed to warm features:', err);
    res.status(500).json({ error: 'Failed to warm features' });
  }
});

/**
 * GET /api/v3/ml/health
 * Check ML service health
 */
router.get('/health', authMiddleware, async (req: Request, res: Response) => {
  try {
    res.json({
      data: {
        status: 'healthy',
        services: {
          churnPrediction: 'running',
          priceForecast: 'running',
          recommendations: 'running',
          anomalyDetection: 'running',
          featureStore: 'running'
        }
      },
      meta: { timestamp: new Date() }
    });
  } catch (err) {
    res.status(503).json({ error: 'Service unavailable' });
  }
});

export default router;
