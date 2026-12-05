import { BigQuery } from '@google-cloud/bigquery';
import Redis from 'ioredis';
import { Logger } from '../../utils/logger';

export interface Translation {
  key: string;
  language: string;
  value: string;
  context?: string;
  plural?: string;
}

/**
 * Localization & i18n Service
 * Support 40+ languages with dynamic translation management
 */
export class I18nService {
  private logger = new Logger('I18nService');
  private bigquery: BigQuery;
  private redis: Redis;

  // Supported languages
  private readonly SUPPORTED_LANGUAGES = [
    'en', 'es', 'fr', 'de', 'it', 'pt', 'nl', 'sv', 'no', 'da',
    'pl', 'ru', 'tr', 'el', 'cs', 'ja', 'zh-CN', 'zh-TW', 'ko',
    'hi', 'bn', 'th', 'vi', 'fil', 'ar', 'he', 'fa', 'ur',
    'uk', 'ro', 'hu', 'sk', 'sl', 'bg', 'hr', 'lt', 'lv'
  ];

  // RTL languages
  private readonly RTL_LANGUAGES = ['ar', 'he', 'fa', 'ur'];

  constructor(projectId: string, redisUrl: string) {
    this.bigquery = new BigQuery({ projectId });
    this.redis = new Redis(redisUrl);
  }

  /**
   * Get translation by key
   */
  async getTranslation(key: string, language: string, context?: string): Promise<string> {
    const cacheKey = `translation:${key}:${language}${context ? `:${context}` : ''}`;

    try {
      const cached = await this.redis.get(cacheKey);
      if (cached) {
        return cached;
      }
    } catch (err) {
      this.logger.debug(`Cache miss for translation ${key}`);
    }

    // Normalize language (en-US → en)
    const normalizedLang = language.split('-')[0];

    const query = `
      SELECT value
      FROM global.translations
      WHERE key = @key
        AND language = @language
        ${context ? 'AND context = @context' : ''}
      LIMIT 1
    `;

    const params: any = { key, language: normalizedLang };
    if (context) params.context = context;

    const result = await this.bigquery.query({ query, params });

    if (result[0].length > 0) {
      const value = result[0][0].value;
      await this.redis.setex(cacheKey, 86400, value); // 24h cache
      return value;
    }

    // Fallback to English
    if (normalizedLang !== 'en') {
      return this.getTranslation(key, 'en', context);
    }

    // No translation found
    this.logger.warn(`Translation not found: ${key} (${language})`);
    return key; // Return key as fallback
  }

  /**
   * Get all translations for language
   */
  async getTranslationsByLanguage(language: string): Promise<Record<string, string>> {
    const cacheKey = `translations:${language}`;

    try {
      const cached = await this.redis.get(cacheKey);
      if (cached) {
        return JSON.parse(cached);
      }
    } catch (err) {
      this.logger.debug(`Cache miss for language ${language}`);
    }

    const normalizedLang = language.split('-')[0];

    const query = `
      SELECT key, value
      FROM global.translations
      WHERE language = @language
      ORDER BY key
    `;

    const result = await this.bigquery.query({
      query,
      params: { language: normalizedLang }
    });

    const translations: Record<string, string> = {};
    result[0].forEach((row: any) => {
      translations[row.key] = row.value;
    });

    await this.redis.setex(cacheKey, 86400, JSON.stringify(translations));

    return translations;
  }

  /**
   * Check if language is RTL (Right-to-Left)
   */
  isRTL(language: string): boolean {
    const normalizedLang = language.split('-')[0];
    return this.RTL_LANGUAGES.includes(normalizedLang);
  }

  /**
   * Get supported languages
   */
  getSupportedLanguages(): string[] {
    return this.SUPPORTED_LANGUAGES;
  }

  /**
   * Format date for language/region
   */
  formatDate(date: Date, language: string, format: 'short' | 'long' = 'short'): string {
    const localeStr = language.replace('_', '-');

    try {
      const options: Intl.DateTimeFormatOptions = format === 'long'
        ? { year: 'numeric', month: 'long', day: 'numeric' }
        : { year: 'numeric', month: '2-digit', day: '2-digit' };

      return new Intl.DateTimeFormat(localeStr, options).format(date);
    } catch (err) {
      this.logger.error(`Failed to format date for ${language}:`, err);
      return date.toISOString().split('T')[0];
    }
  }

  /**
   * Format time for language/region
   */
  formatTime(date: Date, language: string): string {
    const localeStr = language.replace('_', '-');

    try {
      return new Intl.DateTimeFormat(localeStr, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      }).format(date);
    } catch (err) {
      this.logger.error(`Failed to format time for ${language}:`, err);
      return date.toLocaleTimeString();
    }
  }

  /**
   * Format number for language/region
   */
  formatNumber(value: number, language: string, decimals?: number): string {
    const localeStr = language.replace('_', '-');

    try {
      return new Intl.NumberFormat(localeStr, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      }).format(value);
    } catch (err) {
      this.logger.error(`Failed to format number for ${language}:`, err);
      return value.toString();
    }
  }

  /**
   * Get language name in target language
   */
  async getLanguageName(languageCode: string, inLanguage: string): Promise<string> {
    const key = `language.${languageCode}`;
    return this.getTranslation(key, inLanguage);
  }

  /**
   * Detect language from Accept-Language header
   */
  detectLanguage(acceptLanguageHeader: string): string {
    const languages = acceptLanguageHeader
      .split(',')
      .map((lang) => ({
        lang: lang.split(';')[0].trim(),
        quality: parseFloat(lang.split('q=')[1] || '1')
      }))
      .sort((a, b) => b.quality - a.quality);

    for (const { lang } of languages) {
      const normalizedLang = lang.split('-')[0];
      if (this.SUPPORTED_LANGUAGES.includes(normalizedLang)) {
        return normalizedLang;
      }
    }

    return 'en'; // Default
  }

  /**
   * Add translation (admin)
   */
  async addTranslation(translation: Translation): Promise<void> {
    const table = this.bigquery.dataset('global').table('translations');

    await table.insert({
      key: translation.key,
      language: translation.language,
      value: translation.value,
      context: translation.context,
      plural: translation.plural,
      version: 1,
      created_at: new Date()
    });

    // Clear cache
    const cacheKey = `translation:${translation.key}:${translation.language}${translation.context ? `:${translation.context}` : ''}`;
    await this.redis.del(cacheKey);
    await this.redis.del(`translations:${translation.language}`);

    this.logger.info(`Added translation: ${translation.key} (${translation.language})`);
  }

  /**
   * Close connection
   */
  async close(): Promise<void> {
    await this.redis.quit();
  }
}
