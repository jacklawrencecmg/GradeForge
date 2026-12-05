/**
 * Marketplace TypeScript Types and Interfaces
 * Complete data models for P2P trading platform
 */

// ============ LISTING TYPES ============

export interface Address {
  street: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
}

export interface Listing {
  id: string;
  userId: string;
  cardId: string;
  listingType: 'fixed' | 'auction' | 'trade' | 'offers';

  // Pricing
  price: number;
  startingBid?: number;
  reservePrice?: number;
  currentBid?: number;
  bidCount?: number;

  // Trade Details
  tradeFor?: string[]; // List of card names/descriptions they want
  desiredValue?: number;
  additionalPayment?: number;

  // Card & Condition
  condition: string;
  description: string;
  images: string[];
  rarity: string;
  authentication?: string;
  gradeNotes?: string;

  // Shipping
  shippingMethod: string;
  shippingCost: number;
  estimatedDelivery: Date;
  returnsAccepted: boolean;

  // Status & Dates
  status: 'active' | 'sold' | 'expired' | 'cancelled' | 'pending';
  createdAt: Date;
  expiresAt: Date;
  soldAt?: Date;

  // Engagement Stats
  views: number;
  saves: number;
  offers: number;
  rating?: number;

  // Seller Info
  sellerRating: number;
  sellerReputation: 'new' | 'good' | 'excellent' | 'gold';
  responsivenessDays: number;
}

// ============ OFFER TYPES ============

export interface Offer {
  id: string;
  listingId: string;
  buyerId: string;
  sellerId: string;

  offerType: 'purchase' | 'trade' | 'counter' | 'auto_accept';
  offerAmount: number;
  offerMessage: string;

  // Trade Details
  tradeCardId?: string;
  additionalPayment?: number;

  // Status
  status: 'pending' | 'accepted' | 'declined' | 'expired' | 'withdrawn' | 'countered';
  createdAt: Date;
  expiresAt: Date;
  respondedAt?: Date;
  respondedBy?: string; // user ID who responded

  // Negotiation
  counterOffers: Offer[];
  negotiationRound: number;
}

// ============ TRANSACTION TYPES ============

export interface Transaction {
  id: string;
  listingId: string;
  buyerId: string;
  sellerId: string;

  // Financial
  cardPrice: number;
  shippingCost: number;
  taxes: number;
  totalAmount: number;
  finalAmount: number; // After discounts

  // Payment
  paymentMethod: 'credit_card' | 'debit_card' | 'ach' | 'digital_wallet';
  paymentId: string;
  paymentStatus: 'pending' | 'completed' | 'failed' | 'refunded';

  // Escrow
  escrowId: string;
  escrowStatus: 'held' | 'released' | 'disputed' | 'refunded';
  escrowHeldAt: Date;
  escrowReleasedAt?: Date;

  // Shipping
  shippingAddress: Address;
  trackingNumber?: string;
  carrier?: string; // 'usps' | 'ups' | 'fedex'
  estimatedDelivery?: Date;
  deliveredAt?: Date;
  shippedAt?: Date;

  // Ratings & Reviews
  buyerRating?: number; // 1-5
  sellerRating?: number; // 1-5
  buyerReview?: string;
  sellerReview?: string;
  ratedAt?: Date;

  // Disputes
  disputeId?: string;
  disputeReason?: string;
  disputeStatus?: 'open' | 'resolved' | 'closed';

  // Status
  status: 'pending' | 'completed' | 'failed' | 'refunded' | 'disputed';
  createdAt: Date;
  completedAt?: Date;
}

// ============ REPUTATION TYPES ============

export interface UserReputation {
  userId: string;

  // Seller Metrics
  totalSales: number;
  salesCompleted: number;
  completionRate: number; // 0-100
  averageRating: number; // 1-5
  averageResponseTime: number; // minutes
  averageShippingTime: number; // days

  // Buyer Metrics
  totalPurchases: number;
  purchasesCompleted: number;
  paymentOnTimeRate: number; // 0-100

  // Reputation
  reputationScore: number; // 0-100
  reputationLevel: 'new' | 'good' | 'excellent' | 'gold' | 'platinum';
  badges: string[]; // 'fast_shipper', 'high_quality', 'responsive'

  // History
  positiveReviewCount: number;
  neutralReviewCount: number;
  negativeReviewCount: number;
  disputes: number;
  disputeResolutions: number;

  // Dates
  createdAt: Date;
  updatedAt: Date;
  memberSinceDate: Date;
}

export interface Review {
  id: string;
  transactionId: string;
  ratedById: string; // seller or buyer ID
  rating: number; // 1-5
  title?: string;
  text: string;
  tags?: string[]; // 'accurate', 'fast', 'professional', 'issue'
  createdAt: Date;
}

// ============ MARKETPLACE SEARCH TYPES ============

export interface SearchFilters {
  // Card Info
  playerName?: string;
  manufacturer?: string;
  yearFrom?: number;
  yearTo?: number;
  gradeFrom?: number;
  gradeTo?: number;

  // Listing
  listingType?: 'fixed' | 'auction' | 'trade' | 'offers';

  // Price
  priceFrom?: number;
  priceTo?: number;

  // Seller
  minRating?: number;
  reputationLevel?: string;
  verifiedOnly?: boolean;

  // Location
  location?: string;
  shippingFrom?: string;

  // Sort
  sortBy?: 'newest' | 'price_low' | 'price_high' | 'rating' | 'ending_soon';
  sortOrder?: 'asc' | 'desc';
}

export interface MarketplaceListItem {
  id: string;
  title: string;
  image: string;
  price: number;
  listingType: 'fixed' | 'auction' | 'trade' | 'offers';
  status: string;
  sellerRating: number;
  sellerReputation: string;
  timeLeft?: string; // For auctions
  bidCount?: number;
  savedByUser?: boolean;
}

// ============ MARKETPLACE ANALYTICS TYPES ============

export interface MarketplaceAnalytics {
  // Activity
  totalListings: number;
  activeSales: number;
  dailyTransactions: number;
  monthlyVolume: number; // in $

  // Price Data
  averagePrice: number;
  medianPrice: number;
  priceRange: { min: number; max: number };
  priceHistory: { date: Date; average: number }[];

  // Seller Distribution
  topSellers: Array<{
    userId: string;
    name: string;
    listings: number;
    rating: number;
  }>;

  // Demand
  mostViewed: string[]; // card IDs
  mostWishlisted: string[];
  trendingCards: Array<{ cardId: string; trend: number }>; // % change

  // Market Health
  averageCompletionTime: number; // days
  averageSellerRating: number;
  disputeRate: number; // %
  returnRate: number; // %
}

// ============ WATCHLIST & SAVED TYPES ============

export interface SavedSearch {
  id: string;
  userId: string;
  name: string;
  filters: SearchFilters;
  resultCount: number;
  lastSearchAt: Date;
  createdAt: Date;
  enableAlerts: boolean;
}

export interface SavedListing {
  id: string;
  userId: string;
  listingId: string;
  priceAlert?: number; // Alert when price drops below this
  createdAt: Date;
}

// ============ MARKETPLACE STATE TYPES ============

export interface MarketplaceState {
  // Listings
  listings: Listing[];
  selectedListing: Listing | null;
  myListings: Listing[];
  isLoadingListings: boolean;

  // Search & Browse
  searchResults: MarketplaceListItem[];
  searchFilters: SearchFilters;
  isSearching: boolean;

  // Offers
  receivedOffers: Offer[];
  sentOffers: Offer[];
  isLoadingOffers: boolean;

  // Transactions
  myTransactions: Transaction[];
  transactionHistory: Transaction[];
  isLoadingTransactions: boolean;

  // Reputation
  userReputation: UserReputation | null;
  reviews: Review[];

  // Watchlist
  savedListings: SavedListing[];
  savedSearches: SavedSearch[];

  // Analytics
  marketplaceAnalytics: MarketplaceAnalytics | null;

  // UI State
  error: string | null;
  success: string | null;
  lastUpdated: Date | null;
}
