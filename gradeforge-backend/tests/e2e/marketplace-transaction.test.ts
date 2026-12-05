import request from 'supertest'
import app from '../../src/app'

describe('Complete Marketplace Transaction E2E', () => {
  let sellerToken: string
  let buyerToken: string
  let sellerId: string
  let buyerId: string
  let listingId: string

  beforeAll(async () => {
    // Create seller account
    const sellerRes = await request(app).post('/api/v1/auth/register').send({
      email: `seller-${Date.now()}@example.com`,
      password: 'SecurePassword123!',
      displayName: 'Seller User',
    })

    sellerToken = sellerRes.body.token
    sellerId = sellerRes.body.user.uid

    // Create buyer account
    const buyerRes = await request(app).post('/api/v1/auth/register').send({
      email: `buyer-${Date.now()}@example.com`,
      password: 'SecurePassword123!',
      displayName: 'Buyer User',
    })

    buyerToken = buyerRes.body.token
    buyerId = buyerRes.body.user.uid
  })

  test('should complete full listing to purchase transaction', async () => {
    // Step 1: Create Listing
    const listingRes = await request(app)
      .post('/api/v1/marketplace/listings')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        cardId: 'card-123',
        listingType: 'fixed',
        price: 500.0,
        condition: 'Mint',
        description: 'Mickey Mantle 1952 Topps #311',
        images: ['https://example.com/image1.jpg', 'https://example.com/image2.jpg'],
      })

    expect(listingRes.status).toBe(201)
    expect(listingRes.body).toHaveProperty('listingId')
    expect(listingRes.body.status).toBe('active')
    expect(listingRes.body.platformFee).toBe(17.5) // 3.5% of $500
    listingId = listingRes.body.listingId

    // Step 2: Buyer views listing
    const viewRes = await request(app)
      .get(`/api/v1/marketplace/listings/${listingId}`)
      .set('Authorization', `Bearer ${buyerToken}`)

    expect(viewRes.status).toBe(200)
    expect(viewRes.body.views).toBeGreaterThan(0)

    // Step 3: Make Offer (or Buy Now for fixed price)
    const offerRes = await request(app)
      .post('/api/v1/marketplace/offers')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        listingId,
        offerType: 'purchase',
        offerAmount: 500.0,
        offerMessage: 'Interested in purchasing!',
      })

    expect(offerRes.status).toBe(201)
    expect(offerRes.body).toHaveProperty('offerId')
    expect(offerRes.body.status).toBe('pending')
    const offerId = offerRes.body.offerId

    // Step 4: Seller accepts offer
    const acceptRes = await request(app)
      .post('/api/v1/marketplace/offers/accept')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ offerId })

    expect(acceptRes.status).toBe(200)
    expect(acceptRes.body).toHaveProperty('transactionId')
    const transactionId = acceptRes.body.transactionId

    // Verify listing is now sold
    const soldListingRes = await request(app)
      .get(`/api/v1/marketplace/listings/${listingId}`)
      .set('Authorization', `Bearer ${sellerToken}`)

    expect(soldListingRes.body.status).toBe('sold')

    // Step 5: Process Payment
    const paymentRes = await request(app)
      .post('/api/v1/marketplace/transactions/pay')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        transactionId,
        paymentMethodId: 'pm_test_123',
        amount: 500.0,
        currency: 'usd',
      })

    expect(paymentRes.status).toBe(200)
    expect(paymentRes.body).toHaveProperty('paymentId')
    expect(paymentRes.body.status).toBe('processing')

    // Verify escrow hold
    expect(paymentRes.body).toHaveProperty('escrowReleaseDate')
    const releaseDate = new Date(paymentRes.body.escrowReleaseDate)
    const today = new Date()
    const daysUntilRelease = (releaseDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
    expect(daysUntilRelease).toBeGreaterThanOrEqual(20)
    expect(daysUntilRelease).toBeLessThanOrEqual(22)

    // Step 6: Seller ships item
    const shipRes = await request(app)
      .post('/api/v1/marketplace/transactions/ship')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        transactionId,
        trackingNumber: 'TRACKING123456789',
        carrier: 'UPS',
        shippingCost: 10.0,
      })

    expect(shipRes.status).toBe(200)
    expect(shipRes.body.status).toBe('shipped')
    expect(shipRes.body).toHaveProperty('trackingUrl')

    // Step 7: Buyer receives and confirms
    const confirmRes = await request(app)
      .post('/api/v1/marketplace/transactions/confirm-receipt')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ transactionId })

    expect(confirmRes.status).toBe(200)
    expect(confirmRes.body.status).toBe('completed')

    // Step 8: Release escrow (automatic after confirmation or timeout)
    const getTransRes = await request(app)
      .get(`/api/v1/marketplace/transactions/${transactionId}`)
      .set('Authorization', `Bearer ${sellerToken}`)

    expect(getTransRes.status).toBe(200)
    expect(getTransRes.body.escrowStatus).toBe('released')

    // Step 9: Seller receives payout
    expect(getTransRes.body).toHaveProperty('sellerPayout')
    // Should be 96.5% of sale price: $500 * 0.965 = $482.50
    expect(getTransRes.body.sellerPayout).toBeCloseTo(482.5, 1)

    // Step 10: Both leave ratings
    const buyerRatingRes = await request(app)
      .post('/api/v1/marketplace/transactions/rate')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        transactionId,
        rating: 5,
        review: 'Great seller, item as described!',
        ratingType: 'seller',
      })

    expect(buyerRatingRes.status).toBe(200)

    const sellerRatingRes = await request(app)
      .post('/api/v1/marketplace/transactions/rate')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        transactionId,
        rating: 5,
        review: 'Excellent buyer, smooth transaction!',
        ratingType: 'buyer',
      })

    expect(sellerRatingRes.status).toBe(200)

    // Verify reputation updated
    const sellerRepRes = await request(app)
      .get('/api/v1/marketplace/users/reputation')
      .set('Authorization', `Bearer ${sellerToken}`)

    expect(sellerRepRes.status).toBe(200)
    expect(sellerRepRes.body.totalSales).toBeGreaterThan(0)
    expect(sellerRepRes.body.averageRating).toBe(5)
  })

  test('should handle auction workflow', async () => {
    // Create auction listing
    const auctionRes = await request(app)
      .post('/api/v1/marketplace/listings')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        cardId: 'card-auction',
        listingType: 'auction',
        startingBid: 100.0,
        reservePrice: 300.0,
        auctionEndTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        condition: 'Very Good',
        description: 'Rare card in auction',
        images: ['https://example.com/auction.jpg'],
      })

    expect(auctionRes.status).toBe(201)
    const auctionListingId = auctionRes.body.listingId

    // Place first bid
    const bid1Res = await request(app)
      .post('/api/v1/marketplace/offers')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        listingId: auctionListingId,
        offerType: 'bid',
        offerAmount: 150.0,
      })

    expect(bid1Res.status).toBe(201)

    // Place higher bid
    const bid2Res = await request(app)
      .post('/api/v1/marketplace/offers')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        listingId: auctionListingId,
        offerType: 'bid',
        offerAmount: 350.0, // Above reserve
      })

    expect(bid2Res.status).toBe(201)
  })

  test('should enforce fees correctly', async () => {
    // Create listing and complete transaction
    const listingRes = await request(app)
      .post('/api/v1/marketplace/listings')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        cardId: 'card-fee-test',
        listingType: 'fixed',
        price: 1000.0,
        condition: 'Mint',
        description: 'Fee test card',
        images: ['https://example.com/fee.jpg'],
      })

    // Platform fee should be 3.5%
    expect(listingRes.body.platformFee).toBe(35.0)

    // Complete transaction for payout calculation
    const offerRes = await request(app)
      .post('/api/v1/marketplace/offers')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        listingId: listingRes.body.listingId,
        offerType: 'purchase',
        offerAmount: 1000.0,
      })

    const acceptRes = await request(app)
      .post('/api/v1/marketplace/offers/accept')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ offerId: offerRes.body.offerId })

    // Verify fees
    const getTransRes = await request(app)
      .get(`/api/v1/marketplace/transactions/${acceptRes.body.transactionId}`)
      .set('Authorization', `Bearer ${sellerToken}`)

    expect(getTransRes.body).toHaveProperty('platformFee')
    expect(getTransRes.body).toHaveProperty('paymentProcessingFee')
    expect(getTransRes.body.platformFee).toBe(35.0) // 3.5%
  })

  test('should handle offer counter flow', async () => {
    // Create listing
    const listingRes = await request(app)
      .post('/api/v1/marketplace/listings')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        cardId: 'card-counter',
        listingType: 'trade',
        price: 500.0,
        condition: 'Excellent',
        description: 'Open to offers',
        images: ['https://example.com/counter.jpg'],
      })

    // Initial offer from buyer
    const offerRes = await request(app)
      .post('/api/v1/marketplace/offers')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        listingId: listingRes.body.listingId,
        offerType: 'purchase',
        offerAmount: 400.0,
        offerMessage: 'Is this your best price?',
      })

    expect(offerRes.status).toBe(201)

    // Seller counters
    const counterRes = await request(app)
      .post('/api/v1/marketplace/offers/counter')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        offerId: offerRes.body.offerId,
        counterAmount: 450.0,
        counterMessage: 'Can you meet me here?',
      })

    expect(counterRes.status).toBe(200)
    expect(counterRes.body.status).toBe('countered')

    // Buyer accepts counter
    const acceptRes = await request(app)
      .post('/api/v1/marketplace/offers/accept')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ offerId: counterRes.body.offerId })

    expect(acceptRes.status).toBe(200)
  })
})
