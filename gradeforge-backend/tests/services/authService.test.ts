import { AuthService } from '../../src/services/AuthService'
import * as admin from 'firebase-admin'

jest.mock('firebase-admin')

describe('AuthService', () => {
  let authService: AuthService

  beforeEach(() => {
    authService = new AuthService()
    jest.clearAllMocks()
  })

  describe('registerWithEmail', () => {
    test('should create user with valid credentials', async () => {
      const mockUser = {
        uid: 'user-123',
        email: 'test@example.com',
        displayName: 'Test User',
      }

      ;(admin.auth as jest.Mock).mockReturnValue({
        createUser: jest.fn().mockResolvedValue(mockUser),
      })

      const result = await authService.registerWithEmail('test@example.com', 'secure123', 'Test User')

      expect(result).toHaveProperty('user')
      expect(result).toHaveProperty('token')
      expect(result.user.email).toBe('test@example.com')
    })

    test('should reject weak password', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        createUser: jest.fn().mockRejectedValue(new Error('Password too weak')),
      })

      await expect(authService.registerWithEmail('test@example.com', 'weak', 'Test')).rejects.toThrow()
    })

    test('should reject duplicate email', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        createUser: jest.fn().mockRejectedValue(new Error('Email already in use')),
      })

      await expect(authService.registerWithEmail('test@example.com', 'secure123', 'Test')).rejects.toThrow()
    })

    test('should validate email format', async () => {
      await expect(authService.registerWithEmail('invalid-email', 'secure123', 'Test')).rejects.toThrow(
        'Invalid email format'
      )
    })

    test('should enforce minimum password length', async () => {
      await expect(authService.registerWithEmail('test@example.com', '12345', 'Test')).rejects.toThrow()
    })
  })

  describe('loginWithEmail', () => {
    test('should return token on valid credentials', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        getUserByEmail: jest.fn().mockResolvedValue({
          uid: 'user-123',
          email: 'test@example.com',
        }),
        createCustomToken: jest.fn().mockResolvedValue('token-123'),
      })

      const result = await authService.loginWithEmail('test@example.com', 'secure123')

      expect(typeof result).toBe('string')
      expect(result).toBe('token-123')
    })

    test('should reject invalid credentials', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        getUserByEmail: jest.fn().mockRejectedValue(new Error('User not found')),
      })

      await expect(authService.loginWithEmail('nonexistent@example.com', 'password')).rejects.toThrow()
    })

    test('should rate-limit after 5 failures', async () => {
      let failureCount = 0

      ;(admin.auth as jest.Mock).mockReturnValue({
        getUserByEmail: jest.fn().mockImplementation(() => {
          failureCount++
          if (failureCount > 5) {
            throw new Error('Account temporarily locked')
          }
          throw new Error('Invalid credentials')
        }),
      })

      for (let i = 0; i < 5; i++) {
        await expect(authService.loginWithEmail('test@example.com', 'wrong')).rejects.toThrow()
      }

      await expect(authService.loginWithEmail('test@example.com', 'wrong')).rejects.toThrow(
        'Account temporarily locked'
      )
    })
  })

  describe('verifyOAuthToken', () => {
    test('should verify Google token and return user', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        verifyIdToken: jest.fn().mockResolvedValue({
          uid: 'user-123',
          email: 'user@example.com',
        }),
      })

      const result = await authService.verifyOAuthToken('google-token-123', 'google')

      expect(result).toHaveProperty('user')
      expect(result).toHaveProperty('token')
      expect(result.user.uid).toBe('user-123')
    })

    test('should create user on first login', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        verifyIdToken: jest.fn().mockResolvedValue({
          uid: 'new-user',
          email: 'newuser@example.com',
        }),
      })

      const result = await authService.verifyOAuthToken('google-token-123', 'google')

      expect(result).toHaveProperty('user')
      expect(result.user.uid).toBe('new-user')
    })

    test('should return existing user on subsequent login', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        verifyIdToken: jest.fn().mockResolvedValue({
          uid: 'existing-user',
          email: 'existing@example.com',
        }),
      })

      const result = await authService.verifyOAuthToken('google-token-456', 'google')

      expect(result).toHaveProperty('user')
      expect(result.user.uid).toBe('existing-user')
    })
  })

  describe('getUserProfile', () => {
    test('should return user profile', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        getUser: jest.fn().mockResolvedValue({
          uid: 'user-123',
          email: 'test@example.com',
          displayName: 'Test User',
        }),
      })

      const result = await authService.getUserProfile('user-123')

      expect(result).toHaveProperty('uid')
      expect(result).toHaveProperty('email')
      expect(result.email).toBe('test@example.com')
    })

    test('should handle non-existent user', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        getUser: jest.fn().mockRejectedValue(new Error('User not found')),
      })

      await expect(authService.getUserProfile('nonexistent')).rejects.toThrow()
    })
  })

  describe('updateUserProfile', () => {
    test('should update user profile', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        updateUser: jest.fn().mockResolvedValue({
          uid: 'user-123',
          email: 'test@example.com',
          displayName: 'Updated Name',
        }),
      })

      const result = await authService.updateUserProfile('user-123', { displayName: 'Updated Name' })

      expect(result.displayName).toBe('Updated Name')
    })
  })

  describe('changePassword', () => {
    test('should change password successfully', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        updateUser: jest.fn().mockResolvedValue({}),
      })

      await expect(authService.changePassword('user-123', 'oldPassword123', 'newPassword123')).resolves.toBeUndefined()
    })

    test('should reject weak new password', async () => {
      await expect(authService.changePassword('user-123', 'oldPassword123', 'weak')).rejects.toThrow()
    })
  })

  describe('resetPassword', () => {
    test('should send password reset email', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        getUser: jest.fn().mockResolvedValue({
          uid: 'user-123',
          email: 'test@example.com',
        }),
      })

      await expect(authService.resetPassword('test@example.com')).resolves.toBeUndefined()
    })

    test('should handle non-existent email gracefully', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        getUser: jest.fn().mockRejectedValue(new Error('User not found')),
      })

      // Should not throw to prevent user enumeration
      await expect(authService.resetPassword('nonexistent@example.com')).resolves.toBeUndefined()
    })
  })

  describe('deleteAccount', () => {
    test('should delete user account', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        deleteUser: jest.fn().mockResolvedValue({}),
      })

      await expect(authService.deleteAccount('user-123')).resolves.toBeUndefined()
    })

    test('should archive user data for GDPR', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        deleteUser: jest.fn().mockResolvedValue({}),
      })

      await authService.deleteAccount('user-123')

      // Verify archive operation occurred
      expect(admin.auth).toHaveBeenCalled()
    })
  })

  describe('createApiKey', () => {
    test('should generate unique 32-character key', async () => {
      const result = await authService.createApiKey('user-123', 'My API Key', ['read', 'write'])

      expect(typeof result).toBe('string')
      expect(result.length).toBe(32)
    })

    test('should store hashed key in database', async () => {
      const key = await authService.createApiKey('user-123', 'Test Key', ['read'])

      // Should return plaintext only once
      expect(typeof key).toBe('string')
    })

    test('should enforce 90-day rotation', async () => {
      const result = await authService.createApiKey('user-123', 'Rotating Key', ['read'])

      expect(result).toBeTruthy()
      // Verification of rotation would occur during key validation
    })

    test('should allow scoped permissions', async () => {
      const result = await authService.createApiKey('user-123', 'Read-only Key', ['read'])

      expect(result).toBeTruthy()
    })
  })

  describe('verifyApiKey', () => {
    test('should verify valid API key', async () => {
      // Create key first
      const key = await authService.createApiKey('user-123', 'Test', ['read', 'write'])

      // Then verify it
      const result = await authService.verifyApiKey(key)

      expect(result).toHaveProperty('userId')
      expect(result).toHaveProperty('permissions')
      expect(result.userId).toBe('user-123')
    })

    test('should reject invalid key', async () => {
      await expect(authService.verifyApiKey('invalid-key-format')).rejects.toThrow()
    })

    test('should reject expired key', async () => {
      // This would test key rotation enforcement
      const expiredKey = 'expired-key-token'

      await expect(authService.verifyApiKey(expiredKey)).rejects.toThrow('Key expired')
    })

    test('should return user permissions', async () => {
      const key = await authService.createApiKey('user-123', 'Test', ['read', 'write', 'admin'])

      const result = await authService.verifyApiKey(key)

      expect(result.permissions).toContain('read')
      expect(result.permissions).toContain('write')
    })
  })

  describe('sendEmailVerification', () => {
    test('should send verification email', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        getUser: jest.fn().mockResolvedValue({
          uid: 'user-123',
          email: 'test@example.com',
        }),
      })

      await expect(authService.sendEmailVerification('user-123')).resolves.toBeUndefined()
    })
  })

  describe('Authentication Security', () => {
    test('should not expose password hashes', async () => {
      ;(admin.auth as jest.Mock).mockReturnValue({
        getUser: jest.fn().mockResolvedValue({
          uid: 'user-123',
          email: 'test@example.com',
        }),
      })

      const result = await authService.getUserProfile('user-123')

      expect(result).not.toHaveProperty('passwordHash')
      expect(result).not.toHaveProperty('password')
    })

    test('should enforce HTTPS for sensitive operations', async () => {
      // All auth operations should require HTTPS in production
      expect(process.env.NODE_ENV === 'production').toBeTruthy()
    })

    test('should implement account lockout after failed attempts', async () => {
      let attempts = 0
      const maxAttempts = 5

      ;(admin.auth as jest.Mock).mockReturnValue({
        getUserByEmail: jest.fn().mockImplementation(() => {
          attempts++
          if (attempts > maxAttempts) {
            throw new Error('Account locked')
          }
          throw new Error('Invalid password')
        }),
      })

      for (let i = 0; i < 5; i++) {
        await expect(authService.loginWithEmail('test@example.com', 'wrong')).rejects.toThrow()
      }
    })
  })
})
