import { Request, Response, NextFunction } from 'express';
import { Logger } from '../utils/logger';

export interface VersionInfo {
  version: string;
  deprecated: boolean;
  deprecationDate?: Date;
  successorVersion?: string;
}

/**
 * API Versioning Middleware
 * Handles version selection, deprecation warnings, and backwards compatibility
 */
export class APIVersioningMiddleware {
  private logger = new Logger('APIVersioning');
  private versionMap: Map<string, VersionInfo>;

  constructor() {
    this.versionMap = new Map([
      [
        'v1',
        {
          version: 'v1',
          deprecated: true,
          deprecationDate: new Date('2025-12-31'),
          successorVersion: 'v2'
        }
      ],
      [
        'v2',
        {
          version: 'v2',
          deprecated: false,
          deprecationDate: new Date('2026-12-31')
        }
      ],
      [
        'v3',
        {
          version: 'v3',
          deprecated: false
        }
      ]
    ]);
  }

  /**
   * Express middleware for API versioning
   */
  middleware() {
    return (req: Request, res: Response, next: NextFunction) => {
      const version = this.extractVersion(req);

      // Store version in request
      (req as any).apiVersion = version;

      const versionInfo = this.versionMap.get(version);

      if (!versionInfo) {
        return res.status(404).json({
          error: 'API version not found',
          version,
          availableVersions: Array.from(this.versionMap.keys())
        });
      }

      // Add deprecation headers
      if (versionInfo.deprecated) {
        res.setHeader('Deprecation', 'true');

        if (versionInfo.deprecationDate) {
          res.setHeader('Sunset', versionInfo.deprecationDate.toUTCString());
        }

        if (versionInfo.successorVersion) {
          res.setHeader('Link', `</api/${versionInfo.successorVersion}>; rel="successor-version"`);
        }

        this.logger.warn(
          `Deprecated API version ${version} used by ${req.ip}`
        );
      }

      // Set response format
      res.setHeader('API-Version', version);

      next();
    };
  }

  /**
   * Extract API version from request
   * Priority: URL path > Accept header > Default (v3)
   */
  private extractVersion(req: Request): string {
    // Check URL path: /api/v1/... or /api/v2/...
    const pathMatch = req.path.match(/\/api\/(v\d+)\//);
    if (pathMatch) {
      return pathMatch[1];
    }

    // Check Accept header: application/vnd.gradeforge.v2+json
    const acceptHeader = req.headers['accept'] || '';
    const acceptMatch = acceptHeader.match(/version=(v\d+)/);
    if (acceptMatch) {
      return acceptMatch[1];
    }

    // Default to latest version
    return 'v3';
  }

  /**
   * Transform response based on API version
   */
  transformResponse(data: any, version: string): any {
    switch (version) {
      case 'v1':
        // Legacy v1 format
        return {
          success: true,
          data,
          timestamp: Date.now()
        };

      case 'v2':
        // Enhanced v2 format with metadata
        return {
          data,
          meta: {
            timestamp: new Date(),
            version: 'v2'
          }
        };

      case 'v3':
        // Modern v3 format with HATEOAS
        return {
          data,
          links: this.generateHATEOASLinks(data),
          meta: {
            timestamp: new Date(),
            version: 'v3'
          }
        };

      default:
        return data;
    }
  }

  /**
   * Generate HATEOAS links for v3
   */
  private generateHATEOASLinks(data: any): any {
    if (!data || typeof data !== 'object') {
      return {};
    }

    const links: any = {
      self: `/api/v3/resource/${data.id || 'unknown'}`
    };

    if (data.userId) {
      links.user = `/api/v3/users/${data.userId}`;
    }

    if (data.listingId) {
      links.listing = `/api/v3/listings/${data.listingId}`;
    }

    if (Array.isArray(data) && data.length > 0) {
      links.first = `/api/v3/resource?page=1`;
      links.next = `/api/v3/resource?page=2`;
    }

    return links;
  }

  /**
   * Check if version is deprecated
   */
  isDeprecated(version: string): boolean {
    const info = this.versionMap.get(version);
    if (!info) return false;

    return info.deprecated || (info.deprecationDate && info.deprecationDate < new Date());
  }

  /**
   * Get time until version EOL
   */
  getDaysUntilEOL(version: string): number | null {
    const info = this.versionMap.get(version);
    if (!info || !info.deprecationDate) return null;

    const daysUntil = (info.deprecationDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
    return Math.max(0, Math.ceil(daysUntil));
  }

  /**
   * Register new API version
   */
  registerVersion(version: string, info: VersionInfo): void {
    this.versionMap.set(version, info);
    this.logger.info(`Registered API version: ${version}`);
  }

  /**
   * Get all versions
   */
  getVersions(): Map<string, VersionInfo> {
    return this.versionMap;
  }

  /**
   * Get current recommended version
   */
  getCurrentVersion(): string {
    // Find latest non-deprecated version
    let latest = 'v3';

    for (const [version, info] of this.versionMap) {
      if (!info.deprecated) {
        if (parseInt(version.replace('v', '')) > parseInt(latest.replace('v', ''))) {
          latest = version;
        }
      }
    }

    return latest;
  }
}

/**
 * Response wrapper middleware for consistent formatting
 */
export function responseWrapper(req: Request, res: Response, next: NextFunction) {
  const versioning = new APIVersioningMiddleware();
  const version = (req as any).apiVersion || 'v3';

  // Wrap res.json
  const originalJson = res.json.bind(res);

  res.json = function (data: any) {
    const transformed = versioning.transformResponse(data, version);
    return originalJson(transformed);
  };

  next();
}

/**
 * Usage in Express:
 *
 * const versioning = new APIVersioningMiddleware();
 * app.use(versioning.middleware());
 * app.use(responseWrapper);
 *
 * // Endpoints automatically handle versioning
 * app.get('/api/v1/listings', (req, res) => {
 *   const data = { id: 1, name: 'Listing' };
 *   res.json(data);  // Automatically formatted for v1
 * });
 */
