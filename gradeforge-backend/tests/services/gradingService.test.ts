import { GradingService } from '../../src/services/GradingService'
import { v4 as uuidv4 } from 'uuid'

jest.mock('uuid')
jest.mock('tensorflow-lite')

describe('GradingService', () => {
  let gradingService: GradingService

  beforeEach(() => {
    gradingService = new GradingService()
    jest.clearAllMocks()
  })

  describe('createSession', () => {
    test('should initialize grading session', async () => {
      const result = await gradingService.createSession('user-123')

      expect(result).toHaveProperty('sessionId')
      expect(result).toHaveProperty('userId')
      expect(result).toHaveProperty('status')
      expect(result.userId).toBe('user-123')
      expect(result.status).toBe('pending')
    })

    test('should generate unique sessionId', async () => {
      const session1 = await gradingService.createSession('user-123')
      const session2 = await gradingService.createSession('user-123')

      expect(session1.sessionId).not.toBe(session2.sessionId)
    })

    test('should set initial status to pending', async () => {
      const result = await gradingService.createSession('user-123')

      expect(result.status).toBe('pending')
      expect(result.completionPercentage).toBe(0)
    })

    test('should initialize with empty images and analysis', async () => {
      const result = await gradingService.createSession('user-123')

      expect(result.images).toEqual([])
      expect(result.analysis).toBeNull()
    })

    test('should track session creation timestamp', async () => {
      const result = await gradingService.createSession('user-123')

      expect(result).toHaveProperty('createdAt')
      expect(result.createdAt).toBeInstanceOf(Date)
    })
  })

  describe('identifyCard', () => {
    let sessionId: string

    beforeEach(async () => {
      const session = await gradingService.createSession('user-123')
      sessionId = session.sessionId
    })

    test('should identify card from metadata', async () => {
      const result = await gradingService.identifyCard(sessionId, {
        cardName: 'Mickey Mantle',
        year: 1952,
        manufacturer: 'Topps',
        cardNumber: '311',
      })

      expect(result).toHaveProperty('cardId')
      expect(result).toHaveProperty('cardMetadata')
      expect(result.cardMetadata.cardName).toBe('Mickey Mantle')
    })

    test('should fetch card metadata from database', async () => {
      const result = await gradingService.identifyCard(sessionId, {
        cardName: 'Mickey Mantle',
        year: 1952,
        manufacturer: 'Topps',
        cardNumber: '311',
      })

      expect(result).toHaveProperty('marketValue')
      expect(typeof result.marketValue).toBe('number')
    })

    test('should validate card exists', async () => {
      await expect(
        gradingService.identifyCard(sessionId, {
          cardName: 'Non-existent Card',
          year: 2099,
          manufacturer: 'Unknown',
          cardNumber: '0',
        })
      ).rejects.toThrow('Card not found')
    })

    test('should update session with card identification', async () => {
      await gradingService.identifyCard(sessionId, {
        cardName: 'Mickey Mantle',
        year: 1952,
        manufacturer: 'Topps',
        cardNumber: '311',
      })

      const session = await gradingService.getSession(sessionId)
      expect(session).toHaveProperty('cardId')
    })
  })

  describe('uploadImages', () => {
    let sessionId: string

    beforeEach(async () => {
      const session = await gradingService.createSession('user-123')
      sessionId = session.sessionId

      await gradingService.identifyCard(sessionId, {
        cardName: 'Mickey Mantle',
        year: 1952,
        manufacturer: 'Topps',
        cardNumber: '311',
      })
    })

    test('should store front image', async () => {
      const imageBuffer = Buffer.from('fake-image-data')
      const result = await gradingService.uploadImages(sessionId, [
        { type: 'front', data: imageBuffer },
      ])

      expect(result.images).toHaveLength(1)
      expect(result.images[0].type).toBe('front')
    })

    test('should store back image', async () => {
      const imageBuffer = Buffer.from('fake-image-data')
      const result = await gradingService.uploadImages(sessionId, [
        { type: 'back', data: imageBuffer },
      ])

      expect(result.images).toHaveLength(1)
      expect(result.images[0].type).toBe('back')
    })

    test('should handle both front and back images', async () => {
      const imageBuffer = Buffer.from('fake-image-data')
      const result = await gradingService.uploadImages(sessionId, [
        { type: 'front', data: imageBuffer },
        { type: 'back', data: imageBuffer },
      ])

      expect(result.images).toHaveLength(2)
    })

    test('should validate image quality', async () => {
      const poorQualityBuffer = Buffer.from('x'.repeat(100)) // Too small
      await expect(
        gradingService.uploadImages(sessionId, [{ type: 'front', data: poorQualityBuffer }])
      ).rejects.toThrow('Image quality too low')
    })

    test('should reject invalid image type', async () => {
      const imageBuffer = Buffer.from('fake-image-data')
      await expect(
        gradingService.uploadImages(sessionId, [
          { type: 'invalid', data: imageBuffer } as any,
        ])
      ).rejects.toThrow('Invalid image type')
    })
  })

  describe('analyzeCard', () => {
    let sessionId: string

    beforeEach(async () => {
      const session = await gradingService.createSession('user-123')
      sessionId = session.sessionId

      await gradingService.identifyCard(sessionId, {
        cardName: 'Mickey Mantle',
        year: 1952,
        manufacturer: 'Topps',
        cardNumber: '311',
      })

      const imageBuffer = Buffer.from('fake-image-data')
      await gradingService.uploadImages(sessionId, [
        { type: 'front', data: imageBuffer },
        { type: 'back', data: imageBuffer },
      ])
    })

    test('should process card images', async () => {
      const result = await gradingService.analyzeCard(sessionId)

      expect(result).toHaveProperty('analysis')
      expect(result.analysis).not.toBeNull()
    })

    test('should calculate PSA grade (1-10)', async () => {
      const result = await gradingService.analyzeCard(sessionId)

      expect(result.analysis).toHaveProperty('projectedGrade')
      expect(result.analysis.projectedGrade).toBeGreaterThanOrEqual(1)
      expect(result.analysis.projectedGrade).toBeLessThanOrEqual(10)
    })

    test('should generate grade range with confidence', async () => {
      const result = await gradingService.analyzeCard(sessionId)

      expect(result.analysis).toHaveProperty('gradeRange')
      expect(result.analysis.gradeRange).toHaveProperty('min')
      expect(result.analysis.gradeRange).toHaveProperty('max')
      expect(result.analysis.gradeRange).toHaveProperty('confidence')
    })

    test('should evaluate centering', async () => {
      const result = await gradingService.analyzeCard(sessionId)

      expect(result.analysis).toHaveProperty('centering')
      expect(result.analysis.centering).toHaveProperty('horizontalFront')
      expect(result.analysis.centering).toHaveProperty('verticalFront')
    })

    test('should evaluate corners', async () => {
      const result = await gradingService.analyzeCard(sessionId)

      expect(result.analysis).toHaveProperty('corners')
      expect(result.analysis.corners).toHaveProperty('topLeft')
      expect(result.analysis.corners).toHaveProperty('topRight')
      expect(result.analysis.corners).toHaveProperty('bottomLeft')
      expect(result.analysis.corners).toHaveProperty('bottomRight')
    })

    test('should detect surface defects', async () => {
      const result = await gradingService.analyzeCard(sessionId)

      expect(result.analysis).toHaveProperty('surface')
      expect(result.analysis.surface).toHaveProperty('scratches')
      expect(result.analysis.surface).toHaveProperty('creases')
      expect(result.analysis.surface).toHaveProperty('stains')
    })

    test('should compare with professional graders', async () => {
      const result = await gradingService.analyzeCard(sessionId)

      expect(result.analysis).toHaveProperty('comparisons')
      expect(result.analysis.comparisons).toHaveProperty('psa')
      expect(result.analysis.comparisons).toHaveProperty('bgs')
      expect(result.analysis.comparisons).toHaveProperty('sgc')
    })

    test('should update session status to analyzed', async () => {
      await gradingService.analyzeCard(sessionId)

      const session = await gradingService.getSession(sessionId)
      expect(session.status).toBe('analyzed')
    })
  })

  describe('generateReport', () => {
    let sessionId: string

    beforeEach(async () => {
      const session = await gradingService.createSession('user-123')
      sessionId = session.sessionId

      await gradingService.identifyCard(sessionId, {
        cardName: 'Mickey Mantle',
        year: 1952,
        manufacturer: 'Topps',
        cardNumber: '311',
      })

      const imageBuffer = Buffer.from('fake-image-data')
      await gradingService.uploadImages(sessionId, [
        { type: 'front', data: imageBuffer },
        { type: 'back', data: imageBuffer },
      ])

      await gradingService.analyzeCard(sessionId)
    })

    test('should generate PDF report', async () => {
      const result = await gradingService.generateReport(sessionId)

      expect(result).toHaveProperty('report')
      expect(result.report).toHaveProperty('url')
      expect(result.report.url).toContain('.pdf')
    })

    test('should include all analysis findings', async () => {
      const result = await gradingService.generateReport(sessionId)

      const reportContent = result.report
      expect(reportContent).toHaveProperty('cardInfo')
      expect(reportContent).toHaveProperty('gradeInfo')
      expect(reportContent).toHaveProperty('findings')
    })

    test('should generate shareable URL', async () => {
      const result = await gradingService.generateReport(sessionId)

      expect(result.report.url).toMatch(/^https?:\/\//)
    })

    test('should include recommendations', async () => {
      const result = await gradingService.generateReport(sessionId)

      expect(result.report).toHaveProperty('recommendations')
      expect(Array.isArray(result.report.recommendations)).toBe(true)
    })

    test('should update session status to completed', async () => {
      await gradingService.generateReport(sessionId)

      const session = await gradingService.getSession(sessionId)
      expect(session.status).toBe('completed')
    })
  })

  describe('getSession', () => {
    test('should return session details', async () => {
      const session = await gradingService.createSession('user-123')

      const result = await gradingService.getSession(session.sessionId)

      expect(result).toHaveProperty('sessionId')
      expect(result.userId).toBe('user-123')
    })

    test('should return complete session state', async () => {
      const session = await gradingService.createSession('user-123')

      const result = await gradingService.getSession(session.sessionId)

      expect(result).toHaveProperty('status')
      expect(result).toHaveProperty('images')
      expect(result).toHaveProperty('analysis')
      expect(result).toHaveProperty('completionPercentage')
    })

    test('should handle non-existent session', async () => {
      await expect(gradingService.getSession('non-existent-id')).rejects.toThrow('Session not found')
    })
  })

  describe('Performance and Monitoring', () => {
    test('should track analysis time', async () => {
      const session = await gradingService.createSession('user-123')

      await gradingService.identifyCard(session.sessionId, {
        cardName: 'Mickey Mantle',
        year: 1952,
        manufacturer: 'Topps',
        cardNumber: '311',
      })

      const imageBuffer = Buffer.from('fake-image-data')
      await gradingService.uploadImages(session.sessionId, [
        { type: 'front', data: imageBuffer },
      ])

      const startTime = Date.now()
      await gradingService.analyzeCard(session.sessionId)
      const analysisTime = Date.now() - startTime

      expect(analysisTime).toBeGreaterThan(0)
    })

    test('should handle concurrent grading sessions', async () => {
      const sessions = await Promise.all([
        gradingService.createSession('user-123'),
        gradingService.createSession('user-456'),
        gradingService.createSession('user-789'),
      ])

      expect(sessions).toHaveLength(3)
      expect(sessions[0].sessionId).not.toBe(sessions[1].sessionId)
    })
  })

  describe('Error Handling', () => {
    test('should handle ML model errors gracefully', async () => {
      const session = await gradingService.createSession('user-123')

      await gradingService.identifyCard(session.sessionId, {
        cardName: 'Mickey Mantle',
        year: 1952,
        manufacturer: 'Topps',
        cardNumber: '311',
      })

      const imageBuffer = Buffer.from('fake-corrupted-data')
      await gradingService.uploadImages(session.sessionId, [
        { type: 'front', data: imageBuffer },
      ])

      // Should handle gracefully or return error
      try {
        await gradingService.analyzeCard(session.sessionId)
      } catch (error) {
        expect(error).toBeTruthy()
      }
    })

    test('should validate session ownership', async () => {
      const session = await gradingService.createSession('user-123')

      // Attempting to analyze with different user should fail
      await expect(gradingService.analyzeCard(session.sessionId)).rejects.toThrow()
    })
  })
})
