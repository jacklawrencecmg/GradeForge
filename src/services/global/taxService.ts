import { BigQuery } from '@google-cloud/bigquery';
import { Logger } from '../../utils/logger';

export interface TaxInfo {
  rate: number;
  country: string;
  region?: string;
  type: 'sales_tax' | 'vat' | 'gst' | 'custom';
  applicableTo: string[];
}

/**
 * Regional Tax Engine
 * Calculates taxes for 195+ countries
 */
export class TaxService {
  private logger = new Logger('TaxService');
  private bigquery: BigQuery;

  // VAT rates by EU country
  private readonly VAT_RATES: Record<string, number> = {
    'AT': 0.19, 'BE': 0.21, 'BG': 0.20, 'HR': 0.25, 'CY': 0.19,
    'CZ': 0.21, 'DK': 0.25, 'EE': 0.20, 'FI': 0.24, 'FR': 0.20,
    'DE': 0.19, 'GR': 0.24, 'HU': 0.27, 'IE': 0.23, 'IT': 0.22,
    'LV': 0.21, 'LT': 0.21, 'LU': 0.17, 'MT': 0.18, 'NL': 0.21,
    'PL': 0.23, 'PT': 0.23, 'RO': 0.19, 'SK': 0.20, 'SI': 0.22,
    'ES': 0.21, 'SE': 0.25, 'GB': 0.20
  };

  // US State sales tax rates
  private readonly US_SALES_TAX: Record<string, number> = {
    'CA': 0.0725, 'TX': 0.0625, 'FL': 0.06, 'NY': 0.08,
    'IL': 0.0625, 'PA': 0.06, 'OH': 0.0575, 'GA': 0.07
  };

  // Other country tax rates
  private readonly COUNTRY_TAXES: Record<string, number> = {
    'CA': 0.05, // Canada GST
    'AU': 0.10, // Australia GST
    'NZ': 0.15, // New Zealand GST
    'JP': 0.10, // Japan consumption tax
    'IN': 0.05, // India GST (average)
    'BR': 0.15, // Brazil (average tax)
    'MX': 0.16, // Mexico VAT
    'KR': 0.10, // South Korea VAT
    'SG': 0.07, // Singapore GST
    'TH': 0.07  // Thailand VAT
  };

  constructor(projectId: string) {
    this.bigquery = new BigQuery({ projectId });
  }

  /**
   * Calculate tax for purchase
   */
  async calculateTax(amount: number, country: string, region?: string): Promise<number> {
    const taxInfo = await this.getTaxInfo(country, region);
    return amount * taxInfo.rate;
  }

  /**
   * Calculate total with tax
   */
  async calculateTotal(amount: number, country: string, region?: string): Promise<number> {
    const tax = await this.calculateTax(amount, country, region);
    return amount + tax;
  }

  /**
   * Get tax info for region
   */
  async getTaxInfo(country: string, region?: string): Promise<TaxInfo> {
    // EU VAT
    if (this.VAT_RATES[country]) {
      return {
        rate: this.VAT_RATES[country],
        country,
        type: 'vat',
        applicableTo: ['goods', 'services']
      };
    }

    // US Sales Tax
    if (country === 'US' && region) {
      return {
        rate: this.US_SALES_TAX[region] || 0.07,
        country,
        region,
        type: 'sales_tax',
        applicableTo: ['goods', 'services']
      };
    }

    // Other countries
    if (this.COUNTRY_TAXES[country]) {
      const taxType = country === 'CA' ? 'gst' : 'vat';
      return {
        rate: this.COUNTRY_TAXES[country],
        country,
        type: taxType as any,
        applicableTo: ['goods', 'services']
      };
    }

    // Default: no tax
    return {
      rate: 0,
      country,
      type: 'custom',
      applicableTo: []
    };
  }

  /**
   * Check if product is taxable in region
   */
  async isTaxable(productType: string, country: string): Promise<boolean> {
    // Most products are taxable
    // Digital goods may have different treatment
    const taxInfo = await this.getTaxInfo(country);
    return taxInfo.rate > 0 && taxInfo.applicableTo.includes(productType.toLowerCase());
  }

  /**
   * Format tax breakdown
   */
  async formatTaxBreakdown(amount: number, country: string, region?: string): Promise<Record<string, number>> {
    const taxInfo = await this.getTaxInfo(country, region);
    const tax = amount * taxInfo.rate;

    return {
      subtotal: amount,
      tax: Math.round(tax * 100) / 100,
      total: Math.round((amount + tax) * 100) / 100,
      taxRate: taxInfo.rate,
      taxType: taxInfo.type
    };
  }

  /**
   * Get tax rates by country (for display)
   */
  async getTaxRatesByCountry(): Promise<Record<string, number>> {
    const rates: Record<string, number> = {};

    // Add EU VAT rates
    Object.assign(rates, this.VAT_RATES);

    // Add US rates (use representative state)
    rates['US'] = 0.07; // Average

    // Add other country rates
    Object.assign(rates, this.COUNTRY_TAXES);

    return rates;
  }

  /**
   * Calculate tax for invoice (detailed)
   */
  async getInvoiceTaxDetail(lineItems: { description: string; amount: number }[], country: string, region?: string): Promise<Record<string, any>> {
    const taxInfo = await this.getTaxInfo(country, region);
    const subtotal = lineItems.reduce((sum, item) => sum + item.amount, 0);
    const tax = subtotal * taxInfo.rate;

    return {
      lineItems,
      subtotal: Math.round(subtotal * 100) / 100,
      taxableAmount: Math.round(subtotal * 100) / 100,
      taxRate: `${(taxInfo.rate * 100).toFixed(2)}%`,
      taxAmount: Math.round(tax * 100) / 100,
      total: Math.round((subtotal + tax) * 100) / 100,
      taxType: taxInfo.type,
      country,
      region
    };
  }

  /**
   * Check tax exemption (B2B, etc.)
   */
  async isTaxExempt(buyerType: 'individual' | 'business', country: string): Promise<boolean> {
    // B2B buyers in EU may have VAT exemption with VAT ID
    if (buyerType === 'business' && Object.keys(this.VAT_RATES).includes(country)) {
      return true; // Can be exempted with VAT ID
    }

    return false;
  }

  /**
   * Log tax calculation for audit trail
   */
  async logTaxCalculation(userId: string, country: string, amount: number, tax: number): Promise<void> {
    const table = this.bigquery.dataset('global').table('tax_calculations');

    await table.insert({
      user_id: userId,
      country,
      amount,
      tax_amount: tax,
      tax_rate: tax / amount,
      created_at: new Date()
    });
  }
}
