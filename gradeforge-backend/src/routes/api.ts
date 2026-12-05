import express, { Request, Response, NextFunction } from 'express';
import { authService } from '../services/AuthService';
import { gradingService } from '../services/GradingService';
import { marketplaceService } from '../services/MarketplaceService';
import { portfolioService } from '../services/PortfolioService';
import { authMiddleware } from '../middleware/auth';
import { errorHandler } from '../middleware/errorHandler';
import { rateLimiter } from '../middleware/rateLimiter';

const router = express.Router();

// Apply rate limiting to all routes
router.use(rateLimiter);

// ============ AUTHENTICATION ENDPOINTS ============

/**
 * POST /api/v1/auth/register
 * Register new user with email & password
 */
router.post('/auth/register', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password, displayName } = req.body;

    // Validate input
    if (!email || !password || !displayName) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Email, password, and display name are required',
        },
      });
    }

    const { user, token } = await authService.registerWithEmail(email, password, displayName);

    res.status(201).json({
      success: true,
      data: { user, token },
      timestamp: new Date(),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/auth/login
 * Login with email & password
 */
router.post('/auth/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Email and password are required',
        },
      });
    }

    const token = await authService.loginWithEmail(email, password);

    res.json({
      success: true,
      data: { token },
      timestamp: new Date(),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/auth/login/google
 * Login with Google OAuth token
 */
router.post('/auth/login/google', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Google token is required',
        },
      });
    }

    const { user, token: authToken } = await authService.verifyOAuthToken(token, 'google');

    res.json({
      success: true,
      data: { user, token: authToken },
      timestamp: new Date(),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/auth/me
 * Get current user profile
 */
router.get('/auth/me', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).user.uid;
    const profile = await authService.getUserProfile(userId);

    res.json({
      success: true,
      data: profile,
      timestamp: new Date(),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/auth/profile
 * Update user profile
 */
router.put('/auth/profile', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).user.uid;
    const updates = req.body;

    // Only allow certain fields to be updated
    const allowedFields = ['displayName', 'bio', 'location', 'website', 'photoURL', 'preferences'];
    const filteredUpdates = Object.keys(updates)
      .filter((key) => allowedFields.includes(key))
      .reduce((obj: any, key) => {
        obj[key] = updates[key];
        return obj;
      }, {});

    const updatedProfile = await authService.updateUserProfile(userId, filteredUpdates);

    res.json({
      success: true,
      data: updatedProfile,
      timestamp: new Date(),
    });
  } catch (error) {
    next(error);
  }
});

// ============ GRADING ENDPOINTS ============

/**
 * POST /api/v1/grading/create-session
 * Create new grading session
 */
router.post('/grading/create-session', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).user.uid;
    const session = await gradingService.createSession(userId);

    res.status(201).json({
      success: true,
      data: session,
      timestamp: new Date(),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/grading/identify
 * Identify card in grading session
 */
router.post('/grading/identify', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { sessionId, identification } = req.body;

    if (!sessionId || !identification) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Session ID and identification data are required',
        },
      });
    }

    const session = await gradingService.identifyCard(sessionId, identification);

    res.json({
      success: true,
      data: session,
      timestamp: new Date(),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/grading/analyze
 * Analyze card for grading
 */
router.post('/grading/analyze', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { sessionId } = req.body;

    if (!sessionId) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Session ID is required',
        },
      });
    }

    const session = await gradingService.analyzeCard(sessionId);

    res.json({
      success: true,
      data: session,
      timestamp: new Date(),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/grading/progress/:sessionId
 * Get grading session progress
 */
router.get('/grading/progress/:sessionId', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { sessionId } = req.params;
    const session = await gradingService.getSession(sessionId);

    res.json({
      success: true,
      data: {
        sessionId: session.id,
        currentStep: session.currentStep,
        status: session.status,
        progress: (session.currentStep / 5) * 100,
      },
      timestamp: new Date(),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/grading/report
 * Generate grading report
 */
router.post('/grading/report', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { sessionId } = req.body;

    if (!sessionId) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Session ID is required',
        },
      });
    }

    const { report, reportUrl } = await gradingService.generateReport(sessionId);

    res.json({
      success: true,
      data: { report, reportUrl },
      timestamp: new Date(),
    });
  } catch (error) {
    next(error);
  }
});

// ============ MARKETPLACE ENDPOINTS ============

/**
 * GET /api/v1/marketplace/listings
 * Get marketplace listings with pagination
 */
router.get('/marketplace/listings', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page = 1, pageSize = 20, ...filters } = req.query;

    const { listings, total } = await marketplaceService.searchListings(
      filters as any,
      parseInt(pageSize as string),
      (parseInt(page as string) - 1) * parseInt(pageSize as string)
    );

    res.json({
      success: true,
      data: listings,
      pagination: {
        page: parseInt(page as string),
        pageSize: parseInt(pageSize as string),
        total,
        hasMore: parseInt(page as string) * parseInt(pageSize as string) < total,
      },
      timestamp: new Date(),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/marketplace/listings
 * Create marketplace listing
 */
router.post(
  '/marketplace/listings',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user.uid;
      const listing = await marketplaceService.createListing(userId, req.body);

      res.status(201).json({
        success: true,
        data: listing,
        timestamp: new Date(),
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/v1/marketplace/listings/:listingId
 * Get listing details
 */
router.get('/marketplace/listings/:listingId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { listingId } = req.params;
    const listing = await marketplaceService.getListing(listingId);

    res.json({
      success: true,
      data: listing,
      timestamp: new Date(),
    });
  } catch (error) {
    next(error);
  }
});

// ============ PORTFOLIO ENDPOINTS ============

/**
 * GET /api/v1/portfolio/metrics
 * Get portfolio metrics
 */
router.get('/portfolio/metrics', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).user.uid;
    const metrics = await portfolioService.calculateMetrics(userId);

    res.json({
      success: true,
      data: metrics,
      timestamp: new Date(),
    });
  } catch (error) {
    next(error);
  }
});

// ============ HEALTH CHECK ============

/**
 * GET /api/v1/health
 * API health check
 */
router.get('/health', (req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      status: 'healthy',
      timestamp: new Date(),
      version: '1.0',
    },
  });
});

// Apply error handler
router.use(errorHandler);

export default router;
