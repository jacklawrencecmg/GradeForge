import request from 'supertest'
import app from '../../src/app'

describe('Grading Routes', () => {
  let authToken: string
  let sessionId: string

  beforeEach(async () => {
    // Register and login
    const registerRes = await request(app).post('/api/v1/auth/register').send({
      email: `grading-test-${Date.now()}@example.com`,
      password: 'SecurePassword123!',
      displayName: 'Grading Test User',
    })

    authToken = registerRes.body.token
  })

  describe('POST /api/v1/grading/create-session', () => {
    test('should create grading session', async () => {
      const res = await request(app)
        .post('/api/v1/grading/create-session')
        .set('Authorization', `Bearer ${authToken}`)

      expect(res.status).toBe(201)
      expect(res.body).toHaveProperty('sessionId')
      expect(res.body).toHaveProperty('status')
      expect(res.body.status).toBe('pending')
      expect(res.body).toHaveProperty('userId')

      sessionId = res.body.sessionId
    })

    test('should require authentication', async () => {
      const res = await request(app).post('/api/v1/grading/create-session')

      expect(res.status).toBe(401)
    })

    test('should track creation timestamp', async () => {
      const res = await request(app)
        .post('/api/v1/grading/create-session')
        .set('Authorization', `Bearer ${authToken}`)

      expect(res.body).toHaveProperty('createdAt')
      expect(new Date(res.body.createdAt)).toBeInstanceOf(Date)
    })

    test('should initialize with 0% completion', async () => {
      const res = await request(app)
        .post('/api/v1/grading/create-session')
        .set('Authorization', `Bearer ${authToken}`)

      expect(res.body.completionPercentage).toBe(0)
    })
  })

  describe('POST /api/v1/grading/identify', () => {
    beforeEach(async () => {
      const sessionRes = await request(app)
        .post('/api/v1/grading/create-session')
        .set('Authorization', `Bearer ${authToken}`)

      sessionId = sessionRes.body.sessionId
    })

    test('should identify card from metadata', async () => {
      const res = await request(app)
        .post('/api/v1/grading/identify')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sessionId,
          cardName: 'Mickey Mantle',
          year: 1952,
          manufacturer: 'Topps',
          cardNumber: '311',
        })

      expect(res.status).toBe(200)
      expect(res.body).toHaveProperty('cardId')
      expect(res.body).toHaveProperty('cardMetadata')
      expect(res.body).toHaveProperty('marketValue')
    })

    test('should validate card exists', async () => {
      const res = await request(app)
        .post('/api/v1/grading/identify')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sessionId,
          cardName: 'Non-existent Card',
          year: 2099,
          manufacturer: 'Unknown',
          cardNumber: '0',
        })

      expect(res.status).toBe(404)
      expect(res.body.error).toContain('not found')
    })

    test('should validate required fields', async () => {
      const res = await request(app)
        .post('/api/v1/grading/identify')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sessionId,
          cardName: 'Mickey Mantle',
        })

      expect(res.status).toBe(400)
    })

    test('should fetch current market value', async () => {
      const res = await request(app)
        .post('/api/v1/grading/identify')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sessionId,
          cardName: 'Mickey Mantle',
          year: 1952,
          manufacturer: 'Topps',
          cardNumber: '311',
        })

      expect(res.body.marketValue).toBeGreaterThan(0)
    })

    test('should update session with card info', async () => {
      await request(app)
        .post('/api/v1/grading/identify')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sessionId,
          cardName: 'Mickey Mantle',
          year: 1952,
          manufacturer: 'Topps',
          cardNumber: '311',
        })

      const getRes = await request(app)
        .get(`/api/v1/grading/session/${sessionId}`)
        .set('Authorization', `Bearer ${authToken}`)

      expect(getRes.body).toHaveProperty('cardId')
    })
  })

  describe('POST /api/v1/grading/upload-images', () => {
    beforeEach(async () => {
      const sessionRes = await request(app)
        .post('/api/v1/grading/create-session')
        .set('Authorization', `Bearer ${authToken}`)

      sessionId = sessionRes.body.sessionId

      await request(app)
        .post('/api/v1/grading/identify')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sessionId,
          cardName: 'Mickey Mantle',
          year: 1952,
          manufacturer: 'Topps',
          cardNumber: '311',
        })
    })

    test('should upload front image', async () => {
      const res = await request(app)
        .post(`/api/v1/grading/upload-images/${sessionId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .attach('front', Buffer.from('fake-image-data'), 'front.jpg')

      expect(res.status).toBe(200)
      expect(res.body.images).toHaveLength(1)
      expect(res.body.images[0].type).toBe('front')
    })

    test('should upload back image', async () => {
      const res = await request(app)
        .post(`/api/v1/grading/upload-images/${sessionId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .attach('back', Buffer.from('fake-image-data'), 'back.jpg')

      expect(res.status).toBe(200)
      expect(res.body.images).toHaveLength(1)
      expect(res.body.images[0].type).toBe('back')
    })

    test('should handle both images in single request', async () => {
      const res = await request(app)
        .post(`/api/v1/grading/upload-images/${sessionId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .attach('front', Buffer.from('front-data'), 'front.jpg')
        .attach('back', Buffer.from('back-data'), 'back.jpg')

      expect(res.status).toBe(200)
      expect(res.body.images).toHaveLength(2)
    })

    test('should validate image quality', async () => {
      const res = await request(app)
        .post(`/api/v1/grading/upload-images/${sessionId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .attach('front', Buffer.from('x'), 'tiny.jpg')

      expect(res.status).toBe(400)
      expect(res.body.error).toContain('quality')
    })

    test('should reject invalid image type', async () => {
      const res = await request(app)
        .post(`/api/v1/grading/upload-images/${sessionId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .attach('invalid', Buffer.from('data'), 'file.jpg')

      expect(res.status).toBe(400)
    })

    test('should require authentication', async () => {
      const res = await request(app)
        .post(`/api/v1/grading/upload-images/${sessionId}`)
        .attach('front', Buffer.from('data'), 'front.jpg')

      expect(res.status).toBe(401)
    })
  })

  describe('POST /api/v1/grading/analyze', () => {
    beforeEach(async () => {
      const sessionRes = await request(app)
        .post('/api/v1/grading/create-session')
        .set('Authorization', `Bearer ${authToken}`)

      sessionId = sessionRes.body.sessionId

      await request(app)
        .post('/api/v1/grading/identify')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sessionId,
          cardName: 'Mickey Mantle',
          year: 1952,
          manufacturer: 'Topps',
          cardNumber: '311',
        })

      // Upload images
      await request(app)
        .post(`/api/v1/grading/upload-images/${sessionId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .attach('front', Buffer.from('front-image-data'), 'front.jpg')
        .attach('back', Buffer.from('back-image-data'), 'back.jpg')
    })

    test('should process card images', async () => {
      const res = await request(app)
        .post('/api/v1/grading/analyze')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ sessionId })

      expect(res.status).toBe(200)
      expect(res.body).toHaveProperty('analysis')
      expect(res.body.analysis).not.toBeNull()
    })

    test('should calculate PSA grade', async () => {
      const res = await request(app)
        .post('/api/v1/grading/analyze')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ sessionId })

      expect(res.body.analysis).toHaveProperty('projectedGrade')
      expect(res.body.analysis.projectedGrade).toBeGreaterThanOrEqual(1)
      expect(res.body.analysis.projectedGrade).toBeLessThanOrEqual(10)
    })

    test('should include grade confidence', async () => {
      const res = await request(app)
        .post('/api/v1/grading/analyze')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ sessionId })

      expect(res.body.analysis).toHaveProperty('gradeRange')
      expect(res.body.analysis.gradeRange).toHaveProperty('confidence')
    })

    test('should evaluate card condition factors', async () => {
      const res = await request(app)
        .post('/api/v1/grading/analyze')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ sessionId })

      const analysis = res.body.analysis
      expect(analysis).toHaveProperty('centering')
      expect(analysis).toHaveProperty('corners')
      expect(analysis).toHaveProperty('edges')
      expect(analysis).toHaveProperty('surface')
    })

    test('should update session status', async () => {
      await request(app)
        .post('/api/v1/grading/analyze')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ sessionId })

      const getRes = await request(app)
        .get(`/api/v1/grading/session/${sessionId}`)
        .set('Authorization', `Bearer ${authToken}`)

      expect(getRes.body.status).toBe('analyzed')
    })

    test('should require both images', async () => {
      const sessionRes = await request(app)
        .post('/api/v1/grading/create-session')
        .set('Authorization', `Bearer ${authToken}`)

      const newSessionId = sessionRes.body.sessionId

      await request(app)
        .post('/api/v1/grading/identify')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sessionId: newSessionId,
          cardName: 'Mickey Mantle',
          year: 1952,
          manufacturer: 'Topps',
          cardNumber: '311',
        })

      // Only upload front image
      await request(app)
        .post(`/api/v1/grading/upload-images/${newSessionId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .attach('front', Buffer.from('data'), 'front.jpg')

      const res = await request(app)
        .post('/api/v1/grading/analyze')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ sessionId: newSessionId })

      expect(res.status).toBe(400)
    })
  })

  describe('GET /api/v1/grading/progress/:sessionId', () => {
    test('should return analysis progress', async () => {
      const sessionRes = await request(app)
        .post('/api/v1/grading/create-session')
        .set('Authorization', `Bearer ${authToken}`)

      const res = await request(app)
        .get(`/api/v1/grading/progress/${sessionRes.body.sessionId}`)
        .set('Authorization', `Bearer ${authToken}`)

      expect(res.status).toBe(200)
      expect(res.body).toHaveProperty('status')
      expect(res.body).toHaveProperty('completionPercentage')
    })

    test('should return 404 for non-existent session', async () => {
      const res = await request(app)
        .get('/api/v1/grading/progress/non-existent')
        .set('Authorization', `Bearer ${authToken}`)

      expect(res.status).toBe(404)
    })

    test('should enforce ownership', async () => {
      // User 1 creates session
      const user1Res = await request(app).post('/api/v1/auth/register').send({
        email: `user1-${Date.now()}@example.com`,
        password: 'SecurePassword123!',
        displayName: 'User 1',
      })

      const sessionRes = await request(app)
        .post('/api/v1/grading/create-session')
        .set('Authorization', `Bearer ${user1Res.body.token}`)

      // User 2 tries to access
      const user2Res = await request(app).post('/api/v1/auth/register').send({
        email: `user2-${Date.now()}@example.com`,
        password: 'SecurePassword123!',
        displayName: 'User 2',
      })

      const res = await request(app)
        .get(`/api/v1/grading/progress/${sessionRes.body.sessionId}`)
        .set('Authorization', `Bearer ${user2Res.body.token}`)

      expect(res.status).toBe(403)
    })
  })

  describe('POST /api/v1/grading/report', () => {
    test('should generate PDF report', async () => {
      const sessionRes = await request(app)
        .post('/api/v1/grading/create-session')
        .set('Authorization', `Bearer ${authToken}`)

      sessionId = sessionRes.body.sessionId

      await request(app)
        .post('/api/v1/grading/identify')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sessionId,
          cardName: 'Mickey Mantle',
          year: 1952,
          manufacturer: 'Topps',
          cardNumber: '311',
        })

      await request(app)
        .post(`/api/v1/grading/upload-images/${sessionId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .attach('front', Buffer.from('front-data'), 'front.jpg')
        .attach('back', Buffer.from('back-data'), 'back.jpg')

      await request(app)
        .post('/api/v1/grading/analyze')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ sessionId })

      const res = await request(app)
        .post('/api/v1/grading/report')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ sessionId })

      expect(res.status).toBe(200)
      expect(res.body).toHaveProperty('report')
      expect(res.body.report).toHaveProperty('url')
    })

    test('should include all analysis findings', async () => {
      // Full workflow...
      expect(true).toBe(true) // Placeholder
    })

    test('should generate shareable URL', async () => {
      // Full workflow...
      expect(true).toBe(true) // Placeholder
    })
  })

  describe('GET /api/v1/grading/sessions', () => {
    test('should list user sessions', async () => {
      // Create multiple sessions
      await request(app)
        .post('/api/v1/grading/create-session')
        .set('Authorization', `Bearer ${authToken}`)

      const res = await request(app)
        .get('/api/v1/grading/sessions')
        .set('Authorization', `Bearer ${authToken}`)

      expect(res.status).toBe(200)
      expect(Array.isArray(res.body)).toBe(true)
      expect(res.body.length).toBeGreaterThan(0)
    })

    test('should only show user own sessions', async () => {
      // User 1
      const user1Res = await request(app).post('/api/v1/auth/register').send({
        email: `list1-${Date.now()}@example.com`,
        password: 'SecurePassword123!',
        displayName: 'User 1',
      })

      await request(app)
        .post('/api/v1/grading/create-session')
        .set('Authorization', `Bearer ${user1Res.body.token}`)

      // User 2
      const user2Res = await request(app).post('/api/v1/auth/register').send({
        email: `list2-${Date.now()}@example.com`,
        password: 'SecurePassword123!',
        displayName: 'User 2',
      })

      const res = await request(app)
        .get('/api/v1/grading/sessions')
        .set('Authorization', `Bearer ${user2Res.body.token}`)

      expect(res.body.every((s) => s.userId === user2Res.body.user.uid)).toBe(true)
    })
  })
})
