import * as admin from 'firebase-admin';
import * as crypto from 'crypto';
import axios from 'axios';

/**
 * Webhook System
 * Handles event-driven architecture and webhook delivery
 */

interface WebhookSubscription {
  id: string;
  userId: string;
  url: string;
  events: string[];
  secret: string;
  isActive: boolean;
  createdAt: Date;
  lastTriggered?: Date;
  deliveryAttempts?: number;
}

interface WebhookEvent {
  id: string;
  event: string;
  data: any;
  timestamp: Date;
  userId?: string;
  status: 'pending' | 'delivered' | 'failed';
  deliveryAttempts: number;
  lastAttemptAt?: Date;
  nextRetryAt?: Date;
}

export class WebhookService {
  private db = admin.firestore();
  private maxRetries = 5;
  private retryDelay = [10, 60, 300, 3600, 86400]; // seconds

  /**
   * Supported webhook events
   */
  static EVENTS = {
    'user.created': 'user.created',
    'user.updated': 'user.updated',
    'user.deleted': 'user.deleted',
    'grading.started': 'grading.started',
    'grading.completed': 'grading.completed',
    'grading.failed': 'grading.failed',
    'listing.created': 'listing.created',
    'listing.sold': 'listing.sold',
    'offer.made': 'offer.made',
    'offer.accepted': 'offer.accepted',
    'transaction.completed': 'transaction.completed',
    'transaction.disputed': 'transaction.disputed',
    'review.submitted': 'review.submitted',
    'portfolio.updated': 'portfolio.updated',
    'price.updated': 'price.updated',
  };

  /**
   * Register webhook subscription
   */
  async registerWebhook(
    userId: string,
    url: string,
    events: string[]
  ): Promise<WebhookSubscription> {
    try {
      // Validate URL
      this.validateUrl(url);

      // Validate events
      events.forEach((event) => {
        if (!(event in WebhookService.EVENTS)) {
          throw new Error(`Invalid event: ${event}`);
        }
      });

      const webhookId = this.db.collection('webhooks').doc().id;
      const secret = crypto.randomBytes(32).toString('hex');

      const webhook: WebhookSubscription = {
        id: webhookId,
        userId,
        url,
        events,
        secret,
        isActive: true,
        createdAt: new Date(),
      };

      await this.db.collection('webhooks').doc(webhookId).set(webhook);

      // Test webhook delivery
      await this.testWebhook(webhook);

      return webhook;
    } catch (error: any) {
      throw new Error(`Register webhook failed: ${error.message}`);
    }
  }

  /**
   * Update webhook subscription
   */
  async updateWebhook(
    webhookId: string,
    updates: Partial<WebhookSubscription>
  ): Promise<WebhookSubscription> {
    try {
      const doc = await this.db.collection('webhooks').doc(webhookId).get();

      if (!doc.exists) {
        throw new Error('Webhook not found');
      }

      const webhook = doc.data() as WebhookSubscription;

      // Don't allow updating secret
      delete (updates as any).secret;

      await doc.ref.update(updates);

      return { ...webhook, ...updates };
    } catch (error: any) {
      throw new Error(`Update webhook failed: ${error.message}`);
    }
  }

  /**
   * Delete webhook subscription
   */
  async deleteWebhook(webhookId: string): Promise<void> {
    try {
      await this.db.collection('webhooks').doc(webhookId).delete();
    } catch (error: any) {
      throw new Error(`Delete webhook failed: ${error.message}`);
    }
  }

  /**
   * Get user's webhooks
   */
  async getUserWebhooks(userId: string): Promise<WebhookSubscription[]> {
    try {
      const query = await this.db
        .collection('webhooks')
        .where('userId', '==', userId)
        .get();

      return query.docs.map((doc) => ({
        ...doc.data(),
        createdAt: (doc.data().createdAt as any)?.toDate?.() || new Date(),
        lastTriggered: (doc.data().lastTriggered as any)?.toDate?.(),
      })) as WebhookSubscription[];
    } catch (error: any) {
      throw new Error(`Get webhooks failed: ${error.message}`);
    }
  }

  /**
   * Trigger webhook event
   */
  async triggerEvent(event: string, data: any, userId?: string): Promise<void> {
    try {
      // Find webhooks subscribed to this event
      const query = await this.db
        .collection('webhooks')
        .where('events', 'array-contains', event)
        .where('isActive', '==', true);

      if (userId) {
        query.where('userId', '==', userId);
      }

      const webhooks = await query.get();

      // Create event record
      const eventId = this.db.collection('webhookEvents').doc().id;
      const webhookEvent: WebhookEvent = {
        id: eventId,
        event,
        data,
        timestamp: new Date(),
        userId,
        status: 'pending',
        deliveryAttempts: 0,
      };

      await this.db.collection('webhookEvents').doc(eventId).set(webhookEvent);

      // Queue webhook deliveries
      for (const doc of webhooks.docs) {
        const webhook = doc.data() as WebhookSubscription;
        await this.queueWebhookDelivery(webhook, webhookEvent);
      }
    } catch (error: any) {
      console.error(`Trigger event failed: ${error.message}`);
    }
  }

  /**
   * Queue webhook delivery
   */
  private async queueWebhookDelivery(
    webhook: WebhookSubscription,
    event: WebhookEvent
  ): Promise<void> {
    try {
      // Attempt immediate delivery
      await this.deliverWebhook(webhook, event);
    } catch (error) {
      // Schedule retry
      const nextRetryAt = new Date(Date.now() + this.retryDelay[0] * 1000);
      await this.db.collection('webhookEvents').doc(event.id).update({
        status: 'failed',
        deliveryAttempts: 1,
        lastAttemptAt: new Date(),
        nextRetryAt,
      });
    }
  }

  /**
   * Deliver webhook to URL
   */
  private async deliverWebhook(webhook: WebhookSubscription, event: WebhookEvent): Promise<void> {
    try {
      // Create HMAC signature
      const payload = JSON.stringify({
        id: event.id,
        event: event.event,
        data: event.data,
        timestamp: event.timestamp,
      });

      const signature = crypto
        .createHmac('sha256', webhook.secret)
        .update(payload)
        .digest('hex');

      // Send POST request
      const response = await axios.post(webhook.url, JSON.parse(payload), {
        headers: {
          'Content-Type': 'application/json',
          'X-Gradeforge-Signature': `sha256=${signature}`,
          'X-Gradeforge-Timestamp': event.timestamp.getTime().toString(),
        },
        timeout: 5000,
      });

      if (response.status >= 200 && response.status < 300) {
        // Success
        await this.db.collection('webhookEvents').doc(event.id).update({
          status: 'delivered',
          lastAttemptAt: new Date(),
        });

        // Update webhook last triggered time
        await this.db.collection('webhooks').doc(webhook.id).update({
          lastTriggered: new Date(),
        });
      } else {
        throw new Error(`HTTP ${response.status}`);
      }
    } catch (error: any) {
      throw new Error(`Webhook delivery failed: ${error.message}`);
    }
  }

  /**
   * Retry failed webhook deliveries
   * Should be called by Cloud Scheduler every hour
   */
  async retryFailedWebhooks(): Promise<{ retried: number; succeeded: number }> {
    try {
      let retried = 0;
      let succeeded = 0;

      // Find failed webhook events within retry window
      const query = await this.db
        .collection('webhookEvents')
        .where('status', '==', 'failed')
        .where('deliveryAttempts', '<', this.maxRetries)
        .where('nextRetryAt', '<=', new Date())
        .limit(100)
        .get();

      for (const doc of query.docs) {
        const event = doc.data() as WebhookEvent;

        try {
          // Find webhook
          const webhookQuery = await this.db
            .collection('webhooks')
            .where('events', 'array-contains', event.event)
            .limit(1)
            .get();

          if (!webhookQuery.empty) {
            const webhook = webhookQuery.docs[0].data() as WebhookSubscription;

            // Attempt delivery
            await this.deliverWebhook(webhook, event);
            succeeded++;
          }

          retried++;
        } catch (error) {
          // Schedule next retry
          const nextRetryIndex = Math.min(
            event.deliveryAttempts,
            this.retryDelay.length - 1
          );
          const nextRetryAt = new Date(
            Date.now() + this.retryDelay[nextRetryIndex] * 1000
          );

          await doc.ref.update({
            deliveryAttempts: event.deliveryAttempts + 1,
            lastAttemptAt: new Date(),
            nextRetryAt,
            status: event.deliveryAttempts + 1 >= this.maxRetries ? 'failed' : 'pending',
          });

          retried++;
        }
      }

      return { retried, succeeded };
    } catch (error: any) {
      console.error(`Retry failed webhooks failed: ${error.message}`);
      return { retried: 0, succeeded: 0 };
    }
  }

  /**
   * Test webhook delivery
   */
  private async testWebhook(webhook: WebhookSubscription): Promise<void> {
    try {
      const testEvent = {
        id: 'test-webhook-' + Date.now(),
        event: 'test.webhook',
        data: { message: 'This is a test webhook delivery' },
        timestamp: new Date(),
      };

      await this.deliverWebhook(webhook, testEvent as WebhookEvent);
    } catch (error: any) {
      throw new Error(`Webhook test failed: ${error.message}`);
    }
  }

  /**
   * Validate webhook URL
   */
  private validateUrl(url: string): void {
    try {
      const parsed = new URL(url);

      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error('URL must use HTTP or HTTPS');
      }

      if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
        throw new Error('Localhost URLs not allowed');
      }
    } catch (error: any) {
      throw new Error(`Invalid URL: ${error.message}`);
    }
  }
}

export const webhookService = new WebhookService();
