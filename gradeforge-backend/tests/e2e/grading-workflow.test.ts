import request from 'supertest'
import app from '../../src/app'

describe('Complete Grading Workflow E2E', () => {
  let authToken: string
  let userId: string

  beforeAll(async () => {
    // Register user
    const registerRes = await request(app).post('/api/v1/auth/register').send({
      email: `grading-e2e-${Date.now()}@example.com`,
      password: 'SecurePassword123!',
      displayName: 'E2E Test User',
    })

    authToken = registerRes.body.token
    userId = registerRes.body.user.uid
  })

  test('should complete full 5-step grading workflow', async () => {
    // Step 1: Create Grading Session
    const sessionRes = await request(app)
      .post('/api/v1/grading/create-session')
      .set('Authorization', `Bearer ${authToken}`)

    expect(sessionRes.status).toBe(201)
    const sessionId = sessionRes.body.sessionId
    expect(sessionRes.body.status).toBe('pending')
    expect(sessionRes.body.completionPercentage).toBe(0)

    // Step 2: Identify Card
    const identifyRes = await request(app)
      .post('/api/v1/grading/identify')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        sessionId,
        cardName: 'Mickey Mantle',
        year: 1952,
        manufacturer: 'Topps',
        cardNumber: '311',
      })

    expect(identifyRes.status).toBe(200)
    expect(identifyRes.body).toHaveProperty('cardId')
    expect(identifyRes.body).toHaveProperty('marketValue')

    // Step 3: Upload Images
    const uploadRes = await request(app)
      .post(`/api/v1/grading/upload-images/${sessionId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .attach('front', Buffer.from('front-image-data-' + Date.now()), 'front.jpg')
      .attach('back', Buffer.from('back-image-data-' + Date.now()), 'back.jpg')

    expect(uploadRes.status).toBe(200)
    expect(uploadRes.body.images).toHaveLength(2)

    // Step 4: Analyze Card
    const analyzeRes = await request(app)
      .post('/api/v1/grading/analyze')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ sessionId })

    expect(analyzeRes.status).toBe(200)
    expect(analyzeRes.body).toHaveProperty('analysis')
    expect(analyzeRes.body.analysis).toHaveProperty('projectedGrade')
    expect(analyzeRes.body.analysis).toHaveProperty('gradeRange')
    expect(analyzeRes.body.analysis).toHaveProperty('centering')
    expect(analyzeRes.body.analysis).toHaveProperty('corners')
    expect(analyzeRes.body.analysis).toHaveProperty('surface')

    // Verify grade is valid
    const grade = analyzeRes.body.analysis.projectedGrade
    expect(grade).toBeGreaterThanOrEqual(1)
    expect(grade).toBeLessThanOrEqual(10)

    // Step 5: Generate Report
    const reportRes = await request(app)
      .post('/api/v1/grading/report')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ sessionId })

    expect(reportRes.status).toBe(200)
    expect(reportRes.body).toHaveProperty('report')
    expect(reportRes.body.report).toHaveProperty('url')
    expect(reportRes.body.report.url).toMatch(/^https?:\/\//)

    // Verify session is completed
    const getSessionRes = await request(app)
      .get(`/api/v1/grading/session/${sessionId}`)
      .set('Authorization', `Bearer ${authToken}`)

    expect(getSessionRes.status).toBe(200)
    expect(getSessionRes.body.status).toBe('completed')
    expect(getSessionRes.body.completionPercentage).toBe(100)
  })

  test('should handle workflow with different card types', async () => {
    // Test with different card
    const sessionRes = await request(app)
      .post('/api/v1/grading/create-session')
      .set('Authorization', `Bearer ${authToken}`)

    const sessionId = sessionRes.body.sessionId

    const identifyRes = await request(app)
      .post('/api/v1/grading/identify')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        sessionId,
        cardName: 'Babe Ruth',
        year: 1933,
        manufacturer: 'Goudey',
        cardNumber: '53',
      })

    expect(identifyRes.status).toBe(200)

    // Complete remaining steps
    await request(app)
      .post(`/api/v1/grading/upload-images/${sessionId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .attach('front', Buffer.from('data'), 'front.jpg')
      .attach('back', Buffer.from('data'), 'back.jpg')

    const analyzeRes = await request(app)
      .post('/api/v1/grading/analyze')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ sessionId })

    expect(analyzeRes.status).toBe(200)
    expect(analyzeRes.body.analysis).toHaveProperty('projectedGrade')
  })

  test('should maintain session history', async () => {
    // Create multiple sessions
    const session1Res = await request(app)
      .post('/api/v1/grading/create-session')
      .set('Authorization', `Bearer ${authToken}`)

    const session2Res = await request(app)
      .post('/api/v1/grading/create-session')
      .set('Authorization', `Bearer ${authToken}`)

    // List sessions
    const listRes = await request(app)
      .get('/api/v1/grading/sessions')
      .set('Authorization', `Bearer ${authToken}`)

    expect(listRes.status).toBe(200)
    expect(listRes.body.length).toBeGreaterThanOrEqual(2)
  })

  test('should enforce ownership throughout workflow', async () => {
    // Create session with user 1
    const user1Res = await request(app).post('/api/v1/auth/register').send({
      email: `owner-test-1-${Date.now()}@example.com`,
      password: 'SecurePassword123!',
      displayName: 'Owner Test 1',
    })

    const sessionRes = await request(app)
      .post('/api/v1/grading/create-session')
      .set('Authorization', `Bearer ${user1Res.body.token}`)

    // Try to access with user 2
    const user2Res = await request(app).post('/api/v1/auth/register').send({
      email: `owner-test-2-${Date.now()}@example.com`,
      password: 'SecurePassword123!',
      displayName: 'Owner Test 2',
    })

    const getRes = await request(app)
      .get(`/api/v1/grading/session/${sessionRes.body.sessionId}`)
      .set('Authorization', `Bearer ${user2Res.body.token}`)

    expect(getRes.status).toBe(403)
  })

  test('should track timing for each step', async () => {
    const sessionRes = await request(app)
      .post('/api/v1/grading/create-session')
      .set('Authorization', `Bearer ${authToken}`)

    const sessionId = sessionRes.body.sessionId

    // Check timing
    expect(sessionRes.body).toHaveProperty('createdAt')

    // Identify card
    const identifyRes = await request(app)
      .post('/api/v1/grading/identify')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        sessionId,
        cardName: 'Mickey Mantle',
        year: 1952,
        manufacturer: 'Topps',
        cardNumber: '311',
      })

    expect(identifyRes.body).toHaveProperty('identifiedAt')
  })
})
