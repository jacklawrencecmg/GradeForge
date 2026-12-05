import { Offer, Transaction, Review, UserReputation } from '../../types/marketplace';

/**
 * Marketplace Offer & Transaction Service
 * Handles negotiations, transactions, and escrow
 */

export class OfferService {
  /**
   * Make an offer on a listing
   */
  static async makeOffer(offer: Partial<Offer>): Promise<Offer> {
    try {
      this.validateOffer(offer);

      const response = await fetch('/api/marketplace/offers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(offer),
      });

      if (!response.ok) {
        throw new Error('Failed to make offer');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Make offer failed: ${error}`);
    }
  }

  /**
   * Accept an offer
   */
  static async acceptOffer(offerId: string): Promise<Offer> {
    try {
      const response = await fetch(`/api/marketplace/offers/${offerId}/accept`, {
        method: 'POST',
      });

      if (!response.ok) {
        throw new Error('Failed to accept offer');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Accept offer failed: ${error}`);
    }
  }

  /**
   * Decline an offer
   */
  static async declineOffer(offerId: string, reason?: string): Promise<Offer> {
    try {
      const response = await fetch(`/api/marketplace/offers/${offerId}/decline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });

      if (!response.ok) {
        throw new Error('Failed to decline offer');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Decline offer failed: ${error}`);
    }
  }

  /**
   * Submit counter offer
   */
  static async counterOffer(
    offerId: string,
    counterAmount: number,
    message?: string
  ): Promise<Offer> {
    try {
      const response = await fetch(`/api/marketplace/offers/${offerId}/counter`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ counterAmount, message }),
      });

      if (!response.ok) {
        throw new Error('Failed to submit counter offer');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Counter offer failed: ${error}`);
    }
  }

  /**
   * Withdraw offer
   */
  static async withdrawOffer(offerId: string): Promise<void> {
    try {
      const response = await fetch(`/api/marketplace/offers/${offerId}/withdraw`, {
        method: 'POST',
      });

      if (!response.ok) {
        throw new Error('Failed to withdraw offer');
      }
    } catch (error) {
      throw new Error(`Withdraw offer failed: ${error}`);
    }
  }

  /**
   * Get offers on user's listings
   */
  static async getReceivedOffers(userId: string): Promise<Offer[]> {
    try {
      const response = await fetch(`/api/marketplace/users/${userId}/offers/received`);

      if (!response.ok) {
        throw new Error('Failed to fetch received offers');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Get received offers failed: ${error}`);
    }
  }

  /**
   * Get offers user has made
   */
  static async getSentOffers(userId: string): Promise<Offer[]> {
    try {
      const response = await fetch(`/api/marketplace/users/${userId}/offers/sent`);

      if (!response.ok) {
        throw new Error('Failed to fetch sent offers');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Get sent offers failed: ${error}`);
    }
  }

  /**
   * Validate offer data
   */
  private static validateOffer(offer: Partial<Offer>): void {
    const errors: string[] = [];

    if (!offer.listingId) errors.push('Listing ID required');
    if (!offer.buyerId) errors.push('Buyer ID required');
    if (!offer.offerAmount && offer.offerType !== 'trade') {
      errors.push('Offer amount required');
    }
    if (offer.offerAmount && offer.offerAmount <= 0) {
      errors.push('Offer amount must be positive');
    }

    if (errors.length > 0) {
      throw new Error(`Validation errors: ${errors.join(', ')}`);
    }
  }

  /**
   * Calculate effective discount percentage
   */
  static calculateDiscount(listingPrice: number, offerAmount: number): number {
    if (listingPrice === 0) return 0;
    return ((listingPrice - offerAmount) / listingPrice) * 100;
  }
}

/**
 * Transaction & Escrow Service
 */
export class TransactionService {
  /**
   * Initiate transaction (from accepted offer or buy now)
   */
  static async initiateTransaction(transaction: Partial<Transaction>): Promise<Transaction> {
    try {
      this.validateTransaction(transaction);

      const response = await fetch('/api/marketplace/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(transaction),
      });

      if (!response.ok) {
        throw new Error('Failed to initiate transaction');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Initiate transaction failed: ${error}`);
    }
  }

  /**
   * Process payment
   */
  static async processPayment(transactionId: string, paymentDetails: any): Promise<Transaction> {
    try {
      const response = await fetch(`/api/marketplace/transactions/${transactionId}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(paymentDetails),
      });

      if (!response.ok) {
        throw new Error('Failed to process payment');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Process payment failed: ${error}`);
    }
  }

  /**
   * Submit shipment details
   */
  static async submitShipment(
    transactionId: string,
    trackingNumber: string,
    carrier: string
  ): Promise<Transaction> {
    try {
      const response = await fetch(`/api/marketplace/transactions/${transactionId}/ship`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackingNumber, carrier, shippedAt: new Date() }),
      });

      if (!response.ok) {
        throw new Error('Failed to submit shipment');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Submit shipment failed: ${error}`);
    }
  }

  /**
   * Confirm receipt
   */
  static async confirmReceipt(transactionId: string): Promise<Transaction> {
    try {
      const response = await fetch(`/api/marketplace/transactions/${transactionId}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deliveredAt: new Date() }),
      });

      if (!response.ok) {
        throw new Error('Failed to confirm receipt');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Confirm receipt failed: ${error}`);
    }
  }

  /**
   * Report issue with delivery
   */
  static async reportIssue(
    transactionId: string,
    reason: string,
    photos?: string[],
    requestedResolution?: 'refund' | 'partial' | 'return'
  ): Promise<Transaction> {
    try {
      const response = await fetch(`/api/marketplace/transactions/${transactionId}/dispute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason,
          photos,
          requestedResolution,
          createdAt: new Date(),
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to report issue');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Report issue failed: ${error}`);
    }
  }

  /**
   * Get user's transactions
   */
  static async getUserTransactions(userId: string): Promise<Transaction[]> {
    try {
      const response = await fetch(`/api/marketplace/users/${userId}/transactions`);

      if (!response.ok) {
        throw new Error('Failed to fetch transactions');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Get user transactions failed: ${error}`);
    }
  }

  /**
   * Get single transaction
   */
  static async getTransaction(transactionId: string): Promise<Transaction> {
    try {
      const response = await fetch(`/api/marketplace/transactions/${transactionId}`);

      if (!response.ok) {
        throw new Error('Failed to fetch transaction');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Get transaction failed: ${error}`);
    }
  }

  /**
   * Validate transaction data
   */
  private static validateTransaction(transaction: Partial<Transaction>): void {
    const errors: string[] = [];

    if (!transaction.listingId) errors.push('Listing ID required');
    if (!transaction.buyerId) errors.push('Buyer ID required');
    if (!transaction.sellerId) errors.push('Seller ID required');
    if (!transaction.totalAmount || transaction.totalAmount <= 0) {
      errors.push('Total amount required and must be positive');
    }
    if (!transaction.paymentMethod) errors.push('Payment method required');
    if (!transaction.shippingAddress) errors.push('Shipping address required');

    if (errors.length > 0) {
      throw new Error(`Validation errors: ${errors.join(', ')}`);
    }
  }

  /**
   * Calculate platform fee
   */
  static calculatePlatformFee(amount: number): number {
    return amount * 0.035; // 3.5% fee
  }

  /**
   * Calculate payment processing fee
   */
  static calculatePaymentFee(amount: number): number {
    return amount * 0.029 + 0.3; // 2.9% + $0.30
  }

  /**
   * Calculate seller payout
   */
  static calculateSellerPayout(saleAmount: number, shippingCost: number): number {
    const totalAmount = saleAmount + shippingCost;
    const platformFee = this.calculatePlatformFee(saleAmount);
    const paymentFee = this.calculatePaymentFee(totalAmount);
    return totalAmount - platformFee - paymentFee;
  }
}

/**
 * Review & Reputation Service
 */
export class ReputationService {
  /**
   * Submit a review
   */
  static async submitReview(
    transactionId: string,
    ratedById: string,
    rating: number,
    text: string,
    tags?: string[]
  ): Promise<Review> {
    try {
      const response = await fetch('/api/marketplace/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transactionId,
          ratedById,
          rating,
          text,
          tags,
          createdAt: new Date(),
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to submit review');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Submit review failed: ${error}`);
    }
  }

  /**
   * Get user reputation
   */
  static async getUserReputation(userId: string): Promise<UserReputation> {
    try {
      const response = await fetch(`/api/marketplace/users/${userId}/reputation`);

      if (!response.ok) {
        throw new Error('Failed to fetch reputation');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Get user reputation failed: ${error}`);
    }
  }

  /**
   * Get user reviews
   */
  static async getUserReviews(userId: string): Promise<Review[]> {
    try {
      const response = await fetch(`/api/marketplace/users/${userId}/reviews`);

      if (!response.ok) {
        throw new Error('Failed to fetch reviews');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Get user reviews failed: ${error}`);
    }
  }

  /**
   * Calculate reputation level
   */
  static calculateReputationLevel(
    score: number
  ): 'new' | 'good' | 'excellent' | 'gold' | 'platinum' {
    if (score >= 95) return 'platinum';
    if (score >= 90) return 'gold';
    if (score >= 80) return 'excellent';
    if (score >= 70) return 'good';
    return 'new';
  }

  /**
   * Get reputation badges
   */
  static getReputableBadges(reputation: UserReputation): string[] {
    const badges: string[] = [];

    if (reputation.averageShippingTime <= 3) badges.push('fast_shipper');
    if (reputation.averageRating >= 4.8) badges.push('high_quality');
    if (reputation.averageResponseTime <= 60) badges.push('responsive');
    if (reputation.completionRate >= 98) badges.push('reliable');
    if (reputation.totalSales >= 100) badges.push('power_seller');

    return badges;
  }
}
