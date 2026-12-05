-- Phase 22: Global Expansion
-- Creates schema for multi-currency, i18n, compliance, and regional support

-- Regions & Countries
CREATE TABLE IF NOT EXISTS global.regions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code VARCHAR(2) UNIQUE NOT NULL,
  country_name VARCHAR(100) NOT NULL,
  region_code VARCHAR(10),
  currency_code VARCHAR(3) NOT NULL,
  primary_language VARCHAR(5) NOT NULL,
  timezone VARCHAR(50),
  gdpr_compliant BOOLEAN DEFAULT FALSE,
  ccpa_compliant BOOLEAN DEFAULT FALSE,
  lgpd_compliant BOOLEAN DEFAULT FALSE,
  pipl_compliant BOOLEAN DEFAULT FALSE,
  payment_methods JSONB,
  supported_languages JSONB,
  tax_rates JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Currencies
CREATE TABLE IF NOT EXISTS global.currencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(3) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,
  symbol VARCHAR(5),
  decimals INTEGER DEFAULT 2,
  region VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Exchange Rates
CREATE TABLE IF NOT EXISTS global.exchange_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_currency VARCHAR(3) NOT NULL,
  to_currency VARCHAR(3) NOT NULL,
  rate DECIMAL(18,8) NOT NULL,
  source VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_currencies (from_currency, to_currency),
  INDEX idx_created_date (created_at)
);

-- Translations
CREATE TABLE IF NOT EXISTS global.translations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key VARCHAR(255) NOT NULL,
  language VARCHAR(5) NOT NULL,
  value TEXT NOT NULL,
  context VARCHAR(100),
  plural TEXT,
  version INTEGER DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(key, language, context),
  INDEX idx_language_key (language, key)
);

-- User Localization Preferences
CREATE TABLE IF NOT EXISTS global.user_localization (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  language VARCHAR(5),
  currency_code VARCHAR(3),
  country_code VARCHAR(2),
  timezone VARCHAR(50),
  date_format VARCHAR(10),
  time_format VARCHAR(10),
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id)
);

-- Compliance Requirements
CREATE TABLE IF NOT EXISTS global.compliance_requirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code VARCHAR(2) UNIQUE NOT NULL,
  gdpr_compliant BOOLEAN DEFAULT FALSE,
  ccpa_compliant BOOLEAN DEFAULT FALSE,
  lgpd_compliant BOOLEAN DEFAULT FALSE,
  pipl_compliant BOOLEAN DEFAULT FALSE,
  appi_compliant BOOLEAN DEFAULT FALSE,
  data_localization_required BOOLEAN DEFAULT FALSE,
  consent_required BOOLEAN DEFAULT FALSE,
  age_verification_required BOOLEAN DEFAULT TRUE,
  minimum_age INTEGER DEFAULT 13,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Consent Records
CREATE TABLE IF NOT EXISTS global.consent_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  consent_type VARCHAR(50),
  granted BOOLEAN,
  timestamp TIMESTAMP,
  ip_address VARCHAR(45),
  country VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_consent (user_id, consent_type),
  INDEX idx_created_date (created_at)
);

-- Opt-Out Records (CCPA)
CREATE TABLE IF NOT EXISTS global.opt_outs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  country VARCHAR(100),
  opt_out_type VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_country (user_id, country)
);

-- Audit Logs (Compliance)
CREATE TABLE IF NOT EXISTS global.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  action VARCHAR(255),
  details JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  timestamp TIMESTAMP,
  INDEX idx_user_action (user_id, action),
  INDEX idx_created_date (created_at)
);

-- Tax Calculations
CREATE TABLE IF NOT EXISTS global.tax_calculations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  country VARCHAR(100),
  amount DECIMAL(18,2),
  tax_amount DECIMAL(18,2),
  tax_rate DECIMAL(5,4),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_date (user_id, created_at)
);

-- Regional Analytics
CREATE TABLE IF NOT EXISTS global.regional_analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code VARCHAR(2),
  date DATE,
  active_users INTEGER,
  transactions INTEGER,
  revenue DECIMAL(18,2),
  currency VARCHAR(3),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_country_date (country_code, date)
);

-- Payment Methods by Region
CREATE TABLE IF NOT EXISTS global.payment_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code VARCHAR(2),
  method_name VARCHAR(50),
  provider VARCHAR(100),
  supported BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_country (country_code)
);

-- Support Localization
CREATE TABLE IF NOT EXISTS global.support_teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code VARCHAR(2),
  language VARCHAR(5),
  region VARCHAR(50),
  support_hours_start VARCHAR(5),
  support_hours_end VARCHAR(5),
  phone_number VARCHAR(20),
  email VARCHAR(100),
  timezone VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_country_language (country_code, language)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_global_regions_code ON global.regions(country_code);
CREATE INDEX IF NOT EXISTS idx_global_currencies_code ON global.currencies(code);
CREATE INDEX IF NOT EXISTS idx_global_translations_lang ON global.translations(language);
CREATE INDEX IF NOT EXISTS idx_global_exchange_rates_pair ON global.exchange_rates(from_currency, to_currency);

-- Insert sample data
INSERT INTO global.currencies (code, name, symbol, decimals) VALUES
('USD', 'US Dollar', '$', 2),
('EUR', 'Euro', '€', 2),
('GBP', 'British Pound', '£', 2),
('JPY', 'Japanese Yen', '¥', 0),
('CNY', 'Chinese Yuan', '¥', 2),
('INR', 'Indian Rupee', '₹', 2),
('AUD', 'Australian Dollar', '$', 2),
('CAD', 'Canadian Dollar', '$', 2),
('CHF', 'Swiss Franc', 'CHF', 2),
('SEK', 'Swedish Krona', 'kr', 2)
ON CONFLICT (code) DO NOTHING;

INSERT INTO global.regions (country_code, country_name, currency_code, primary_language, timezone, gdpr_compliant) VALUES
('US', 'United States', 'USD', 'en', 'America/New_York', FALSE),
('CA', 'Canada', 'CAD', 'en', 'America/Toronto', TRUE),
('GB', 'United Kingdom', 'GBP', 'en', 'Europe/London', TRUE),
('DE', 'Germany', 'EUR', 'de', 'Europe/Berlin', TRUE),
('FR', 'France', 'EUR', 'fr', 'Europe/Paris', TRUE),
('JP', 'Japan', 'JPY', 'ja', 'Asia/Tokyo', FALSE),
('CN', 'China', 'CNY', 'zh-CN', 'Asia/Shanghai', FALSE),
('IN', 'India', 'INR', 'hi', 'Asia/Kolkata', FALSE),
('AU', 'Australia', 'AUD', 'en', 'Australia/Sydney', FALSE),
('BR', 'Brazil', 'BRL', 'pt', 'America/Sao_Paulo', TRUE)
ON CONFLICT (country_code) DO NOTHING;

INSERT INTO global.compliance_requirements (country_code, gdpr_compliant, ccpa_compliant, lgpd_compliant, minimum_age) VALUES
('US', FALSE, TRUE, FALSE, 13),
('CA', TRUE, FALSE, FALSE, 13),
('GB', TRUE, FALSE, FALSE, 16),
('DE', TRUE, FALSE, FALSE, 16),
('FR', TRUE, FALSE, FALSE, 16),
('JP', FALSE, FALSE, FALSE, 18),
('CN', FALSE, FALSE, TRUE, 18),
('IN', FALSE, FALSE, FALSE, 18),
('AU', FALSE, FALSE, FALSE, 13),
('BR', FALSE, FALSE, TRUE, 18)
ON CONFLICT (country_code) DO NOTHING;
