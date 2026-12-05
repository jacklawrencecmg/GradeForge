import { Listing, SearchFilters, MarketplaceListItem } from '../../types/marketplace';

/**
 * Marketplace Listing Service
 * Handles all listing operations
 */

export class ListingService {
  /**
   * Create new listing
   */
  static async createListing(listing: Partial<Listing>): Promise<Listing> {
    try {
      // Validate listing data
      this.validateListing(listing);

      // Call backend API
      const response = await fetch('/api/marketplace/listings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(listing),
      });

      if (!response.ok) {
        throw new Error('Failed to create listing');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Create listing failed: ${error}`);
    }
  }

  /**
   * Update existing listing
   */
  static async updateListing(id: string, updates: Partial<Listing>): Promise<Listing> {
    try {
      const response = await fetch(`/api/marketplace/listings/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });

      if (!response.ok) {
        throw new Error('Failed to update listing');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Update listing failed: ${error}`);
    }
  }

  /**
   * Delete listing
   */
  static async deleteListing(id: string): Promise<void> {
    try {
      const response = await fetch(`/api/marketplace/listings/${id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to delete listing');
      }
    } catch (error) {
      throw new Error(`Delete listing failed: ${error}`);
    }
  }

  /**
   * Get single listing details
   */
  static async getListing(id: string): Promise<Listing> {
    try {
      const response = await fetch(`/api/marketplace/listings/${id}`);

      if (!response.ok) {
        throw new Error('Failed to fetch listing');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Get listing failed: ${error}`);
    }
  }

  /**
   * Search listings with filters
   */
  static async searchListings(
    filters: SearchFilters,
    limit: number = 20,
    offset: number = 0
  ): Promise<{ items: MarketplaceListItem[]; total: number }> {
    try {
      const queryParams = new URLSearchParams();

      // Add filters
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          queryParams.append(key, String(value));
        }
      });

      queryParams.append('limit', String(limit));
      queryParams.append('offset', String(offset));

      const response = await fetch(`/api/marketplace/listings/search?${queryParams.toString()}`);

      if (!response.ok) {
        throw new Error('Failed to search listings');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Search listings failed: ${error}`);
    }
  }

  /**
   * Get user's listings
   */
  static async getUserListings(
    userId: string,
    status?: 'active' | 'sold' | 'expired' | 'all'
  ): Promise<Listing[]> {
    try {
      const query = status && status !== 'all' ? `?status=${status}` : '';
      const response = await fetch(`/api/marketplace/users/${userId}/listings${query}`);

      if (!response.ok) {
        throw new Error('Failed to fetch user listings');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Get user listings failed: ${error}`);
    }
  }

  /**
   * Get trending listings
   */
  static async getTrendingListings(limit: number = 10): Promise<Listing[]> {
    try {
      const response = await fetch(`/api/marketplace/listings/trending?limit=${limit}`);

      if (!response.ok) {
        throw new Error('Failed to fetch trending listings');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Get trending listings failed: ${error}`);
    }
  }

  /**
   * Get recommended listings based on collection
   */
  static async getRecommendedListings(userId: string, limit: number = 10): Promise<Listing[]> {
    try {
      const response = await fetch(`/api/marketplace/recommendations/${userId}?limit=${limit}`);

      if (!response.ok) {
        throw new Error('Failed to fetch recommendations');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Get recommendations failed: ${error}`);
    }
  }

  /**
   * Save listing to watchlist
   */
  static async saveListing(userId: string, listingId: string, priceAlert?: number): Promise<void> {
    try {
      const response = await fetch(`/api/marketplace/users/${userId}/saved`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listingId, priceAlert }),
      });

      if (!response.ok) {
        throw new Error('Failed to save listing');
      }
    } catch (error) {
      throw new Error(`Save listing failed: ${error}`);
    }
  }

  /**
   * Remove from watchlist
   */
  static async removeSavedListing(userId: string, listingId: string): Promise<void> {
    try {
      const response = await fetch(`/api/marketplace/users/${userId}/saved/${listingId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to remove saved listing');
      }
    } catch (error) {
      throw new Error(`Remove saved listing failed: ${error}`);
    }
  }

  /**
   * Get user's saved listings
   */
  static async getSavedListings(userId: string): Promise<Listing[]> {
    try {
      const response = await fetch(`/api/marketplace/users/${userId}/saved`);

      if (!response.ok) {
        throw new Error('Failed to fetch saved listings');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Get saved listings failed: ${error}`);
    }
  }

  /**
   * Validate listing data
   */
  private static validateListing(listing: Partial<Listing>): void {
    const errors: string[] = [];

    if (!listing.cardId) errors.push('Card ID required');
    if (!listing.listingType) errors.push('Listing type required');
    if (!listing.price && listing.listingType === 'fixed') {
      errors.push('Price required for fixed price listings');
    }
    if (!listing.startingBid && listing.listingType === 'auction') {
      errors.push('Starting bid required for auctions');
    }
    if (!listing.shippingCost) errors.push('Shipping cost required');
    if (!listing.description) errors.push('Description required');

    if (errors.length > 0) {
      throw new Error(`Validation errors: ${errors.join(', ')}`);
    }
  }

  /**
   * Calculate listing fee
   */
  static calculateFee(price: number, listingType: 'fixed' | 'auction' | 'trade' | 'offers'): number {
    if (listingType === 'trade') return 0; // No fee for trades
    return price * 0.035; // 3.5% fee
  }

  /**
   * Calculate estimated earnings
   */
  static calculateEstimatedEarnings(
    price: number,
    shippingCost: number,
    listingType: string
  ): number {
    const fee = this.calculateFee(price, listingType as any);
    const paymentFee = (price + shippingCost) * 0.029 + 0.3; // 2.9% + $0.30
    return price - fee - paymentFee;
  }

  /**
   * Format listing for display
   */
  static formatListingForDisplay(listing: Listing): MarketplaceListItem {
    return {
      id: listing.id,
      title: `${listing.id}`, // Would normally be card name + details
      image: listing.images[0] || '',
      price: listing.price,
      listingType: listing.listingType,
      status: listing.status,
      sellerRating: listing.sellerRating,
      sellerReputation: listing.sellerReputation,
      timeLeft: this.calculateTimeLeft(listing.expiresAt),
      bidCount: listing.bidCount,
    };
  }

  /**
   * Calculate time left for auction
   */
  private static calculateTimeLeft(expiresAt: Date): string {
    const now = new Date();
    const msLeft = new Date(expiresAt).getTime() - now.getTime();

    if (msLeft < 0) return 'Ended';

    const daysLeft = Math.floor(msLeft / (1000 * 60 * 60 * 24));
    const hoursLeft = Math.floor((msLeft % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutesLeft = Math.floor((msLeft % (1000 * 60 * 60)) / (1000 * 60));

    if (daysLeft > 0) return `${daysLeft}d left`;
    if (hoursLeft > 0) return `${hoursLeft}h left`;
    return `${minutesLeft}m left`;
  }
}
