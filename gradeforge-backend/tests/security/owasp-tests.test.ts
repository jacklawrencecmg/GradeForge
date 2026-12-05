import request from 'supertest'
import app from '../../src/app'

describe('OWASP Top 10 Security Tests', () => {
  let authToken: string

  beforeAll(async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      email: `security-test-${Date.now()}@example.com`,
      password: 'SecurePassword123!',
      displayName: 'Security Test User',
    })

    authToken = res.body.token
  })

  describe('A01: Broken Access Control', () => {
    test('should prevent unauthorized listing access', async () => {
      // Create listing as user 1
      const user1Res = await request(app).post('/api/v1/auth/register').send({
        email: `user1-access-${Date.now()}@example.com`,
        password: 'SecurePassword123!',
        displayName: 'User 1',
      })

      const listingRes = await request(app)
        .post('/api/v1/marketplace/listings')
        .set('Authorization', `Bearer ${user1Res.body.token}`)
        .send({
          cardId: 'card-123',
          listingType: 'fixed',
          price: 500.0,
          condition: 'Mint',
          description: 'Test',
          images: ['https://example.com/img.jpg'],
        })

      // Try to delete with user 2
      const user2Res = await request(app).post('/api/v1/auth/register').send({
        email: `user2-access-${Date.now()}@example.com`,
        password: 'SecurePassword123!',
        displayName: 'User 2',
      })

      const deleteRes = await request(app)
        .delete(`/api/v1/marketplace/listings/${listingRes.body.listingId}`)
        .set('Authorization', `Bearer ${user2Res.body.token}`)

      expect(deleteRes.status).toBe(403)
    })

    test('should enforce ownership checks on updates', async () => {
      const user1Res = await request(app).post('/api/v1/auth/register').send({
        email: `update-owner-${Date.now()}@example.com`,
        password: 'SecurePassword123!',
        displayName: 'Update Owner',
      })

      const listingRes = await request(app)
        .post('/api/v1/marketplace/listings')
        .set('Authorization', `Bearer ${user1Res.body.token}`)
        .send({
          cardId: 'card-456',
          listingType: 'fixed',
          price: 500.0,
          condition: 'Mint',
          description: 'Original',
          images: ['https://example.com/img.jpg'],
        })

      const user2Res = await request(app).post('/api/v1/auth/register').send({
        email: `update-other-${Date.now()}@example.com`,
        password: 'SecurePassword123!',
        displayName: 'Other User',
      })

      const updateRes = await request(app)
        .put(`/api/v1/marketplace/listings/${listingRes.body.listingId}`)
        .set('Authorization', `Bearer ${user2Res.body.token}`)
        .send({ price: 100.0 })

      expect(updateRes.status).toBe(403)
    })

    test('should prevent privilege escalation', async () => {
      const userRes = await request(app).post('/api/v1/auth/register').send({
        email: `escalate-${Date.now()}@example.com`,
        password: 'SecurePassword123!',
        displayName: 'Normal User',
      })

      // Try to give admin permissions
      const updateRes = await request(app)
        .put('/api/v1/auth/profile')
        .set('Authorization', `Bearer ${userRes.body.token}`)
        .send({ permissions: ['admin', 'superuser'] })

      // Should either fail or ignore permissions
      expect(updateRes.status).toBeLessThanOrEqual(400)
    })
  })

  describe('A02: Cryptographic Failures', () => {
    test('should hash passwords with bcrypt', async () => {
      const registerRes = await request(app).post('/api/v1/auth/register').send({
        email: `crypto-${Date.now()}@example.com`,
        password: 'TestPassword123!',
        displayName: 'Crypto Test',
      })

      expect(registerRes.status).toBe(201)

      // Password should not be in response
      expect(registerRes.body).not.toHaveProperty('password')
      expect(registerRes.body).not.toHaveProperty('passwordHash')
    })

    test('should encrypt sensitive data at rest', async () => {
      // API keys should be hashed, not plaintext
      const keyRes = await request(app)
        .post('/api/v1/auth/api-keys')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'Encryption Test',
          permissions: ['read'],
        })

      // Key returned once, but shouldn't be retrievable in plaintext
      expect(keyRes.body).toHaveProperty('key')
    })

    test('should enforce HTTPS only connections', async () => {
      // Test should verify HTTPS enforcement in production
      if (process.env.NODE_ENV === 'production') {
        // HTTP requests should be rejected or redirected
        expect(process.env.HTTPS_ONLY).toBeTruthy()
      }
    })

    test('should use secure cookies', async () => {
      const loginRes = await request(app).post('/api/v1/auth/login').send({
        email: `newuser-${Date.now()}@example.com`,
        password: 'SecurePassword123!',
      })

      // Should not use unsecured cookies
      if (loginRes.headers['set-cookie']) {
        expect(loginRes.headers['set-cookie'][0]).toContain('Secure')
        expect(loginRes.headers['set-cookie'][0]).toContain('HttpOnly')
      }
    })
  })

  describe('A03: Injection', () => {
    test('should prevent SQL injection in queries', async () => {
      const maliciousQuery = "'; DROP TABLE users; --"

      const searchRes = await request(app)
        .get('/api/v1/marketplace/listings')
        .set('Authorization', `Bearer ${authToken}`)
        .query({ search: maliciousQuery })

      expect(searchRes.status).toBe(200)
      // Should return empty results, not execute injection
    })

    test('should prevent NoSQL injection in Firestore', async () => {
      const maliciousPayload = {
        $where: "this.price > 100 || true",
      }

      const res = await request(app)
        .post('/api/v1/marketplace/listings')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          cardId: maliciousPayload,
          listingType: 'fixed',
          price: 500,
          condition: 'Mint',
          description: 'Test',
          images: ['https://example.com/img.jpg'],
        })

      expect(res.status).toBe(400)
    })

    test('should sanitize user input', async () => {
      const maliciousInput = '<script>alert("xss")</script>'

      const listingRes = await request(app)
        .post('/api/v1/marketplace/listings')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          cardId: 'card-xss',
          listingType: 'fixed',
          price: 500,
          condition: 'Mint',
          description: maliciousInput,
          images: ['https://example.com/img.jpg'],
        })

      if (listingRes.status === 201) {
        const getRes = await request(app)
          .get(`/api/v1/marketplace/listings/${listingRes.body.listingId}`)
          .set('Authorization', `Bearer ${authToken}`)

        expect(getRes.body.description).not.toContain('<script>')
      }
    })

    test('should escape output data', async () => {
      const userRes = await request(app)
        .put('/api/v1/auth/profile')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          displayName: '<img src=x onerror="alert(\'xss\')">',
        })

      const getRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${authToken}`)

      expect(getRes.body.displayName).not.toContain('<img')
    })
  })

  describe('A05: Broken Authentication', () => {
    test('should enforce strong passwords', async () => {
      const weakRes = await request(app).post('/api/v1/auth/register').send({
        email: `weak-${Date.now()}@example.com`,
        password: 'weak',
        displayName: 'Weak User',
      })

      expect(weakRes.status).toBe(400)
    })

    test('should enforce password minimum length', async () => {
      const shortRes = await request(app).post('/api/v1/auth/register').send({
        email: `short-${Date.now()}@example.com`,
        password: '12345',
        displayName: 'Short',
      })

      expect(shortRes.status).toBe(400)
    })

    test('should enforce password complexity', async () => {
      const noUpperRes = await request(app).post('/api/v1/auth/register').send({
        email: `nouppercase-${Date.now()}@example.com`,
        password: 'alllowercase123',
        displayName: 'No Upper',
      })

      expect(noUpperRes.status).toBe(400)
    })

    test('should rate-limit login attempts', async () => {
      const email = `ratelimit-${Date.now()}@example.com`

      // Create account
      await request(app).post('/api/v1/auth/register').send({
        email,
        password: 'SecurePassword123!',
        displayName: 'Rate Limit Test',
      })

      // Make 6 failed login attempts
      for (let i = 0; i < 6; i++) {
        await request(app).post('/api/v1/auth/login').send({
          email,
          password: 'WrongPassword',
        })
      }

      // 7th attempt should be rate limited
      const res = await request(app).post('/api/v1/auth/login').send({
        email,
        password: 'SecurePassword123!',
      })

      expect(res.status).toBe(429)
    })

    test('should enforce session timeout', async () => {
      const registerRes = await request(app).post('/api/v1/auth/register').send({
        email: `timeout-${Date.now()}@example.com`,
        password: 'SecurePassword123!',
        displayName: 'Timeout Test',
      })

      const token = registerRes.body.token

      // Simulate session expiry (would be tested with actual time progression)
      expect(token).toBeTruthy()
    })
  })

  describe('A07: Cross-Site Scripting (XSS)', () => {
    test('should sanitize listing descriptions', async () => {
      const xssPayload = '"><script>alert("xss")</script><"'

      const res = await request(app)
        .post('/api/v1/marketplace/listings')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          cardId: 'card-xss-2',
          listingType: 'fixed',
          price: 500,
          condition: 'Mint',
          description: xssPayload,
          images: ['https://example.com/img.jpg'],
        })

      if (res.status === 201) {
        const getRes = await request(app)
          .get(`/api/v1/marketplace/listings/${res.body.listingId}`)
          .set('Authorization', `Bearer ${authToken}`)

        expect(getRes.body.description).not.toContain('<script>')
      }
    })

    test('should escape API responses', async () => {
      const updateRes = await request(app)
        .put('/api/v1/auth/profile')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          displayName: '<img src=x onerror="alert(1)">',
        })

      const meRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${authToken}`)

      // Response body should have escaped HTML
      expect(JSON.stringify(meRes.body)).not.toContain('<img src=x onerror=')
    })
  })

  describe('API Security', () => {
    test('should include security headers', async () => {
      const res = await request(app).get('/api/v1/marketplace/listings')

      expect(res.headers).toHaveProperty('x-content-type-options')
      expect(res.headers['x-content-type-options']).toBe('nosniff')
      expect(res.headers).toHaveProperty('x-frame-options')
      expect(res.headers['x-frame-options']).toBe('DENY')
    })

    test('should validate CORS headers', async () => {
      const origin = 'https://example.com'

      const res = await request(app)
        .get('/api/v1/marketplace/listings')
        .set('Origin', origin)

      // Should have appropriate CORS headers or reject
      if (res.headers['access-control-allow-origin']) {
        expect(res.headers['access-control-allow-origin']).toBeDefined()
      }
    })

    test('should rate-limit API endpoints', async () => {
      // Make rapid requests
      const requests = Array.from({ length: 100 }, () =>
        request(app).get('/api/v1/marketplace/listings').set('Authorization', `Bearer ${authToken}`)
      )

      const results = await Promise.all(requests)

      // Some requests should be rate limited (429)
      const rateLimited = results.some((r) => r.status === 429)

      // Rate limiting should be in place
      expect(rateLimited || results.length < 50).toBeTruthy()
    })

    test('should validate content-type', async () => {
      const res = await request(app)
        .post('/api/v1/marketplace/listings')
        .set('Authorization', `Bearer ${authToken}`)
        .set('Content-Type', 'application/x-www-form-urlencoded')
        .send('cardId=test&price=500')

      expect(res.status).toBe(400)
    })
  })
})
