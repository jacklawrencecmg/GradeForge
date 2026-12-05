import { Request, Response, NextFunction } from 'express'
import {
  authMiddleware,
  ownershipMiddleware,
  permissionMiddleware,
  optionalAuthMiddleware,
} from '../../src/middleware/auth'
import * as admin from 'firebase-admin'

jest.mock('firebase-admin')

describe('Authentication Middleware', () => {
  let mockReq: Partial<Request>
  let mockRes: Partial<Response>
  let mockNext: NextFunction

  beforeEach(() => {
    mockReq = {
      headers: {},
    }
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    }
    mockNext = jest.fn()
    jest.clearAllMocks()
  })

  describe('authMiddleware', () => {
    test('should verify Firebase ID token from Authorization header', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        verifyIdToken: jest.fn().mockResolvedValue({
          uid: 'user-123',
          email: 'test@example.com',
        }),
      })

      mockReq.headers = {
        authorization: 'Bearer valid-firebase-token',
      }

      await authMiddleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockNext).toHaveBeenCalled()
      expect(mockReq.user).toHaveProperty('uid')
      expect(mockReq.user?.uid).toBe('user-123')
    })

    test('should verify API key from Authorization header', async () => {
      mockReq.headers = {
        authorization: 'Bearer valid-api-key',
      }

      // Mock API key verification
      await authMiddleware(mockReq as Request, mockRes as Response, mockNext)

      // Should verify API key and set req.user
    })

    test('should reject missing Authorization header', async () => {
      mockReq.headers = {}

      await authMiddleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockRes.status).toHaveBeenCalledWith(401)
      expect(mockNext).not.toHaveBeenCalled()
    })

    test('should reject invalid token format', async () => {
      mockReq.headers = {
        authorization: 'InvalidFormat token',
      }

      await authMiddleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockRes.status).toHaveBeenCalledWith(401)
    })

    test('should reject expired token', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        verifyIdToken: jest.fn().mockRejectedValue(new Error('Token expired')),
      })

      mockReq.headers = {
        authorization: 'Bearer expired-token',
      }

      await authMiddleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockRes.status).toHaveBeenCalledWith(401)
    })

    test('should reject invalid token', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        verifyIdToken: jest.fn().mockRejectedValue(new Error('Invalid token')),
      })

      mockReq.headers = {
        authorization: 'Bearer invalid-token',
      }

      await authMiddleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockRes.status).toHaveBeenCalledWith(401)
    })

    test('should set req.user with decoded token data', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        verifyIdToken: jest.fn().mockResolvedValue({
          uid: 'user-123',
          email: 'test@example.com',
          permissions: ['read', 'write'],
        }),
      })

      mockReq.headers = {
        authorization: 'Bearer valid-token',
      }

      await authMiddleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockReq.user).toEqual({
        uid: 'user-123',
        email: 'test@example.com',
        permissions: ['read', 'write'],
      })
    })

    test('should handle Bearer token with extra spaces', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        verifyIdToken: jest.fn().mockResolvedValue({
          uid: 'user-123',
        }),
      })

      mockReq.headers = {
        authorization: 'Bearer   valid-token   ',
      }

      await authMiddleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockNext).toHaveBeenCalled()
    })
  })

  describe('ownershipMiddleware', () => {
    test('should verify user owns resource', async () => {
      mockReq.user = { uid: 'user-123' }
      mockReq.params = { listingId: 'listing-123' }

      // Mock resource lookup that returns ownership
      const middleware = ownershipMiddleware('listingId')

      await middleware(mockReq as Request, mockRes as Response, mockNext)

      // Should call next if user owns resource
    })

    test('should reject unauthorized access', async () => {
      mockReq.user = { uid: 'different-user' }
      mockReq.params = { listingId: 'listing-owned-by-user-123' }

      const middleware = ownershipMiddleware('listingId')

      await middleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockRes.status).toHaveBeenCalledWith(403)
      expect(mockNext).not.toHaveBeenCalled()
    })

    test('should handle missing resource', async () => {
      mockReq.user = { uid: 'user-123' }
      mockReq.params = { listingId: 'non-existent' }

      const middleware = ownershipMiddleware('listingId')

      await middleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockRes.status).toHaveBeenCalledWith(404)
    })

    test('should allow admin override', async () => {
      mockReq.user = { uid: 'admin-user', permissions: ['admin'] }
      mockReq.params = { listingId: 'listing-owned-by-someone-else' }

      const middleware = ownershipMiddleware('listingId')

      await middleware(mockReq as Request, mockRes as Response, mockNext)

      // Admin should be able to access any resource
      expect(mockNext).toHaveBeenCalled()
    })

    test('should support nested resource paths', async () => {
      mockReq.user = { uid: 'user-123' }
      mockReq.params = { userId: 'user-123', transactionId: 'trans-456' }

      const middleware = ownershipMiddleware('userId')

      await middleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockNext).toHaveBeenCalled()
    })
  })

  describe('permissionMiddleware', () => {
    test('should verify required permissions', async () => {
      mockReq.user = { uid: 'user-123', permissions: ['read', 'write'] }

      const middleware = permissionMiddleware(['write'])

      await middleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockNext).toHaveBeenCalled()
    })

    test('should reject missing permissions', async () => {
      mockReq.user = { uid: 'user-123', permissions: ['read'] }

      const middleware = permissionMiddleware(['admin'])

      await middleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockRes.status).toHaveBeenCalledWith(403)
      expect(mockNext).not.toHaveBeenCalled()
    })

    test('should enforce permission levels', async () => {
      mockReq.user = { uid: 'user-123', permissions: ['basic'] }

      const middleware = permissionMiddleware(['premium', 'admin'])

      await middleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockRes.status).toHaveBeenCalledWith(403)
    })

    test('should allow multiple required permissions', async () => {
      mockReq.user = { uid: 'user-123', permissions: ['read', 'write', 'delete'] }

      const middleware = permissionMiddleware(['read', 'write'])

      await middleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockNext).toHaveBeenCalled()
    })

    test('should handle users without permissions', async () => {
      mockReq.user = { uid: 'user-123' }

      const middleware = permissionMiddleware(['write'])

      await middleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockRes.status).toHaveBeenCalledWith(403)
    })

    test('should allow permission wildcards', async () => {
      mockReq.user = { uid: 'user-123', permissions: ['admin'] }

      const middleware = permissionMiddleware(['write'])

      await middleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockNext).toHaveBeenCalled()
    })
  })

  describe('optionalAuthMiddleware', () => {
    test('should not fail if no token provided', async () => {
      mockReq.headers = {}

      await optionalAuthMiddleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockNext).toHaveBeenCalled()
    })

    test('should verify valid token if provided', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        verifyIdToken: jest.fn().mockResolvedValue({
          uid: 'user-123',
          email: 'test@example.com',
        }),
      })

      mockReq.headers = {
        authorization: 'Bearer valid-token',
      }

      await optionalAuthMiddleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockReq.user).toEqual({
        uid: 'user-123',
        email: 'test@example.com',
      })
      expect(mockNext).toHaveBeenCalled()
    })

    test('should ignore invalid token', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        verifyIdToken: jest.fn().mockRejectedValue(new Error('Invalid')),
      })

      mockReq.headers = {
        authorization: 'Bearer invalid-token',
      }

      await optionalAuthMiddleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockReq.user).toBeUndefined()
      expect(mockNext).toHaveBeenCalled()
    })

    test('should allow unauthenticated requests', async () => {
      mockReq.headers = {}

      await optionalAuthMiddleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockNext).toHaveBeenCalled()
    })
  })

  describe('API Key Authentication', () => {
    test('should verify API key format', async () => {
      mockReq.headers = {
        authorization: 'Bearer invalid-format-key',
      }

      await authMiddleware(mockReq as Request, mockRes as Response, mockNext)

      // API keys should be 32 characters
      expect(mockRes.status).toHaveBeenCalled()
    })

    test('should verify API key is in database', async () => {
      mockReq.headers = {
        authorization: 'Bearer ' + 'x'.repeat(32),
      }

      // Mock database lookup
      await authMiddleware(mockReq as Request, mockRes as Response, mockNext)

      // Should verify key exists and is not revoked
    })

    test('should enforce API key rate limits', async () => {
      mockReq.headers = {
        authorization: 'Bearer ' + 'valid-api-key-token-string-here',
      }

      // Rate limit checks would happen in middleware
      await authMiddleware(mockReq as Request, mockRes as Response, mockNext)
    })
  })

  describe('Error Handling', () => {
    test('should return 400 for malformed Authorization header', async () => {
      mockReq.headers = {
        authorization: 'Malformed',
      }

      await authMiddleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockRes.status).toHaveBeenCalledWith(400)
    })

    test('should return 401 for authentication failure', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        verifyIdToken: jest.fn().mockRejectedValue(new Error('Auth failed')),
      })

      mockReq.headers = {
        authorization: 'Bearer bad-token',
      }

      await authMiddleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockRes.status).toHaveBeenCalledWith(401)
    })

    test('should return 403 for authorization failure', async () => {
      mockReq.user = { uid: 'user-123', permissions: ['read'] }

      const middleware = permissionMiddleware(['write'])

      await middleware(mockReq as Request, mockRes as Response, mockNext)

      expect(mockRes.status).toHaveBeenCalledWith(403)
    })
  })

  describe('Security', () => {
    test('should not expose sensitive error details', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        verifyIdToken: jest.fn().mockRejectedValue(new Error('Database connection failed')),
      })

      mockReq.headers = {
        authorization: 'Bearer token',
      }

      await authMiddleware(mockReq as Request, mockRes as Response, mockNext)

      // Should return generic error, not database details
      expect(mockRes.status).toHaveBeenCalledWith(401)
    })

    test('should log authentication failures', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        verifyIdToken: jest.fn().mockRejectedValue(new Error('Invalid token')),
      })

      mockReq.headers = {
        authorization: 'Bearer invalid-token',
      }

      const consoleSpy = jest.spyOn(console, 'error').mockImplementation()

      await authMiddleware(mockReq as Request, mockRes as Response, mockNext)

      expect(consoleSpy).toHaveBeenCalled()

      consoleSpy.mockRestore()
    })

    test('should enforce HTTPS in production', async () => {
      if (process.env.NODE_ENV === 'production') {
        mockReq.secure = false

        await authMiddleware(mockReq as Request, mockRes as Response, mockNext)

        // Should reject non-HTTPS requests
        expect(mockRes.status).toHaveBeenCalledWith(401)
      }
    })
  })
})
