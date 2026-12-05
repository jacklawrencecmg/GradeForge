import { Request, Response, NextFunction } from 'express';
import * as admin from 'firebase-admin';
import { authService } from '../services/AuthService';

/**
 * Authentication Middleware
 * Verifies Firebase token and API keys
 */

export interface AuthenticatedRequest extends Request {
  user?: {
    uid: string;
    email: string;
    permissions?: string[];
  };
}

/**
 * Verify Firebase ID token from Authorization header
 */
export const authMiddleware = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authorization header missing',
        },
      });
    }

    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Invalid authorization header format',
        },
      });
    }

    const token = parts[1];

    try {
      // Try to verify as Firebase ID token first
      const decodedToken = await admin.auth().verifyIdToken(token);

      req.user = {
        uid: decodedToken.uid,
        email: decodedToken.email || '',
      };

      next();
    } catch (firebaseError: any) {
      // Try to verify as API key
      const apiKeyResult = await authService.verifyApiKey(token);

      if (!apiKeyResult) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Invalid or expired token',
          },
        });
      }

      req.user = {
        uid: apiKeyResult.userId,
        email: '', // API keys don't have email
        permissions: apiKeyResult.permissions,
      };

      next();
    }
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Authentication verification failed',
      },
    });
  }
};

/**
 * Verify user owns resource
 */
export const ownershipMiddleware = (resourceField: string = 'userId') => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
        },
      });
    }

    const resourceUserId = req.body[resourceField] || req.params[resourceField];

    if (resourceUserId && resourceUserId !== req.user.uid) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have permission to access this resource',
        },
      });
    }

    next();
  };
};

/**
 * Verify user has required permissions
 */
export const permissionMiddleware = (requiredPermissions: string[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
        },
      });
    }

    const userPermissions = req.user.permissions || [];

    const hasPermission = requiredPermissions.some((permission) =>
      userPermissions.includes(permission) || userPermissions.includes('admin:*')
    );

    if (!hasPermission) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have the required permissions',
        },
      });
    }

    next();
  };
};

/**
 * Optional authentication (doesn't fail if no token)
 */
export const optionalAuthMiddleware = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;

    if (authHeader) {
      const parts = authHeader.split(' ');
      if (parts.length === 2 && parts[0] === 'Bearer') {
        const token = parts[1];

        try {
          const decodedToken = await admin.auth().verifyIdToken(token);
          req.user = {
            uid: decodedToken.uid,
            email: decodedToken.email || '',
          };
        } catch (error) {
          // Silently continue if verification fails
        }
      }
    }

    next();
  } catch (error) {
    next();
  }
};
