import request from 'supertest'
import app from '../../src/app'

describe('Authentication Routes', () => {
  describe('POST /api/v1/auth/register', () => {
    test('should register user and return token', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        email: 'newuser@example.com',
        password: 'SecurePassword123!',
        displayName: 'New User',
      })

      expect(res.status).toBe(201)
      expect(res.body).toHaveProperty('user')
      expect(res.body).toHaveProperty('token')
      expect(res.body.user.email).toBe('newuser@example.com')
      expect(res.body.user.displayName).toBe('New User')
    })

    test('should reject weak password', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        email: 'test@example.com',
        password: 'weak',
        displayName: 'Test',
      })

      expect(res.status).toBe(400)
      expect(res.body).toHaveProperty('error')
      expect(res.body.error).toContain('password')
    })

    test('should reject invalid email', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        email: 'not-an-email',
        password: 'SecurePassword123!',
        displayName: 'Test',
      })

      expect(res.status).toBe(400)
      expect(res.body.error).toContain('email')
    })

    test('should reject duplicate email', async () => {
      // First registration
      await request(app).post('/api/v1/auth/register').send({
        email: 'duplicate@example.com',
        password: 'SecurePassword123!',
        displayName: 'First User',
      })

      // Second registration with same email
      const res = await request(app).post('/api/v1/auth/register').send({
        email: 'duplicate@example.com',
        password: 'SecurePassword123!',
        displayName: 'Second User',
      })

      expect(res.status).toBe(409)
      expect(res.body.error).toContain('already exists')
    })

    test('should validate required fields', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        email: 'test@example.com',
      })

      expect(res.status).toBe(400)
      expect(res.body).toHaveProperty('error')
    })

    test('should enforce password minimum length', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        email: 'test@example.com',
        password: '12345',
        displayName: 'Test',
      })

      expect(res.status).toBe(400)
    })

    test('should enforce password complexity', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        email: 'test@example.com',
        password: 'alllowercase123',
        displayName: 'Test',
      })

      expect(res.status).toBe(400)
    })

    test('should handle server errors gracefully', async () => {
      // Mock a server error scenario
      const res = await request(app).post('/api/v1/auth/register').send({
        email: 'test@example.com',
        password: null,
        displayName: 'Test',
      })

      expect(res.status).toBeGreaterThanOrEqual(400)
    })
  })

  describe('POST /api/v1/auth/login', () => {
    beforeEach(async () => {
      await request(app).post('/api/v1/auth/register').send({
        email: 'login@example.com',
        password: 'SecurePassword123!',
        displayName: 'Login User',
      })
    })

    test('should return token on valid credentials', async () => {
      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'login@example.com',
        password: 'SecurePassword123!',
      })

      expect(res.status).toBe(200)
      expect(res.body).toHaveProperty('token')
      expect(res.body).toHaveProperty('user')
      expect(res.body.user.email).toBe('login@example.com')
    })

    test('should reject invalid password', async () => {
      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'login@example.com',
        password: 'WrongPassword123!',
      })

      expect(res.status).toBe(401)
      expect(res.body.error).toContain('Invalid')
    })

    test('should reject non-existent email', async () => {
      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'nonexistent@example.com',
        password: 'SomePassword123!',
      })

      expect(res.status).toBe(401)
    })

    test('should rate-limit after 5 failures', async () => {
      for (let i = 0; i < 5; i++) {
        await request(app).post('/api/v1/auth/login').send({
          email: 'login@example.com',
          password: 'WrongPassword',
        })
      }

      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'login@example.com',
        password: 'SecurePassword123!',
      })

      expect(res.status).toBe(429)
    })

    test('should clear rate limit after success', async () => {
      // Successfully login
      await request(app).post('/api/v1/auth/login').send({
        email: 'login@example.com',
        password: 'SecurePassword123!',
      })

      // Rate limit counter should be reset
      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'login@example.com',
        password: 'SecurePassword123!',
      })

      expect(res.status).toBe(200)
    })
  })

  describe('POST /api/v1/auth/login/google', () => {
    test('should verify Google token', async () => {
      const res = await request(app).post('/api/v1/auth/login/google').send({
        token: 'valid-google-id-token',
      })

      expect(res.status).toBe(200)
      expect(res.body).toHaveProperty('token')
      expect(res.body).toHaveProperty('user')
    })

    test('should create user on first login', async () => {
      const res = await request(app).post('/api/v1/auth/login/google').send({
        token: 'new-user-google-token',
      })

      expect(res.status).toBe(200)
      expect(res.body.user).toHaveProperty('uid')
    })

    test('should return existing user on subsequent login', async () => {
      // First login
      const res1 = await request(app).post('/api/v1/auth/login/google').send({
        token: 'same-user-token',
      })

      const user1Id = res1.body.user.uid

      // Second login with same token
      const res2 = await request(app).post('/api/v1/auth/login/google').send({
        token: 'same-user-token',
      })

      const user2Id = res2.body.user.uid

      expect(user1Id).toBe(user2Id)
    })

    test('should reject invalid token', async () => {
      const res = await request(app).post('/api/v1/auth/login/google').send({
        token: 'invalid-token',
      })

      expect(res.status).toBe(401)
    })
  })

  describe('POST /api/v1/auth/login/apple', () => {
    test('should verify Apple token', async () => {
      const res = await request(app).post('/api/v1/auth/login/apple').send({
        token: 'valid-apple-id-token',
      })

      expect(res.status).toBe(200)
      expect(res.body).toHaveProperty('token')
      expect(res.body).toHaveProperty('user')
    })

    test('should handle Apple private email relay', async () => {
      const res = await request(app).post('/api/v1/auth/login/apple').send({
        token: 'apple-token-with-relay',
        userIdentifier: 'com.apple.private-relay@icloud.com',
      })

      expect(res.status).toBe(200)
    })
  })

  describe('GET /api/v1/auth/me', () => {
    let authToken: string

    beforeEach(async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        email: 'profile@example.com',
        password: 'SecurePassword123!',
        displayName: 'Profile User',
      })
      authToken = res.body.token
    })

    test('should return authenticated user', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${authToken}`)

      expect(res.status).toBe(200)
      expect(res.body).toHaveProperty('uid')
      expect(res.body.email).toBe('profile@example.com')
    })

    test('should reject missing token', async () => {
      const res = await request(app).get('/api/v1/auth/me')

      expect(res.status).toBe(401)
    })

    test('should reject invalid token', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer invalid-token')

      expect(res.status).toBe(401)
    })
  })

  describe('PUT /api/v1/auth/profile', () => {
    let authToken: string

    beforeEach(async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        email: 'update@example.com',
        password: 'SecurePassword123!',
        displayName: 'Original Name',
      })
      authToken = res.body.token
    })

    test('should update user profile', async () => {
      const res = await request(app)
        .put('/api/v1/auth/profile')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          displayName: 'Updated Name',
          photoUrl: 'https://example.com/photo.jpg',
        })

      expect(res.status).toBe(200)
      expect(res.body.displayName).toBe('Updated Name')
    })

    test('should require authentication', async () => {
      const res = await request(app).put('/api/v1/auth/profile').send({
        displayName: 'Updated Name',
      })

      expect(res.status).toBe(401)
    })
  })

  describe('POST /api/v1/auth/change-password', () => {
    let authToken: string

    beforeEach(async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        email: 'password@example.com',
        password: 'OldPassword123!',
        displayName: 'Password User',
      })
      authToken = res.body.token
    })

    test('should change password successfully', async () => {
      const res = await request(app)
        .post('/api/v1/auth/change-password')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          currentPassword: 'OldPassword123!',
          newPassword: 'NewPassword123!',
        })

      expect(res.status).toBe(200)
    })

    test('should reject incorrect current password', async () => {
      const res = await request(app)
        .post('/api/v1/auth/change-password')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          currentPassword: 'WrongPassword',
          newPassword: 'NewPassword123!',
        })

      expect(res.status).toBe(401)
    })

    test('should reject weak new password', async () => {
      const res = await request(app)
        .post('/api/v1/auth/change-password')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          currentPassword: 'OldPassword123!',
          newPassword: 'weak',
        })

      expect(res.status).toBe(400)
    })
  })

  describe('POST /api/v1/auth/reset-password', () => {
    beforeEach(async () => {
      await request(app).post('/api/v1/auth/register').send({
        email: 'reset@example.com',
        password: 'SecurePassword123!',
        displayName: 'Reset User',
      })
    })

    test('should send password reset email', async () => {
      const res = await request(app).post('/api/v1/auth/reset-password').send({
        email: 'reset@example.com',
      })

      expect(res.status).toBe(200)
      expect(res.body.message).toContain('email')
    })

    test('should handle non-existent email gracefully', async () => {
      const res = await request(app).post('/api/v1/auth/reset-password').send({
        email: 'nonexistent@example.com',
      })

      // Should return 200 to prevent user enumeration
      expect(res.status).toBe(200)
    })
  })

  describe('POST /api/v1/auth/logout', () => {
    let authToken: string

    beforeEach(async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        email: 'logout@example.com',
        password: 'SecurePassword123!',
        displayName: 'Logout User',
      })
      authToken = res.body.token
    })

    test('should invalidate token', async () => {
      const res = await request(app)
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${authToken}`)

      expect(res.status).toBe(200)

      // Token should no longer be valid
      const checkRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${authToken}`)

      expect(checkRes.status).toBe(401)
    })
  })

  describe('API Key Management', () => {
    let authToken: string

    beforeEach(async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        email: 'apikey@example.com',
        password: 'SecurePassword123!',
        displayName: 'API Key User',
      })
      authToken = res.body.token
    })

    test('should create API key', async () => {
      const res = await request(app)
        .post('/api/v1/auth/api-keys')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'My API Key',
          permissions: ['read', 'write'],
        })

      expect(res.status).toBe(201)
      expect(res.body).toHaveProperty('key')
      expect(res.body.key.length).toBe(32)
    })

    test('should list API keys', async () => {
      await request(app)
        .post('/api/v1/auth/api-keys')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'Key 1',
          permissions: ['read'],
        })

      const res = await request(app)
        .get('/api/v1/auth/api-keys')
        .set('Authorization', `Bearer ${authToken}`)

      expect(res.status).toBe(200)
      expect(res.body).toHaveLength(1)
    })

    test('should revoke API key', async () => {
      const createRes = await request(app)
        .post('/api/v1/auth/api-keys')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'Revoke Me',
          permissions: ['read'],
        })

      const keyId = createRes.body.id

      const res = await request(app)
        .delete(`/api/v1/auth/api-keys/${keyId}`)
        .set('Authorization', `Bearer ${authToken}`)

      expect(res.status).toBe(200)
    })
  })

  describe('Account Deletion', () => {
    test('should delete account with confirmation', async () => {
      const registerRes = await request(app).post('/api/v1/auth/register').send({
        email: 'delete@example.com',
        password: 'SecurePassword123!',
        displayName: 'Delete User',
      })

      const authToken = registerRes.body.token

      const res = await request(app)
        .delete('/api/v1/auth/account')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          password: 'SecurePassword123!',
          confirmDelete: true,
        })

      expect(res.status).toBe(200)

      // Account should be deleted
      const loginRes = await request(app).post('/api/v1/auth/login').send({
        email: 'delete@example.com',
        password: 'SecurePassword123!',
      })

      expect(loginRes.status).toBe(401)
    })
  })
})
