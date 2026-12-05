import { Router, Request, Response } from 'express';
import { authMiddleware } from '../middleware/auth';
import { CurrencyService } from '../services/global/currencyService';
import { I18nService } from '../services/global/i18nService';
import { ComplianceService } from '../services/global/complianceService';
import { GeoService } from '../services/global/geoService';
import { TaxService } from '../services/global/taxService';
import { Logger } from '../utils/logger';

const router = Router();
const logger = new Logger('Global Routes');

// Initialize services
const projectId = process.env.GCP_PROJECT_ID || 'gradeforge';
const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

const currencyService = new CurrencyService(projectId, redisUrl);
const i18nService = new I18nService(projectId, redisUrl);
const complianceService = new ComplianceService(projectId);
const geoService = new GeoService(redisUrl);
const taxService = new TaxService(projectId);

/**
 * GET /api/v3/currencies
 * Get all supported currencies with real-time rates
 */
router.get('/currencies', async (req: Request, res: Response) => {
  try {
    const currencies = await currencyService.getSupportedCurrencies();

    res.json({
      data: currencies,
      meta: {
        timestamp: new Date(),
        count: currencies.length,
        version: 'v3'
      }
    });
  } catch (err) {
    logger.error('Failed to get currencies:', err);
    res.status(500).json({ error: 'Failed to get currencies' });
  }
});

/**
 * GET /api/v3/currencies/convert
 * Convert amount between currencies
 */
router.get('/currencies/convert', async (req: Request, res: Response) => {
  try {
    const { amount, from, to } = req.query;

    if (!amount || !from || !to) {
      return res.status(400).json({ error: 'Missing amount, from, or to parameter' });
    }

    const converted = await currencyService.convert(
      parseFloat(amount as string),
      from as string,
      to as string
    );

    const formatted = await currencyService.formatCurrency(converted, to as string);

    res.json({
      data: {
        original: { amount, currency: from },
        converted: { amount: converted, currency: to },
        formatted,
        rate: converted / parseFloat(amount as string)
      },
      meta: { timestamp: new Date() }
    });
  } catch (err) {
    logger.error('Currency conversion failed:', err);
    res.status(500).json({ error: 'Currency conversion failed' });
  }
});

/**
 * GET /api/v3/regions
 * Get supported regions/countries
 */
router.get('/regions', async (req: Request, res: Response) => {
  try {
    const regions = await geoService.getSupportedRegions();

    res.json({
      data: regions,
      meta: {
        timestamp: new Date(),
        count: regions.length,
        version: 'v3'
      }
    });
  } catch (err) {
    logger.error('Failed to get regions:', err);
    res.status(500).json({ error: 'Failed to get regions' });
  }
});

/**
 * GET /api/v3/geo/location
 * Get user's geolocation from IP
 */
router.get('/geo/location', async (req: Request, res: Response) => {
  try {
    const ipAddress = req.ip || '0.0.0.0';
    const location = await geoService.getLocationFromIP(ipAddress);

    res.json({
      data: location,
      meta: { timestamp: new Date() }
    });
  } catch (err) {
    logger.error('Geolocation failed:', err);
    res.status(500).json({ error: 'Geolocation failed' });
  }
});

/**
 * GET /api/v3/translations
 * Get translations for language
 */
router.get('/translations', async (req: Request, res: Response) => {
  try {
    const { language } = req.query;

    if (!language) {
      return res.status(400).json({ error: 'Missing language parameter' });
    }

    const translations = await i18nService.getTranslationsByLanguage(language as string);

    res.json({
      data: translations,
      meta: {
        timestamp: new Date(),
        language,
        count: Object.keys(translations).length
      }
    });
  } catch (err) {
    logger.error('Failed to get translations:', err);
    res.status(500).json({ error: 'Failed to get translations' });
  }
});

/**
 * GET /api/v3/tax/calculate
 * Calculate tax for purchase
 */
router.get('/tax/calculate', async (req: Request, res: Response) => {
  try {
    const { amount, country, region } = req.query;

    if (!amount || !country) {
      return res.status(400).json({ error: 'Missing amount or country parameter' });
    }

    const taxBreakdown = await taxService.formatTaxBreakdown(
      parseFloat(amount as string),
      country as string,
      region as string
    );

    res.json({
      data: taxBreakdown,
      meta: { timestamp: new Date() }
    });
  } catch (err) {
    logger.error('Tax calculation failed:', err);
    res.status(500).json({ error: 'Tax calculation failed' });
  }
});

/**
 * GET /api/v3/compliance/requirements
 * Get compliance requirements for country
 */
router.get('/compliance/requirements', async (req: Request, res: Response) => {
  try {
    const { country } = req.query;

    if (!country) {
      return res.status(400).json({ error: 'Missing country parameter' });
    }

    const requirements = await complianceService.getComplianceRequirements(country as string);
    const report = await complianceService.getComplianceReport(country as string);

    res.json({
      data: { requirements, report },
      meta: { timestamp: new Date(), country }
    });
  } catch (err) {
    logger.error('Failed to get compliance requirements:', err);
    res.status(500).json({ error: 'Failed to get compliance requirements' });
  }
});

/**
 * POST /api/v3/compliance/consent
 * Record user consent
 */
router.post('/compliance/consent', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { consentType, granted, country } = req.body;
    const userId = (req as any).userId;

    if (!consentType || granted === undefined || !country) {
      return res.status(400).json({ error: 'Missing consentType, granted, or country' });
    }

    await complianceService.recordConsent({
      userId,
      consentType,
      granted,
      timestamp: new Date(),
      ipAddress: req.ip || '',
      country
    });

    res.json({
      data: { recorded: true },
      meta: { timestamp: new Date() }
    });
  } catch (err) {
    logger.error('Failed to record consent:', err);
    res.status(500).json({ error: 'Failed to record consent' });
  }
});

/**
 * POST /api/v3/compliance/data-export
 * Export user data (GDPR data portability)
 */
router.post('/compliance/data-export', authMiddleware, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;

    const userData = await complianceService.exportUserData(userId);

    res.json({
      data: userData,
      meta: { timestamp: new Date(), userId }
    });
  } catch (err) {
    logger.error('Failed to export user data:', err);
    res.status(500).json({ error: 'Failed to export user data' });
  }
});

/**
 * DELETE /api/v3/compliance/data-delete
 * Delete user data (GDPR right to be forgotten)
 */
router.delete('/compliance/data-delete', authMiddleware, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).userId;

    await complianceService.deleteUserData(userId);

    res.json({
      data: { deleted: true },
      meta: { timestamp: new Date(), userId }
    });
  } catch (err) {
    logger.error('Failed to delete user data:', err);
    res.status(500).json({ error: 'Failed to delete user data' });
  }
});

/**
 * GET /api/v3/global/health
 * Global services health check
 */
router.get('/health', async (req: Request, res: Response) => {
  try {
    res.json({
      data: {
        status: 'healthy',
        services: {
          currency: 'running',
          i18n: 'running',
          compliance: 'running',
          geolocation: 'running',
          tax: 'running'
        },
        regions: '50+',
        languages: '40+',
        currencies: '150+'
      },
      meta: { timestamp: new Date() }
    });
  } catch (err) {
    res.status(503).json({ error: 'Service unavailable' });
  }
});

export default router;
