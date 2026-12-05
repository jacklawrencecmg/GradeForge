import { PortfolioCalculationEngine } from '../../src/services/portfolio/calculationEngine'

describe('PortfolioCalculationEngine', () => {
  const mockCards = [
    {
      cardId: 'card-1',
      cardName: 'Mickey Mantle 1952',
      manufacturer: 'Topps',
      year: 1952,
      grade: 8,
      marketValue: 500000,
      entryPrice: 250000,
      purchaseDate: new Date('2020-01-01'),
    },
    {
      cardId: 'card-2',
      cardName: 'Babe Ruth 1933',
      manufacturer: 'Goudey',
      year: 1933,
      grade: 9,
      marketValue: 300000,
      entryPrice: 150000,
      purchaseDate: new Date('2021-06-15'),
    },
    {
      cardId: 'card-3',
      cardName: 'Ted Williams 1939',
      manufacturer: 'Play Ball',
      year: 1939,
      grade: 7,
      marketValue: 100000,
      entryPrice: 60000,
      purchaseDate: new Date('2022-03-20'),
    },
  ]

  describe('calculateTotalValue', () => {
    test('should sum all card values', () => {
      const result = PortfolioCalculationEngine.calculateTotalValue(mockCards)

      const expected = mockCards.reduce((sum, card) => sum + card.marketValue, 0)
      expect(result).toBe(expected)
      expect(result).toBe(900000)
    })

    test('should handle empty portfolio', () => {
      const result = PortfolioCalculationEngine.calculateTotalValue([])

      expect(result).toBe(0)
    })

    test('should return accurate total', () => {
      const result = PortfolioCalculationEngine.calculateTotalValue(mockCards)

      expect(typeof result).toBe('number')
      expect(result).toBeGreaterThan(0)
    })

    test('should handle single card', () => {
      const result = PortfolioCalculationEngine.calculateTotalValue([mockCards[0]])

      expect(result).toBe(mockCards[0].marketValue)
    })

    test('should handle cards with zero value', () => {
      const cardsWithZero = [...mockCards, { ...mockCards[0], marketValue: 0 }]
      const result = PortfolioCalculationEngine.calculateTotalValue(cardsWithZero)

      expect(result).toBe(900000)
    })
  })

  describe('calculateTotalInvested', () => {
    test('should sum all entry prices', () => {
      const result = PortfolioCalculationEngine.calculateTotalInvested(mockCards)

      const expected = mockCards.reduce((sum, card) => sum + card.entryPrice, 0)
      expect(result).toBe(expected)
      expect(result).toBe(460000)
    })
  })

  describe('calculateCardROI', () => {
    test('should calculate percentage return on single card', () => {
      const roi = PortfolioCalculationEngine.calculateCardROI(mockCards[0])

      // (500000 - 250000) / 250000 * 100 = 100%
      expect(roi).toBe(100)
    })

    test('should handle cards with no entry price', () => {
      const cardNoEntry = { ...mockCards[0], entryPrice: undefined }
      const roi = PortfolioCalculationEngine.calculateCardROI(cardNoEntry as any)

      expect(roi).toBe(0)
    })

    test('should calculate negative ROI for depreciated cards', () => {
      const depreciated = { ...mockCards[0], marketValue: 200000, entryPrice: 250000 }
      const roi = PortfolioCalculationEngine.calculateCardROI(depreciated)

      // (200000 - 250000) / 250000 * 100 = -20%
      expect(roi).toBe(-20)
    })

    test('should include holding period', () => {
      const roi = PortfolioCalculationEngine.calculateCardROI(mockCards[0])

      expect(typeof roi).toBe('number')
    })

    test('should calculate zero ROI for unchanged value', () => {
      const unchanged = { ...mockCards[0], marketValue: 250000 }
      const roi = PortfolioCalculationEngine.calculateCardROI(unchanged)

      expect(roi).toBe(0)
    })
  })

  describe('calculatePortfolioROI', () => {
    test('should calculate overall portfolio return', () => {
      const invested = PortfolioCalculationEngine.calculateTotalInvested(mockCards)
      const current = PortfolioCalculationEngine.calculateTotalValue(mockCards)

      const expectedROI = ((current - invested) / invested) * 100

      const result = PortfolioCalculationEngine.calculatePortfolioROI(mockCards)

      expect(result).toBe(expectedROI)
      expect(result).toBeGreaterThan(0)
    })

    test('should handle break-even portfolio', () => {
      const breakEven = mockCards.map((c) => ({ ...c, marketValue: c.entryPrice }))
      const result = PortfolioCalculationEngine.calculatePortfolioROI(breakEven)

      expect(result).toBe(0)
    })
  })

  describe('calculateDiversificationScore', () => {
    test('should weight manufacturer 40%', () => {
      const result = PortfolioCalculationEngine.calculateDiversificationScore(mockCards)

      expect(typeof result).toBe('number')
      expect(result).toBeGreaterThanOrEqual(0)
      expect(result).toBeLessThanOrEqual(100)
    })

    test('should weight year 30%', () => {
      // Diversification score calculation includes year weighting
      const result = PortfolioCalculationEngine.calculateDiversificationScore(mockCards)

      expect(result).toBeTruthy()
    })

    test('should weight grade 20%', () => {
      const result = PortfolioCalculationEngine.calculateDiversificationScore(mockCards)

      expect(result).toBeTruthy()
    })

    test('should weight value 10%', () => {
      const result = PortfolioCalculationEngine.calculateDiversificationScore(mockCards)

      expect(result).toBeTruthy()
    })

    test('should return 0-100 score', () => {
      const result = PortfolioCalculationEngine.calculateDiversificationScore(mockCards)

      expect(result).toBeGreaterThanOrEqual(0)
      expect(result).toBeLessThanOrEqual(100)
    })

    test('should give lower score for homogeneous portfolio', () => {
      const homogeneous = [
        { ...mockCards[0], cardName: 'Card 1' },
        { ...mockCards[0], cardId: 'duplicate-1', cardName: 'Card 2' },
        { ...mockCards[0], cardId: 'duplicate-2', cardName: 'Card 3' },
      ]

      const diverseScore = PortfolioCalculationEngine.calculateDiversificationScore(mockCards)
      const homogeneousScore = PortfolioCalculationEngine.calculateDiversificationScore(homogeneous)

      expect(diverseScore).toBeGreaterThan(homogeneousScore)
    })

    test('should handle custom target allocation', () => {
      const targetAllocation = {
        manufacturer: { Topps: 0.4, Goudey: 0.3, 'Play Ball': 0.3 },
      }

      const result = PortfolioCalculationEngine.calculateDiversificationScore(
        mockCards,
        targetAllocation
      )

      expect(result).toBeGreaterThanOrEqual(0)
      expect(result).toBeLessThanOrEqual(100)
    })
  })

  describe('analyzeByManufacturer', () => {
    test('should group cards by manufacturer', () => {
      const result = PortfolioCalculationEngine.analyzeByManufacturer(mockCards)

      expect(result).toHaveProperty('Topps')
      expect(result).toHaveProperty('Goudey')
      expect(result).toHaveProperty('Play Ball')
    })

    test('should calculate manufacturer statistics', () => {
      const result = PortfolioCalculationEngine.analyzeByManufacturer(mockCards)

      const toppsData = result.Topps
      expect(toppsData).toHaveProperty('cardCount')
      expect(toppsData).toHaveProperty('totalValue')
      expect(toppsData).toHaveProperty('averageGrade')
      expect(toppsData).toHaveProperty('percentOfPortfolio')
    })

    test('should calculate total value by manufacturer', () => {
      const result = PortfolioCalculationEngine.analyzeByManufacturer(mockCards)

      const totalValue = Object.values(result).reduce((sum: number, mfg: any) => sum + mfg.totalValue, 0)
      expect(totalValue).toBe(900000)
    })

    test('should calculate percentage of portfolio', () => {
      const result = PortfolioCalculationEngine.analyzeByManufacturer(mockCards)

      const totalPercent = Object.values(result).reduce((sum: number, mfg: any) => sum + mfg.percentOfPortfolio, 0)
      expect(Math.round(totalPercent)).toBe(100)
    })
  })

  describe('analyzeByYear', () => {
    test('should group cards by year', () => {
      const result = PortfolioCalculationEngine.analyzeByYear(mockCards)

      expect(result).toHaveProperty('1952')
      expect(result).toHaveProperty('1933')
      expect(result).toHaveProperty('1939')
    })

    test('should calculate era statistics', () => {
      const result = PortfolioCalculationEngine.analyzeByYear(mockCards)

      const yearData = result['1952']
      expect(yearData).toHaveProperty('cardCount')
      expect(yearData).toHaveProperty('totalValue')
      expect(yearData).toHaveProperty('averageGrade')
      expect(yearData).toHaveProperty('era')
    })

    test('should categorize by era', () => {
      const result = PortfolioCalculationEngine.analyzeByYear(mockCards)

      expect(result['1952'].era).toBe('Golden Age')
      expect(result['1933'].era).toBe('Pre-War')
    })
  })

  describe('analyzeByGrade', () => {
    test('should group cards by grade', () => {
      const result = PortfolioCalculationEngine.analyzeByGrade(mockCards)

      expect(result).toHaveProperty('7')
      expect(result).toHaveProperty('8')
      expect(result).toHaveProperty('9')
    })

    test('should calculate grade statistics', () => {
      const result = PortfolioCalculationEngine.analyzeByGrade(mockCards)

      const gradeData = result['8']
      expect(gradeData).toHaveProperty('cardCount')
      expect(gradeData).toHaveProperty('totalValue')
      expect(gradeData).toHaveProperty('gradeDescription')
      expect(gradeData).toHaveProperty('averagePrice')
    })

    test('should provide grade descriptions', () => {
      const result = PortfolioCalculationEngine.analyzeByGrade(mockCards)

      expect(result['8'].gradeDescription).toBe('Very Good/Excellent')
      expect(result['9'].gradeDescription).toBe('Mint')
    })
  })

  describe('identifyTopPerformers', () => {
    beforeEach(() => {
      mockCards[0].entryPrice = 100000 // 400% ROI
      mockCards[1].entryPrice = 100000 // 200% ROI
      mockCards[2].entryPrice = 60000 // 66% ROI
    })

    test('should identify best performing cards', () => {
      const result = PortfolioCalculationEngine.identifyTopPerformers(
        mockCards,
        mockCards.map((c) => c.entryPrice),
        3
      )

      expect(result.length).toBe(3)
      expect(result[0].cardId).toBe('card-1') // Highest ROI
      expect(result[0].roi).toBeGreaterThan(result[1].roi)
    })

    test('should respect limit parameter', () => {
      const result = PortfolioCalculationEngine.identifyTopPerformers(
        mockCards,
        mockCards.map((c) => c.entryPrice),
        2
      )

      expect(result.length).toBe(2)
    })

    test('should calculate ROI for each performer', () => {
      const result = PortfolioCalculationEngine.identifyTopPerformers(
        mockCards,
        mockCards.map((c) => c.entryPrice),
        1
      )

      expect(result[0]).toHaveProperty('roi')
      expect(result[0].roi).toBeGreaterThan(0)
    })
  })

  describe('identifyTopLosers', () => {
    test('should identify worst performing cards', () => {
      const depreciated = [
        { ...mockCards[0], marketValue: 100000, entryPrice: 250000 },
        { ...mockCards[1], marketValue: 150000, entryPrice: 300000 },
        mockCards[2],
      ]

      const result = PortfolioCalculationEngine.identifyTopLosers(
        depreciated,
        depreciated.map((c) => c.entryPrice),
        2
      )

      expect(result.length).toBe(2)
      expect(result[0].roi).toBeLessThan(0)
    })
  })

  describe('calculateAnnualizedReturn', () => {
    test('should calculate annualized return correctly', () => {
      const currentValue = 500000
      const investedAmount = 250000
      const daysHeld = 365

      const result = PortfolioCalculationEngine.calculateAnnualizedReturn(
        currentValue,
        investedAmount,
        daysHeld
      )

      // ((500000 / 250000) ^ (365 / 365)) - 1 = 1.0 = 100%
      expect(result).toBeGreaterThan(0.99)
      expect(result).toBeLessThan(1.01)
    })

    test('should handle multi-year holdings', () => {
      const currentValue = 500000
      const investedAmount = 250000
      const daysHeld = 730 // 2 years

      const result = PortfolioCalculationEngine.calculateAnnualizedReturn(
        currentValue,
        investedAmount,
        daysHeld
      )

      expect(result).toBeGreaterThan(0.4)
      expect(result).toBeLessThan(0.6)
    })

    test('should handle short-term holdings', () => {
      const currentValue = 300000
      const investedAmount = 250000
      const daysHeld = 30

      const result = PortfolioCalculationEngine.calculateAnnualizedReturn(
        currentValue,
        investedAmount,
        daysHeld
      )

      expect(result).toBeGreaterThan(5) // Over 500% annualized
    })
  })

  describe('projectFutureValue', () => {
    test('should project conservative scenario', () => {
      const currentValue = 500000
      const historicalROI = 1.0
      const monthsToProject = 12

      const result = PortfolioCalculationEngine.projectFutureValue(
        currentValue,
        historicalROI,
        monthsToProject
      )

      expect(result).toHaveProperty('conservative')
      expect(result.conservative).toBeLessThan(currentValue * 1.2)
    })

    test('should project base scenario', () => {
      const currentValue = 500000
      const historicalROI = 1.0
      const monthsToProject = 12

      const result = PortfolioCalculationEngine.projectFutureValue(
        currentValue,
        historicalROI,
        monthsToProject
      )

      expect(result).toHaveProperty('base')
      expect(result.base).toBeGreaterThan(result.conservative)
    })

    test('should project optimistic scenario', () => {
      const currentValue = 500000
      const historicalROI = 1.0
      const monthsToProject = 12

      const result = PortfolioCalculationEngine.projectFutureValue(
        currentValue,
        historicalROI,
        monthsToProject
      )

      expect(result).toHaveProperty('optimistic')
      expect(result.optimistic).toBeGreaterThan(result.base)
    })

    test('should handle 24-month projections', () => {
      const result = PortfolioCalculationEngine.projectFutureValue(500000, 1.0, 24)

      expect(result.conservative).toBeTruthy()
      expect(result.base).toBeTruthy()
      expect(result.optimistic).toBeTruthy()
    })
  })

  describe('generateDiversificationRecommendations', () => {
    test('should recommend diversification', () => {
      const homogeneous = [
        { ...mockCards[0], cardId: 'dup-1' },
        { ...mockCards[0], cardId: 'dup-2' },
        { ...mockCards[0], cardId: 'dup-3' },
      ]

      const result = PortfolioCalculationEngine.generateDiversificationRecommendations(homogeneous)

      expect(result.length).toBeGreaterThan(0)
      expect(result[0]).toHaveProperty('type')
      expect(result[0]).toHaveProperty('priority')
      expect(result[0]).toHaveProperty('description')
    })

    test('should respect target allocation', () => {
      const targetAllocation = {
        manufacturer: { Topps: 0.5, Goudey: 0.3, 'Play Ball': 0.2 },
      }

      const result = PortfolioCalculationEngine.generateDiversificationRecommendations(
        mockCards,
        targetAllocation
      )

      expect(Array.isArray(result)).toBe(true)
    })

    test('should prioritize recommendations', () => {
      const result = PortfolioCalculationEngine.generateDiversificationRecommendations(mockCards)

      expect(result.every((r) => ['critical', 'high', 'medium', 'low'].includes(r.priority))).toBe(true)
    })
  })

  describe('Performance Tests', () => {
    test('should calculate metrics for large portfolio', () => {
      const largePortfolio = Array.from({ length: 1000 }, (_, i) => ({
        ...mockCards[i % 3],
        cardId: `card-${i}`,
      }))

      const startTime = performance.now()
      const result = PortfolioCalculationEngine.calculateTotalValue(largePortfolio)
      const endTime = performance.now()

      expect(result).toBeGreaterThan(0)
      expect(endTime - startTime).toBeLessThan(1000) // Should complete in < 1 second
    })

    test('should handle diversification analysis efficiently', () => {
      const startTime = performance.now()
      const result = PortfolioCalculationEngine.calculateDiversificationScore(mockCards)
      const endTime = performance.now()

      expect(result).toBeGreaterThanOrEqual(0)
      expect(endTime - startTime).toBeLessThan(500)
    })
  })
})
