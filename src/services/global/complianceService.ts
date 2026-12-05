import { BigQuery } from '@google-cloud/bigquery';
import { Logger } from '../../utils/logger';

export interface ConsentRecord {
  userId: string;
  consentType: 'gdpr' | 'ccpa' | 'marketing' | 'analytics' | 'cookies';
  granted: boolean;
  timestamp: Date;
  ipAddress: string;
  country: string;
}

export interface ComplianceRequirements {
  country: string;
  gdprCompliant: boolean;
  ccpaCompliant: boolean;
  lgpdCompliant: boolean;
  piplCompliant: boolean;
  dataLocalizationRequired: boolean;
  consentRequired: boolean;
  ageVerificationRequired: boolean;
  minimumAge: number;
}

/**
 * Regional Compliance Service
 * Manages GDPR, CCPA, LGPD, PIPL, and other regional regulations
 */
export class ComplianceService {
  private logger = new Logger('ComplianceService');
  private bigquery: BigQuery;

  constructor(projectId: string) {
    this.bigquery = new BigQuery({ projectId });
  }

  /**
   * Get compliance requirements for country
   */
  async getComplianceRequirements(countryCode: string): Promise<ComplianceRequirements> {
    const query = `
      SELECT
        country_code,
        gdpr_compliant,
        ccpa_compliant,
        lgpd_compliant,
        pipl_compliant,
        data_localization_required,
        consent_required,
        age_verification_required,
        minimum_age
      FROM global.compliance_requirements
      WHERE country_code = @country_code
      LIMIT 1
    `;

    const result = await this.bigquery.query({
      query,
      params: { country_code: countryCode }
    });

    if (result[0].length === 0) {
      // Default compliance
      return {
        country: countryCode,
        gdprCompliant: false,
        ccpaCompliant: false,
        lgpdCompliant: false,
        piplCompliant: false,
        dataLocalizationRequired: false,
        consentRequired: false,
        ageVerificationRequired: true,
        minimumAge: 13
      };
    }

    const row = result[0][0];
    return {
      country: row.country_code,
      gdprCompliant: row.gdpr_compliant,
      ccpaCompliant: row.ccpa_compliant,
      lgpdCompliant: row.lgpd_compliant,
      piplCompliant: row.pipl_compliant,
      dataLocalizationRequired: row.data_localization_required,
      consentRequired: row.consent_required,
      ageVerificationRequired: row.age_verification_required,
      minimumAge: row.minimum_age
    };
  }

  /**
   * Record user consent
   */
  async recordConsent(consent: ConsentRecord): Promise<void> {
    const table = this.bigquery.dataset('global').table('consent_records');

    await table.insert({
      user_id: consent.userId,
      consent_type: consent.consentType,
      granted: consent.granted,
      timestamp: consent.timestamp,
      ip_address: consent.ipAddress,
      country: consent.country,
      created_at: new Date()
    });

    this.logger.info(`Recorded consent: ${consent.userId} (${consent.consentType})`);
  }

  /**
   * Check if user has given consent
   */
  async hasConsent(userId: string, consentType: string, country: string): Promise<boolean> {
    const requirements = await this.getComplianceRequirements(country);

    if (!requirements.consentRequired) {
      return true; // No consent required
    }

    const query = `
      SELECT granted
      FROM global.consent_records
      WHERE user_id = @user_id
        AND consent_type = @consent_type
      ORDER BY timestamp DESC
      LIMIT 1
    `;

    const result = await this.bigquery.query({
      query,
      params: {
        user_id: userId,
        consent_type: consentType
      }
    });

    if (result[0].length === 0) {
      return false;
    }

    return result[0][0].granted === true;
  }

  /**
   * GDPR: Right to be forgotten (delete user data)
   */
  async deleteUserData(userId: string): Promise<void> {
    this.logger.info(`Deleting user data for GDPR: ${userId}`);

    // Delete from multiple tables
    const queries = [
      `DELETE FROM users WHERE id = @user_id`,
      `DELETE FROM transactions WHERE user_id = @user_id`,
      `DELETE FROM listings WHERE user_id = @user_id`,
      `DELETE FROM user_events WHERE user_id = @user_id`,
      `DELETE FROM consent_records WHERE user_id = @user_id`,
      `DELETE FROM user_sessions WHERE user_id = @user_id`
    ];

    for (const query of queries) {
      try {
        await this.bigquery.query({
          query,
          params: { user_id: userId }
        });
      } catch (err) {
        this.logger.error(`Failed to delete user data: ${query}`, err);
      }
    }

    this.logger.info(`User data deleted: ${userId}`);
  }

  /**
   * GDPR: Export user data (data portability)
   */
  async exportUserData(userId: string): Promise<Record<string, any>> {
    this.logger.info(`Exporting user data for GDPR: ${userId}`);

    const userQuery = `SELECT * FROM users WHERE id = @user_id LIMIT 1`;
    const transactionsQuery = `SELECT * FROM transactions WHERE user_id = @user_id`;
    const listingsQuery = `SELECT * FROM listings WHERE user_id = @user_id`;
    const eventsQuery = `SELECT * FROM user_events WHERE user_id = @user_id`;

    const [userResult, transResult, listResult, eventResult] = await Promise.all([
      this.bigquery.query({ query: userQuery, params: { user_id: userId } }),
      this.bigquery.query({ query: transactionsQuery, params: { user_id: userId } }),
      this.bigquery.query({ query: listingsQuery, params: { user_id: userId } }),
      this.bigquery.query({ query: eventsQuery, params: { user_id: userId } })
    ]);

    return {
      user: userResult[0][0] || {},
      transactions: transResult[0] || [],
      listings: listResult[0] || [],
      events: eventResult[0] || [],
      exportedAt: new Date(),
      dataFormat: 'JSON'
    };
  }

  /**
   * CCPA: Right to opt-out (do not sell/share data)
   */
  async recordOptOut(userId: string, country: string): Promise<void> {
    const table = this.bigquery.dataset('global').table('opt_outs');

    await table.insert({
      user_id: userId,
      country,
      opt_out_type: 'do_not_sell',
      created_at: new Date()
    });

    this.logger.info(`Recorded opt-out: ${userId} (${country})`);
  }

  /**
   * Check if user opted out
   */
  async isOptedOut(userId: string): Promise<boolean> {
    const query = `
      SELECT COUNT(*) as count
      FROM global.opt_outs
      WHERE user_id = @user_id
        AND created_at > CURRENT_TIMESTAMP() - INTERVAL '1 YEAR'
      LIMIT 1
    `;

    const result = await this.bigquery.query({
      query,
      params: { user_id: userId }
    });

    return (result[0][0]?.count || 0) > 0;
  }

  /**
   * Age verification (COPPA for US <13, GDPR for EU <16)
   */
  async verifyAge(age: number, country: string): Promise<boolean> {
    const requirements = await this.getComplianceRequirements(country);

    return age >= requirements.minimumAge;
  }

  /**
   * Check data localization requirement
   */
  async requiresDataLocalization(country: string): Promise<boolean> {
    const requirements = await this.getComplianceRequirements(country);
    return requirements.dataLocalizationRequired;
  }

  /**
   * Log compliance audit trail
   */
  async logAuditTrail(userId: string, action: string, details: Record<string, any>): Promise<void> {
    const table = this.bigquery.dataset('global').table('audit_logs');

    await table.insert({
      user_id: userId,
      action,
      details: JSON.stringify(details),
      created_at: new Date(),
      timestamp: new Date()
    });
  }

  /**
   * Get compliance status report
   */
  async getComplianceReport(country: string): Promise<Record<string, any>> {
    const requirements = await this.getComplianceRequirements(country);

    return {
      country,
      compliance: {
        gdpr: requirements.gdprCompliant,
        ccpa: requirements.ccpaCompliant,
        lgpd: requirements.lgpdCompliant,
        pipl: requirements.piplCompliant
      },
      requirements: {
        consentRequired: requirements.consentRequired,
        dataLocalizationRequired: requirements.dataLocalizationRequired,
        ageVerification: requirements.ageVerificationRequired,
        minimumAge: requirements.minimumAge
      },
      actions: {
        recordConsent: requirements.consentRequired,
        exportData: true,
        deleteData: true,
        optOut: requirements.ccpaCompliant
      }
    };
  }
}
