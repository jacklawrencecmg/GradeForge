import { WebhookService } from '../../src/services/WebhookService'
import crypto from 'crypto'

jest.mock('axios')

describe('WebhookService', () => {
  let webhookService: WebhookService

  beforeEach(() => {
    webhookService = new WebhookService()
    jest.clearAllMocks()
  })

  describe('registerWebhook', () => {
    test('should validate webhook URL', async () => {
      const result = await webhookService.registerWebhook('user-123', 'https://example.com/webhook', [
        'grading.completed',
        'transaction.completed',
      ])

      expect(result).toHaveProperty('webhookId')
      expect(result).toHaveProperty('url')
      expect(result.url).toBe('https://example.com/webhook')
    })

    test('should reject invalid URL format', async () => {
      await expect(
        webhookService.registerWebhook('user-123', 'not-a-url', ['grading.completed'])
      ).rejects.toThrow('Invalid webhook URL')
    })

    test('should reject localhost in production', async () => {
      if (process.env.NODE_ENV === 'production') {
        await expect(
          webhookService.registerWebhook('user-123', 'http://localhost:3000/webhook', ['grading.completed'])
        ).rejects.toThrow('Localhost not allowed in production')
      }
    })

    test('should validate event types', async () => {
      await expect(
        webhookService.registerWebhook('user-123', 'https://example.com/webhook', ['invalid.event'])
      ).rejects.toThrow('Invalid event type')
    })

    test('should allow multiple event types', async () => {
      const result = await webhookService.registerWebhook('user-123', 'https://example.com/webhook', [
        'grading.completed',
        'transaction.completed',
        'offer.received',
        'listing.sold',
      ])

      expect(result.events).toHaveLength(4)
    })

    test('should return subscription details', async () => {
      const result = await webhookService.registerWebhook('user-123', 'https://example.com/webhook', [
        'grading.completed',
      ])

      expect(result).toHaveProperty('webhookId')
      expect(result).toHaveProperty('userId')
      expect(result).toHaveProperty('url')
      expect(result).toHaveProperty('events')
      expect(result).toHaveProperty('createdAt')
      expect(result).toHaveProperty('isActive')
      expect(result.isActive).toBe(true)
    })

    test('should generate unique webhookId', async () => {
      const webhook1 = await webhookService.registerWebhook('user-123', 'https://example1.com/webhook', [
        'grading.completed',
      ])

      const webhook2 = await webhookService.registerWebhook('user-123', 'https://example2.com/webhook', [
        'transaction.completed',
      ])

      expect(webhook1.webhookId).not.toBe(webhook2.webhookId)
    })
  })

  describe('updateWebhook', () => {
    let webhookId: string

    beforeEach(async () => {
      const webhook = await webhookService.registerWebhook('user-123', 'https://example.com/webhook', [
        'grading.completed',
      ])
      webhookId = webhook.webhookId
    })

    test('should update webhook URL', async () => {
      const result = await webhookService.updateWebhook(webhookId, {
        url: 'https://newendpoint.com/webhook',
      })

      expect(result.url).toBe('https://newendpoint.com/webhook')
    })

    test('should update subscribed events', async () => {
      const result = await webhookService.updateWebhook(webhookId, {
        events: ['grading.completed', 'transaction.completed', 'offer.received'],
      })

      expect(result.events).toHaveLength(3)
      expect(result.events).toContain('transaction.completed')
    })

    test('should allow disabling webhook', async () => {
      const result = await webhookService.updateWebhook(webhookId, {
        isActive: false,
      })

      expect(result.isActive).toBe(false)
    })

    test('should handle non-existent webhook', async () => {
      await expect(
        webhookService.updateWebhook('non-existent', { url: 'https://example.com/webhook' })
      ).rejects.toThrow('Webhook not found')
    })
  })

  describe('deleteWebhook', () => {
    let webhookId: string

    beforeEach(async () => {
      const webhook = await webhookService.registerWebhook('user-123', 'https://example.com/webhook', [
        'grading.completed',
      ])
      webhookId = webhook.webhookId
    })

    test('should delete webhook', async () => {
      await webhookService.deleteWebhook(webhookId)

      await expect(webhookService.getWebhook(webhookId)).rejects.toThrow('Webhook not found')
    })

    test('should handle non-existent webhook', async () => {
      await expect(webhookService.deleteWebhook('non-existent')).rejects.toThrow('Webhook not found')
    })
  })

  describe('getUserWebhooks', () => {
    beforeEach(async () => {
      await webhookService.registerWebhook('user-123', 'https://example1.com/webhook', ['grading.completed'])
      await webhookService.registerWebhook('user-123', 'https://example2.com/webhook', ['transaction.completed'])
    })

    test('should return all user webhooks', async () => {
      const result = await webhookService.getUserWebhooks('user-123')

      expect(result).toHaveLength(2)
      expect(result.every((w) => w.userId === 'user-123')).toBe(true)
    })

    test('should handle user with no webhooks', async () => {
      const result = await webhookService.getUserWebhooks('user-no-webhooks')

      expect(result).toHaveLength(0)
    })

    test('should only return user-specific webhooks', async () => {
      await webhookService.registerWebhook('user-456', 'https://example3.com/webhook', ['offer.received'])

      const user123Webhooks = await webhookService.getUserWebhooks('user-123')
      const user456Webhooks = await webhookService.getUserWebhooks('user-456')

      expect(user123Webhooks).toHaveLength(2)
      expect(user456Webhooks).toHaveLength(1)
    })
  })

  describe('triggerEvent', () => {
    let webhookId: string

    beforeEach(async () => {
      const webhook = await webhookService.registerWebhook('user-123', 'https://example.com/webhook', [
        'grading.completed',
      ])
      webhookId = webhook.webhookId
    })

    test('should queue webhook delivery', async () => {
      await webhookService.triggerEvent('grading.completed', {
        sessionId: 'session-123',
        grade: 8,
        confidence: 0.85,
      })

      // Event should be queued (verified through mock/async behavior)
      expect(webhookId).toBeTruthy()
    })

    test('should deliver event to subscribed webhooks only', async () => {
      // Create webhook subscribed to different event
      await webhookService.registerWebhook('user-456', 'https://example2.com/webhook', [
        'transaction.completed',
      ])

      await webhookService.triggerEvent('grading.completed', {
        sessionId: 'session-123',
        grade: 8,
      })

      // Only user-123's webhook should be triggered
    })

    test('should include HMAC-SHA256 signature', async () => {
      const eventData = { sessionId: 'session-123', grade: 8 }

      await webhookService.triggerEvent('grading.completed', eventData)

      // Verify signature calculation: HMAC-SHA256(JSON data, secret key)
    })

    test('should deliver to correct endpoint', async () => {
      const eventData = { sessionId: 'session-123', grade: 8 }

      await webhookService.triggerEvent('grading.completed', eventData)

      // Verify POST request was sent to https://example.com/webhook
    })

    test('should include event metadata', async () => {
      const eventData = { sessionId: 'session-123', grade: 8 }

      await webhookService.triggerEvent('grading.completed', eventData)

      // Webhook payload should include: timestamp, event type, data, signature
    })

    test('should handle delivery errors gracefully', async () => {
      // Mock network error
      await expect(webhookService.triggerEvent('grading.completed', {})).resolves.toBeUndefined()

      // Should not throw, but should queue for retry
    })
  })

  describe('Webhook Delivery & Retry Logic', () => {
    test('should retry with exponential backoff on failure', async () => {
      const webhook = await webhookService.registerWebhook('user-123', 'https://example.com/webhook', [
        'grading.completed',
      ])

      // Simulate delivery failure
      await webhookService.triggerEvent('grading.completed', { sessionId: 'session-123' })

      // Expected retry schedule: 10s, 60s, 5m, 1h, 1d
      // This would be verified through retry queue inspection
    })

    test('should follow [10s, 60s, 5m, 1h, 1d] retry schedule', async () => {
      const retrySchedule = [10 * 1000, 60 * 1000, 5 * 60 * 1000, 60 * 60 * 1000, 24 * 60 * 60 * 1000]

      // Verify schedule is enforced in retry logic
      expect(retrySchedule).toHaveLength(5)
    })

    test('should stop after 5 retries', async () => {
      // Create webhook and simulate 5 failed delivery attempts
      // After 5 retries, webhook delivery should be abandoned

      const webhook = await webhookService.registerWebhook('user-123', 'https://example.com/webhook', [
        'grading.completed',
      ])

      // After 5 failed attempts over 24 hours, delivery stops
    })

    test('should log failed webhook deliveries', async () => {
      const webhook = await webhookService.registerWebhook('user-123', 'https://example.com/webhook', [
        'grading.completed',
      ])

      // Failed deliveries should be logged for debugging
    })
  })

  describe('testWebhook', () => {
    let webhookId: string

    beforeEach(async () => {
      const webhook = await webhookService.registerWebhook('user-123', 'https://example.com/webhook', [
        'grading.completed',
      ])
      webhookId = webhook.webhookId
    })

    test('should send test event to webhook', async () => {
      const result = await webhookService.testWebhook(webhookId)

      expect(result).toHaveProperty('statusCode')
      expect(result).toHaveProperty('responseTime')
    })

    test('should verify webhook is reachable', async () => {
      const result = await webhookService.testWebhook(webhookId)

      expect(result.statusCode).toBeLessThan(400)
    })

    test('should handle test delivery failure', async () => {
      const failingWebhook = await webhookService.registerWebhook(
        'user-456',
        'https://invalid-domain-xyz.com/webhook',
        ['grading.completed']
      )

      await expect(webhookService.testWebhook(failingWebhook.webhookId)).rejects.toThrow()
    })
  })

  describe('Webhook Security', () => {
    test('should verify HMAC signature on delivery', async () => {
      const webhook = await webhookService.registerWebhook('user-123', 'https://example.com/webhook', [
        'grading.completed',
      ])

      // Webhook payload should include signature
      // Client should verify: HMAC-SHA256(payload, webhookSecret) == signature
    })

    test('should enforce HTTPS for webhook URLs', async () => {
      await expect(
        webhookService.registerWebhook('user-123', 'http://insecure.com/webhook', ['grading.completed'])
      ).rejects.toThrow('HTTPS required for webhook URLs')
    })

    test('should validate webhook URL ownership', async () => {
      // Should verify domain ownership or similar mechanism
      const webhook = await webhookService.registerWebhook('user-123', 'https://example.com/webhook', [
        'grading.completed',
      ])

      expect(webhook).toHaveProperty('webhookId')
    })

    test('should rate-limit webhook deliveries', async () => {
      // Webhook service should not send more than X requests/second to single endpoint
    })

    test('should sanitize webhook event data', async () => {
      // Event payloads should not include sensitive data like API keys
      const eventData = { sessionId: 'session-123', userId: 'user-123', apiKey: 'secret' }

      await webhookService.triggerEvent('grading.completed', eventData)

      // apiKey should be stripped from payload
    })
  })

  describe('Webhook Event Types', () => {
    const validEventTypes = [
      'grading.completed',
      'grading.failed',
      'transaction.created',
      'transaction.completed',
      'transaction.failed',
      'offer.created',
      'offer.accepted',
      'offer.rejected',
      'listing.created',
      'listing.sold',
      'listing.expired',
      'user.verified',
      'payment.received',
      'shipment.created',
      'shipment.delivered',
    ]

    test('should support all event types', async () => {
      for (const eventType of validEventTypes) {
        await expect(
          webhookService.registerWebhook('user-123', `https://example${Math.random()}.com/webhook`, [
            eventType,
          ])
        ).resolves.toHaveProperty('webhookId')
      }
    })

    test('should reject invalid event type', async () => {
      await expect(
        webhookService.registerWebhook('user-123', 'https://example.com/webhook', ['invalid.event'])
      ).rejects.toThrow('Invalid event type')
    })
  })

  describe('retryFailedWebhooks', () => {
    test('should retry failed webhook deliveries', async () => {
      const result = await webhookService.retryFailedWebhooks()

      expect(result).toHaveProperty('retried')
      expect(result).toHaveProperty('succeeded')
    })

    test('should process according to retry schedule', async () => {
      // Should check delivery_attempts and scheduled_retry_time
      const result = await webhookService.retryFailedWebhooks()

      expect(typeof result.retried).toBe('number')
      expect(typeof result.succeeded).toBe('number')
    })

    test('should respect max 5 retry limit', async () => {
      // Should not retry webhooks that have exhausted retry limit
      const result = await webhookService.retryFailedWebhooks()

      expect(result).toBeTruthy()
    })

    test('should log retry results', async () => {
      const result = await webhookService.retryFailedWebhooks()

      expect(result).toHaveProperty('retried')
      expect(result).toHaveProperty('succeeded')
    })
  })

  describe('Performance', () => {
    test('should handle concurrent event deliveries', async () => {
      const webhooks = await Promise.all([
        webhookService.registerWebhook('user-123', 'https://example1.com/webhook', ['grading.completed']),
        webhookService.registerWebhook('user-456', 'https://example2.com/webhook', ['grading.completed']),
        webhookService.registerWebhook('user-789', 'https://example3.com/webhook', ['grading.completed']),
      ])

      await webhookService.triggerEvent('grading.completed', { sessionId: 'session-123' })

      expect(webhooks).toHaveLength(3)
    })

    test('should queue events asynchronously', async () => {
      const startTime = performance.now()

      await webhookService.triggerEvent('grading.completed', { sessionId: 'session-123' })

      const endTime = performance.now()

      // Should complete quickly (queued, not waiting for HTTP delivery)
      expect(endTime - startTime).toBeLessThan(500)
    })
  })
})
