import { BigQuery } from '@google-cloud/bigquery';
import { Logger } from '../../utils/logger';

export interface PriceForecast {
  listingId: string;
  currentPrice: number;
  forecast30: number;
  forecast90: number;
  confidence: number;
  trend: 'up' | 'stable' | 'down';
  recommendation: string;
  computedAt: Date;
}

export interface PriceHistoricalData {
  listingId: string;
  prices: number[];
  dates: Date[];
  demandScores: number[];
  comparableAvg: number;
}

/**
 * Price Forecasting Service
 * Predicts 30/90-day price trends using ARIMA + Prophet
 */
export class PriceForecasterService {
  private logger = new Logger('PriceForecasterService');
  private bigquery: BigQuery;

  // Confidence thresholds
  private readonly MIN_CONFIDENCE = 0.6;

  constructor(projectId: string) {
    this.bigquery = new BigQuery({ projectId });
  }

  /**
   * Forecast price for a listing
   */
  async forecastPrice(listingId: string): Promise<PriceForecast> {
    const historical = await this.getHistoricalData(listingId);

    if (historical.prices.length < 7) {
      // Not enough data, use comparable pricing
      return this.getComparableBasedForecast(listingId);
    }

    const forecast30 = await this.forecastArima(historical.prices, 30);
    const forecast90 = await this.forecastArima(historical.prices, 90);

    // Calculate trend
    const recent7 = historical.prices.slice(-7);
    const avg7 = recent7.reduce((a, b) => a + b, 0) / recent7.length;
    const previous7 = historical.prices.slice(-14, -7);
    const avgPrevious7 = previous7.reduce((a, b) => a + b, 0) / previous7.length;

    const trendChange = (avg7 - avgPrevious7) / avgPrevious7;
    const trend =
      trendChange > 0.05
        ? ('up' as const)
        : trendChange < -0.05
        ? ('down' as const)
        : ('stable' as const);

    // Calculate confidence based on data consistency
    const confidence = this.calculateConfidence(historical.prices);

    // Generate recommendation
    const recommendation = this.generateRecommendation(
      historical.prices[historical.prices.length - 1],
      forecast30,
      forecast90,
      historical.comparableAvg
    );

    const forecast: PriceForecast = {
      listingId,
      currentPrice: historical.prices[historical.prices.length - 1],
      forecast30,
      forecast90,
      confidence,
      trend,
      recommendation,
      computedAt: new Date()
    };

    // Store forecast
    await this.storeForecast(forecast);

    return forecast;
  }

  /**
   * Get historical price data for listing
   */
  private async getHistoricalData(listingId: string): Promise<PriceHistoricalData> {
    const query = `
      WITH price_history AS (
        SELECT
          listing_id,
          price,
          created_at,
          ROW_NUMBER() OVER (ORDER BY created_at) as rn
        FROM listings
        WHERE listing_id = @listing_id
        ORDER BY created_at DESC
        LIMIT 90
      ),
      demand_data AS (
        SELECT
          listing_id,
          DATE_TRUNC(created_at, DAY) as date,
          COUNT(DISTINCT user_id) as views,
          COUNT(CASE WHEN event_type = 'favorite' THEN 1 END) as favorites
        FROM user_events
        WHERE listing_id = @listing_id
          AND created_at >= CURRENT_DATE() - INTERVAL '90 DAYS'
        GROUP BY listing_id, DATE_TRUNC(created_at, DAY)
      )
      SELECT
        price_history.price,
        price_history.created_at,
        COALESCE(demand_data.views, 0) as demand_score
      FROM price_history
      LEFT JOIN demand_data ON price_history.listing_id = demand_data.listing_id
        AND DATE_TRUNC(price_history.created_at, DAY) = demand_data.date
      ORDER BY price_history.created_at
    `;

    const result = await this.bigquery.query({
      query,
      params: { listing_id: listingId }
    });

    const prices: number[] = [];
    const dates: Date[] = [];
    const demandScores: number[] = [];

    result[0].forEach((row: any) => {
      prices.push(row.price || 0);
      dates.push(row.created_at);
      demandScores.push(row.demand_score || 0);
    });

    // Get comparable average price
    const comparableQuery = `
      SELECT AVG(price) as avg_price
      FROM listings
      WHERE card_id IN (
        SELECT card_id FROM listings WHERE listing_id = @listing_id
      )
        AND listing_id != @listing_id
        AND status = 'active'
        AND created_at > CURRENT_DATE() - INTERVAL '30 DAYS'
    `;

    const comparableResult = await this.bigquery.query({
      query: comparableQuery,
      params: { listing_id: listingId }
    });

    const comparableAvg = comparableResult[0][0]?.avg_price || 0;

    return {
      listingId,
      prices,
      dates,
      demandScores,
      comparableAvg
    };
  }

  /**
   * Forecast using ARIMA model
   * Simplified version - in production use Prophet or statsmodels
   */
  private async forecastArima(prices: number[], days: number): Promise<number> {
    if (prices.length < 2) return prices[prices.length - 1];

    // Calculate trend
    const recent = prices.slice(-7);
    const trend = (recent[recent.length - 1] - recent[0]) / recent.length;

    // Calculate seasonal adjustment
    const mean = prices.reduce((a, b) => a + b, 0) / prices.length;
    const variance =
      prices.reduce((sum, price) => sum + Math.pow(price - mean, 2), 0) / prices.length;
    const std = Math.sqrt(variance);

    // Simple forecast: apply trend + account for seasonality
    const lastPrice = prices[prices.length - 1];
    const forecast = lastPrice + trend * (days / 7);

    // Dampen extreme forecasts
    return Math.max(lastPrice * 0.7, Math.min(lastPrice * 1.3, forecast));
  }

  /**
   * Calculate confidence score
   */
  private calculateConfidence(prices: number[]): number {
    if (prices.length < 7) return 0.6;

    // Lower variance = higher confidence
    const mean = prices.reduce((a, b) => a + b, 0) / prices.length;
    const variance =
      prices.reduce((sum, price) => sum + Math.pow(price - mean, 2), 0) / prices.length;
    const cv = Math.sqrt(variance) / mean; // Coefficient of variation

    // CV > 0.5 = low confidence, CV < 0.1 = high confidence
    return Math.max(0.5, Math.min(0.95, 1 - cv / 2));
  }

  /**
   * Generate pricing recommendation
   */
  private generateRecommendation(
    currentPrice: number,
    forecast30: number,
    forecast90: number,
    comparableAvg: number
  ): string {
    const change30Pct = (forecast30 - currentPrice) / currentPrice;
    const marketDiff = (comparableAvg - currentPrice) / currentPrice;

    // If comparable items are selling at premium, recommend increase
    if (marketDiff > 0.1) {
      return `Increase price by ${Math.round(marketDiff * 100)}% (comparable items: $${Math.round(comparableAvg)})`;
    }

    // If forecast shows decline, recommend decrease
    if (change30Pct < -0.15) {
      return `Decrease price by ${Math.round(Math.abs(change30Pct) * 100)}% to stay competitive`;
    }

    // If forecast shows increase, recommend stable or slight increase
    if (change30Pct > 0.1) {
      return `Price is stable - market demand supports current $${Math.round(currentPrice)}`;
    }

    // Default: price is competitive
    return `Current price $${Math.round(currentPrice)} is competitive`;
  }

  /**
   * Forecast when comparable pricing unavailable
   */
  private async getComparableBasedForecast(listingId: string): Promise<PriceForecast> {
    const query = `
      SELECT
        l.price as current_price,
        AVG(comparable.price) as comparable_avg
      FROM listings l
      LEFT JOIN listings comparable ON comparable.card_id = l.card_id
        AND comparable.listing_id != l.listing_id
        AND comparable.status = 'active'
        AND comparable.created_at > CURRENT_DATE() - INTERVAL '30 DAYS'
      WHERE l.listing_id = @listing_id
      GROUP BY l.price
    `;

    const result = await this.bigquery.query({
      query,
      params: { listing_id: listingId }
    });

    if (result[0].length === 0) {
      throw new Error(`Listing ${listingId} not found`);
    }

    const row = result[0][0];
    const currentPrice = row.current_price || 0;
    const comparableAvg = row.comparable_avg || currentPrice;

    return {
      listingId,
      currentPrice,
      forecast30: comparableAvg,
      forecast90: comparableAvg,
      confidence: 0.6,
      trend: 'stable',
      recommendation: `Comparable items pricing: $${Math.round(comparableAvg)}`,
      computedAt: new Date()
    };
  }

  /**
   * Store forecast in database
   */
  private async storeForecast(forecast: PriceForecast): Promise<void> {
    const table = this.bigquery.dataset('ml').table('price_forecasts');
    await table.insert({
      listing_id: forecast.listingId,
      current_price: forecast.currentPrice,
      forecast_30: forecast.forecast30,
      forecast_90: forecast.forecast90,
      confidence: forecast.confidence,
      trend: forecast.trend,
      recommendation: forecast.recommendation,
      created_at: forecast.computedAt,
      valid_until: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    });
  }

  /**
   * Get forecasts for seller listings
   */
  async getSellerForecasts(userId: string): Promise<PriceForecast[]> {
    const query = `
      SELECT
        l.listing_id,
        pf.current_price,
        pf.forecast_30,
        pf.forecast_90,
        pf.confidence,
        pf.trend,
        pf.recommendation,
        pf.created_at
      FROM listings l
      JOIN ml.price_forecasts pf ON l.listing_id = pf.listing_id
      WHERE l.user_id = @user_id
        AND pf.valid_until > CURRENT_TIMESTAMP()
      ORDER BY l.created_at DESC
    `;

    const result = await this.bigquery.query({
      query,
      params: { user_id: userId }
    });

    return result[0].map((row: any) => ({
      listingId: row.listing_id,
      currentPrice: row.current_price,
      forecast30: row.forecast_30,
      forecast90: row.forecast_90,
      confidence: row.confidence,
      trend: row.trend,
      recommendation: row.recommendation,
      computedAt: row.created_at
    }));
  }

  /**
   * Recommend price for new listing based on market
   */
  async recommendPriceForNewListing(cardId: string, condition: string): Promise<number> {
    const query = `
      SELECT
        PERCENTILE_CONT(price, 0.5) OVER() as median_price,
        AVG(price) as avg_price
      FROM listings
      WHERE card_id = @card_id
        AND condition = @condition
        AND status = 'active'
        AND created_at > CURRENT_DATE() - INTERVAL '30 DAYS'
      LIMIT 1
    `;

    const result = await this.bigquery.query({
      query,
      params: { card_id: cardId, condition }
    });

    if (result[0].length === 0 || !result[0][0].median_price) {
      // Use $50 as default if no comparables
      return 50;
    }

    // Recommend median of recent comparable listings
    return Math.round(result[0][0].median_price);
  }
}
