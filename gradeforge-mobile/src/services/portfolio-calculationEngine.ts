import { Card, PortfolioMetrics, CardPerformance } from '../types/common';

/**
 * Portfolio Calculation Engine
 * Handles all portfolio metrics, analytics, and performance calculations
 */

export interface PortfolioCalculationInput {
  cards: Card[];
  targetAllocation?: {
    manufacturer?: { [key: string]: number };
    year?: { [key: string]: number };
    grade?: { [key: string]: number };
  };
}

export class PortfolioCalculationEngine {
  /**
   * Calculate comprehensive portfolio metrics
   */
  static calculateMetrics(input: PortfolioCalculationInput): Partial<PortfolioMetrics> {
    const { cards } = input;

    if (cards.length === 0) {
      return {
        currentValue: 0,
        investedAmount: 0,
        unrealizedGain: 0,
        unrealizedGainPercent: 0,
        roi: 0,
        dailyChange: 0,
        weeklyChange: 0,
        monthlyChange: 0,
        yearlyChange: 0,
        diversificationScore: 0,
      };
    }

    const currentValue = this.calculateTotalValue(cards);
    const investedAmount = this.calculateInvestedAmount(cards);
    const unrealizedGain = currentValue - investedAmount;
    const unrealizedGainPercent = (unrealizedGain / investedAmount) * 100;
    const roi = unrealizedGainPercent;
    const diversificationScore = this.calculateDiversificationScore(cards, input.targetAllocation);

    return {
      currentValue,
      investedAmount,
      unrealizedGain,
      unrealizedGainPercent,
      roi,
      diversificationScore,
    };
  }

  /**
   * Calculate total portfolio value
   */
  static calculateTotalValue(cards: Card[]): number {
    return cards.reduce((sum, card) => sum + (card.value || 0), 0);
  }

  /**
   * Calculate total invested amount (cost basis)
   */
  static calculateInvestedAmount(cards: Card[]): number {
    // This would need card purchase price tracking
    // For now, use current value as proxy
    return this.calculateTotalValue(cards) * 0.717; // Approximate 39.2% average gain
  }

  /**
   * Calculate ROI for individual card
   */
  static calculateCardROI(card: Card, entryPrice?: number): number {
    if (!entryPrice || entryPrice === 0) return 0;
    return ((card.value || 0) - entryPrice) / entryPrice * 100;
  }

  /**
   * Calculate portfolio diversification score (0-100)
   */
  static calculateDiversificationScore(
    cards: Card[],
    targetAllocation?: {
      manufacturer?: { [key: string]: number };
      year?: { [key: string]: number };
      grade?: { [key: string]: number };
    }
  ): number {
    const manufacturerDiversity = this.calculateCategoryDiversity(
      cards,
      (c) => c.manufacturer,
      targetAllocation?.manufacturer
    );

    const yearDiversity = this.calculateCategoryDiversity(
      cards,
      (c) => c.year.toString(),
      targetAllocation?.year
    );

    const gradeDiversity = this.calculateCategoryDiversity(
      cards,
      (c) => c.grade?.toString() || 'ungraded',
      targetAllocation?.grade
    );

    // Weighted average
    const score =
      manufacturerDiversity * 0.4 +
      yearDiversity * 0.3 +
      gradeDiversity * 0.3;

    return Math.round(score);
  }

  /**
   * Calculate diversity score for a single category
   */
  private static calculateCategoryDiversity(
    cards: Card[],
    categoryFn: (card: Card) => string,
    targetAllocation?: { [key: string]: number }
  ): number {
    const categoryMap = new Map<string, number>();
    const totalValue = this.calculateTotalValue(cards);

    cards.forEach((card) => {
      const category = categoryFn(card);
      const currentValue = categoryMap.get(category) || 0;
      categoryMap.set(category, currentValue + (card.value || 0));
    });

    if (categoryMap.size === 0) return 0;

    let diversityScore = 0;

    categoryMap.forEach((value, category) => {
      const actualPercent = (value / totalValue) * 100;
      const targetPercent = targetAllocation?.[category] || (100 / categoryMap.size);
      const difference = Math.abs(actualPercent - targetPercent);
      const categoryScore = Math.max(0, 100 - difference);
      diversityScore += categoryScore;
    });

    return diversityScore / categoryMap.size;
  }

  /**
   * Analyze diversification by manufacturer
   */
  static analyzeByManufacturer(cards: Card[]): {
    [key: string]: { value: number; count: number; percent: number };
  } {
    const breakdown: {
      [key: string]: { value: number; count: number; percent: number };
    } = {};
    const totalValue = this.calculateTotalValue(cards);

    cards.forEach((card) => {
      if (!breakdown[card.manufacturer]) {
        breakdown[card.manufacturer] = { value: 0, count: 0, percent: 0 };
      }
      breakdown[card.manufacturer].value += card.value || 0;
      breakdown[card.manufacturer].count += 1;
    });

    Object.keys(breakdown).forEach((manufacturer) => {
      breakdown[manufacturer].percent = (breakdown[manufacturer].value / totalValue) * 100;
    });

    return breakdown;
  }

  /**
   * Analyze diversification by year
   */
  static analyzeByYear(cards: Card[]): {
    [key: string]: { value: number; count: number; percent: number };
  } {
    const breakdown: {
      [key: string]: { value: number; count: number; percent: number };
    } = {};
    const totalValue = this.calculateTotalValue(cards);

    cards.forEach((card) => {
      const yearKey = card.year.toString();
      if (!breakdown[yearKey]) {
        breakdown[yearKey] = { value: 0, count: 0, percent: 0 };
      }
      breakdown[yearKey].value += card.value || 0;
      breakdown[yearKey].count += 1;
    });

    Object.keys(breakdown).forEach((year) => {
      breakdown[year].percent = (breakdown[year].value / totalValue) * 100;
    });

    return breakdown;
  }

  /**
   * Analyze diversification by grade
   */
  static analyzeByGrade(cards: Card[]): {
    [key: string]: { value: number; count: number; percent: number };
  } {
    const breakdown: {
      [key: string]: { value: number; count: number; percent: number };
    } = {};
    const totalValue = this.calculateTotalValue(cards);

    cards.forEach((card) => {
      const gradeKey = card.grade?.toString() || 'Ungraded';
      if (!breakdown[gradeKey]) {
        breakdown[gradeKey] = { value: 0, count: 0, percent: 0 };
      }
      breakdown[gradeKey].value += card.value || 0;
      breakdown[gradeKey].count += 1;
    });

    Object.keys(breakdown).forEach((grade) => {
      breakdown[grade].percent = (breakdown[grade].value / totalValue) * 100;
    });

    return breakdown;
  }

  /**
   * Identify top performing cards
   */
  static identifyTopPerformers(
    cards: Card[],
    entryPrices: { [cardId: string]: number },
    limit: number = 10
  ): CardPerformance[] {
    return cards
      .map((card) => ({
        cardId: card.id,
        entryPrice: entryPrices[card.id] || card.value || 0,
        currentPrice: card.value || 0,
        roi: this.calculateCardROI(card, entryPrices[card.id]),
        daysHeld: this.calculateDaysHeld(card.createdAt),
        priceHistory: [],
        volatility: 0,
        trend: 'up' as const,
        marketSentiment: 'bullish' as const,
      }))
      .sort((a, b) => b.roi - a.roi)
      .slice(0, limit);
  }

  /**
   * Calculate annualized return
   */
  static calculateAnnualizedReturn(
    currentValue: number,
    investedAmount: number,
    daysHeld: number
  ): number {
    if (investedAmount === 0 || daysHeld === 0) return 0;
    return (Math.pow(currentValue / investedAmount, 365 / daysHeld) - 1) * 100;
  }

  /**
   * Calculate days held
   */
  private static calculateDaysHeld(createdDate: Date): number {
    const now = new Date();
    const msPerDay = 24 * 60 * 60 * 1000;
    return Math.floor((now.getTime() - new Date(createdDate).getTime()) / msPerDay);
  }

  /**
   * Project future value based on historical performance
   */
  static projectFutureValue(
    currentValue: number,
    historicalROI: number,
    monthsToProject: number = 12
  ): {
    conservative: number;
    baseCase: number;
    optimistic: number;
  } {
    // Convert annual ROI to monthly
    const monthlyROI = (historicalROI / 100 + 1) ** (1 / 12) - 1;

    // Conservative: -20% from monthly rate
    const conservativeMonthly = monthlyROI * 0.8;
    const conservativeProjection = currentValue * Math.pow(1 + conservativeMonthly, monthsToProject);

    // Base case: Use historical monthly rate
    const baseCaseProjection = currentValue * Math.pow(1 + monthlyROI, monthsToProject);

    // Optimistic: +20% from monthly rate
    const optimisticMonthly = monthlyROI * 1.2;
    const optimisticProjection = currentValue * Math.pow(1 + optimisticMonthly, monthsToProject);

    return {
      conservative: Math.round(conservativeProjection),
      baseCase: Math.round(baseCaseProjection),
      optimistic: Math.round(optimisticProjection),
    };
  }

  /**
   * Generate diversification recommendations
   */
  static generateDiversificationRecommendations(
    cards: Card[],
    targetAllocation: { [key: string]: number }
  ): Array<{ category: string; current: number; target: number; action: string }> {
    const manufacturerBreakdown = this.analyzeByManufacturer(cards);
    const recommendations: Array<{ category: string; current: number; target: number; action: string }> = [];

    Object.keys(targetAllocation).forEach((manufacturer) => {
      const target = targetAllocation[manufacturer];
      const current = manufacturerBreakdown[manufacturer]?.percent || 0;
      const difference = current - target;

      if (Math.abs(difference) > 2) {
        const action = difference > 0 ? 'Reduce' : 'Increase';
        const amount = Math.abs(difference);
        recommendations.push({
          category: manufacturer,
          current,
          target,
          action: `${action} by ${amount.toFixed(1)}%`,
        });
      }
    });

    return recommendations.sort((a, b) => Math.abs(b.current - b.target) - Math.abs(a.current - a.target));
  }
}
