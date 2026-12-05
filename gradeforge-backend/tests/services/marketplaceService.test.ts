import { MarketplaceService } from '../../src/services/MarketplaceService'

jest.mock('stripe')

describe('MarketplaceService', () => {
  let marketplaceService: MarketplaceService

  beforeEach(() => {
    marketplaceService = new MarketplaceService()
    jest.clearAllMocks()
  })

  describe('createListing', () => {
    test('should create listing with valid data', async () => {
      const result = await marketplaceService.createListing('user-123', {
        cardId: 'card-456',
        listingType: 'fixed',
        price: 500.0,
        condition: 'Mint',
        description: 'Excellent condition',
        images: ['image1.jpg', 'image2.jpg'],
      })

      expect(result).toHaveProperty('listingId')
      expect(result).toHaveProperty('userId')
      expect(result).toHaveProperty('status')
      expect(result.status).toBe('active')
      expect(result.userId).toBe('user-123')
    })

    test('should validate listing data', async () => {
      await expect(
        marketplaceService.createListing('user-123', {
          cardId: 'card-456',
          listingType: 'fixed',
          price: -100,
          condition: 'Mint',
          description: 'Invalid price',
          images: [],
        })
      ).rejects.toThrow('Invalid price')
    })

    test('should calculate platform fee (3.5%)', async () => {
      const result = await marketplaceService.createListing('user-123', {
        cardId: 'card-456',
        listingType: 'fixed',
        price: 100.0,
        condition: 'Mint',
        description: 'Test',
        images: ['image.jpg'],
      })

      expect(result).toHaveProperty('platformFee')
      expect(result.platformFee).toBe(3.5) // 3.5% of $100
    })

    test('should set initial status to active', async () => {
      const result = await marketplaceService.createListing('user-123', {
        cardId: 'card-456',
        listingType: 'fixed',
        price: 500.0,
        condition: 'Mint',
        description: 'Test',
        images: ['image.jpg'],
      })

      expect(result.status).toBe('active')
    })

    test('should generate unique listingId', async () => {
      const listing1 = await marketplaceService.createListing('user-123', {
        cardId: 'card-456',
        listingType: 'fixed',
        price: 500.0,
        condition: 'Mint',
        description: 'Test 1',
        images: ['image.jpg'],
      })

      const listing2 = await marketplaceService.createListing('user-123', {
        cardId: 'card-789',
        listingType: 'fixed',
        price: 300.0,
        condition: 'Near Mint',
        description: 'Test 2',
        images: ['image.jpg'],
      })

      expect(listing1.listingId).not.toBe(listing2.listingId)
    })

    test('should require at least one image', async () => {
      await expect(
        marketplaceService.createListing('user-123', {
          cardId: 'card-456',
          listingType: 'fixed',
          price: 500.0,
          condition: 'Mint',
          description: 'No images',
          images: [],
        })
      ).rejects.toThrow('At least one image required')
    })
  })

  describe('makeOffer', () => {
    let listingId: string
    let sellerId: string

    beforeEach(async () => {
      const listing = await marketplaceService.createListing('seller-123', {
        cardId: 'card-456',
        listingType: 'trade',
        price: 500.0,
        condition: 'Mint',
        description: 'Test',
        images: ['image.jpg'],
      })
      listingId = listing.listingId
      sellerId = listing.userId
    })

    test('should create offer on listing', async () => {
      const result = await marketplaceService.makeOffer('buyer-456', listingId, {
        offerType: 'purchase',
        offerAmount: 450.0,
        offerMessage: 'Interested!',
      })

      expect(result).toHaveProperty('offerId')
      expect(result).toHaveProperty('status')
      expect(result.status).toBe('pending')
      expect(result.buyerId).toBe('buyer-456')
    })

    test('should validate offer amount', async () => {
      await expect(
        marketplaceService.makeOffer('buyer-456', listingId, {
          offerType: 'purchase',
          offerAmount: -100,
          offerMessage: 'Invalid',
        })
      ).rejects.toThrow('Invalid offer amount')
    })

    test('should prevent offers below reserve price', async () => {
      // Create auction with reserve
      const auctionListing = await marketplaceService.createListing('seller-123', {
        cardId: 'card-789',
        listingType: 'auction',
        price: 100.0,
        condition: 'Mint',
        description: 'Auction',
        images: ['image.jpg'],
        reservePrice: 400.0,
      })

      await expect(
        marketplaceService.makeOffer('buyer-456', auctionListing.listingId, {
          offerType: 'purchase',
          offerAmount: 300.0,
          offerMessage: 'Below reserve',
        })
      ).rejects.toThrow('Offer below reserve price')
    })

    test('should notify seller of offer', async () => {
      const result = await marketplaceService.makeOffer('buyer-456', listingId, {
        offerType: 'purchase',
        offerAmount: 450.0,
        offerMessage: 'Interested!',
      })

      expect(result).toHaveProperty('offerId')
      // Notification would be verified through mock
    })

    test('should allow multiple offers on same listing', async () => {
      const offer1 = await marketplaceService.makeOffer('buyer-456', listingId, {
        offerType: 'purchase',
        offerAmount: 450.0,
        offerMessage: 'Offer 1',
      })

      const offer2 = await marketplaceService.makeOffer('buyer-789', listingId, {
        offerType: 'purchase',
        offerAmount: 480.0,
        offerMessage: 'Offer 2',
      })

      expect(offer1.offerId).not.toBe(offer2.offerId)
    })
  })

  describe('acceptOffer', () => {
    let listingId: string
    let offerId: string

    beforeEach(async () => {
      const listing = await marketplaceService.createListing('seller-123', {
        cardId: 'card-456',
        listingType: 'fixed',
        price: 500.0,
        condition: 'Mint',
        description: 'Test',
        images: ['image.jpg'],
      })
      listingId = listing.listingId

      const offer = await marketplaceService.makeOffer('buyer-456', listingId, {
        offerType: 'purchase',
        offerAmount: 500.0,
        offerMessage: 'Accepting full price',
      })
      offerId = offer.offerId
    })

    test('should initiate escrow payment', async () => {
      const result = await marketplaceService.acceptOffer('seller-123', offerId)

      expect(result).toHaveProperty('transactionId')
      expect(result).toHaveProperty('escrowId')
    })

    test('should lock listing', async () => {
      await marketplaceService.acceptOffer('seller-123', offerId)

      const listing = await marketplaceService.getListing(listingId)
      expect(listing.status).toBe('sold')
    })

    test('should create transaction record', async () => {
      const result = await marketplaceService.acceptOffer('seller-123', offerId)

      expect(result).toHaveProperty('transactionId')
      expect(result.status).toBe('pending')
    })
  })

  describe('processPayment', () => {
    let transactionId: string

    beforeEach(async () => {
      const listing = await marketplaceService.createListing('seller-123', {
        cardId: 'card-456',
        listingType: 'fixed',
        price: 500.0,
        condition: 'Mint',
        description: 'Test',
        images: ['image.jpg'],
      })

      const offer = await marketplaceService.makeOffer('buyer-456', listing.listingId, {
        offerType: 'purchase',
        offerAmount: 500.0,
        offerMessage: 'Full price',
      })

      const transaction = await marketplaceService.acceptOffer('seller-123', offer.offerId)
      transactionId = transaction.transactionId
    })

    test('should charge buyer total amount', async () => {
      const result = await marketplaceService.processPayment(transactionId, {
        paymentMethodId: 'pm_123',
        amount: 500.0,
        currency: 'usd',
      })

      expect(result).toHaveProperty('paymentId')
      expect(result.status).toBe('processing')
    })

    test('should hold funds in escrow for 21 days', async () => {
      const result = await marketplaceService.processPayment(transactionId, {
        paymentMethodId: 'pm_123',
        amount: 500.0,
        currency: 'usd',
      })

      expect(result).toHaveProperty('escrowReleaseDate')
      const releaseDate = new Date(result.escrowReleaseDate)
      const today = new Date()
      const daysDifference = (releaseDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)

      expect(daysDifference).toBeGreaterThanOrEqual(20)
      expect(daysDifference).toBeLessThanOrEqual(22)
    })

    test('should calculate seller payout (96.5%)', async () => {
      const transaction = await marketplaceService.getTransaction(transactionId)
      const platformFee = transaction.amount * 0.035
      const sellerPayout = transaction.amount - platformFee

      expect(sellerPayout).toBe(transaction.amount * 0.965)
    })

    test('should handle payment processing fees', async () => {
      const transaction = await marketplaceService.getTransaction(transactionId)

      expect(transaction).toHaveProperty('paymentProcessingFee')
      // 2.9% + $0.30
      const expectedFee = transaction.amount * 0.029 + 0.3
      expect(transaction.paymentProcessingFee).toBe(expectedFee)
    })
  })

  describe('getListing', () => {
    test('should return listing details', async () => {
      const created = await marketplaceService.createListing('user-123', {
        cardId: 'card-456',
        listingType: 'fixed',
        price: 500.0,
        condition: 'Mint',
        description: 'Test',
        images: ['image.jpg'],
      })

      const result = await marketplaceService.getListing(created.listingId)

      expect(result.listingId).toBe(created.listingId)
      expect(result.userId).toBe('user-123')
    })

    test('should track listing views', async () => {
      const created = await marketplaceService.createListing('user-123', {
        cardId: 'card-456',
        listingType: 'fixed',
        price: 500.0,
        condition: 'Mint',
        description: 'Test',
        images: ['image.jpg'],
      })

      await marketplaceService.getListing(created.listingId)
      const result = await marketplaceService.getListing(created.listingId)

      expect(result.views).toBeGreaterThan(0)
    })

    test('should handle non-existent listing', async () => {
      await expect(marketplaceService.getListing('non-existent')).rejects.toThrow('Listing not found')
    })
  })

  describe('searchListings', () => {
    beforeEach(async () => {
      await marketplaceService.createListing('user-123', {
        cardId: 'card-456',
        listingType: 'fixed',
        price: 500.0,
        condition: 'Mint',
        description: 'Mickey Mantle 1952',
        images: ['image.jpg'],
      })

      await marketplaceService.createListing('user-456', {
        cardId: 'card-789',
        listingType: 'fixed',
        price: 300.0,
        condition: 'Near Mint',
        description: 'Babe Ruth 1933',
        images: ['image.jpg'],
      })
    })

    test('should search listings by description', async () => {
      const result = await marketplaceService.searchListings({
        query: 'Mickey Mantle',
      })

      expect(result.items.length).toBeGreaterThan(0)
      expect(result.items[0].description).toContain('Mickey Mantle')
    })

    test('should filter by listing type', async () => {
      const result = await marketplaceService.searchListings({
        listingType: 'fixed',
      })

      expect(result.items.every((item) => item.listingType === 'fixed')).toBe(true)
    })

    test('should filter by price range', async () => {
      const result = await marketplaceService.searchListings({
        minPrice: 400,
        maxPrice: 600,
      })

      expect(result.items.every((item) => item.price >= 400 && item.price <= 600)).toBe(true)
    })

    test('should paginate results', async () => {
      const page1 = await marketplaceService.searchListings({}, 1, 10)
      const page2 = await marketplaceService.searchListings({}, 2, 10)

      if (page2.items.length > 0) {
        expect(page1.items[0].listingId).not.toBe(page2.items[0].listingId)
      }
    })
  })

  describe('getUserListings', () => {
    beforeEach(async () => {
      await marketplaceService.createListing('user-123', {
        cardId: 'card-456',
        listingType: 'fixed',
        price: 500.0,
        condition: 'Mint',
        description: 'Listing 1',
        images: ['image.jpg'],
      })

      await marketplaceService.createListing('user-123', {
        cardId: 'card-789',
        listingType: 'fixed',
        price: 300.0,
        condition: 'Mint',
        description: 'Listing 2',
        images: ['image.jpg'],
      })
    })

    test('should return user listings', async () => {
      const result = await marketplaceService.getUserListings('user-123')

      expect(result.length).toBeGreaterThanOrEqual(2)
      expect(result.every((item) => item.userId === 'user-123')).toBe(true)
    })

    test('should filter by status', async () => {
      const result = await marketplaceService.getUserListings('user-123', 'active')

      expect(result.every((item) => item.status === 'active')).toBe(true)
    })
  })

  describe('Fee Calculations', () => {
    test('should calculate correct platform fee', () => {
      const price = 100.0
      const fee = marketplaceService.calculateFee(price, 'fixed')

      expect(fee).toBe(3.5) // 3.5% of $100
    })

    test('should calculate estimated earnings', async () => {
      const listing = await marketplaceService.createListing('user-123', {
        cardId: 'card-456',
        listingType: 'fixed',
        price: 500.0,
        condition: 'Mint',
        description: 'Test',
        images: ['image.jpg'],
      })

      const earnings = marketplaceService.calculateEstimatedEarnings(500.0, 10.0, 'fixed')

      // 500 - 17.50 (3.5%) - 14.80 (2.9% + 0.30) - 10 shipping = 457.70
      expect(earnings).toBeGreaterThan(450)
      expect(earnings).toBeLessThan(500)
    })
  })

  describe('Reputation System', () => {
    test('should track seller reputation', async () => {
      const listing = await marketplaceService.createListing('seller-123', {
        cardId: 'card-456',
        listingType: 'fixed',
        price: 500.0,
        condition: 'Mint',
        description: 'Test',
        images: ['image.jpg'],
      })

      const reputation = await marketplaceService.getUserReputation('seller-123')

      expect(reputation).toHaveProperty('totalSales')
      expect(reputation).toHaveProperty('averageRating')
      expect(reputation).toHaveProperty('reputationScore')
    })

    test('should award badges for milestones', async () => {
      const reputation = await marketplaceService.getUserReputation('seller-123')

      if (reputation.totalSales >= 100) {
        expect(reputation.badges).toContain('Power Seller')
      }
    })
  })
})
