import { ConfigError } from '../errors/map-to-exit-code.js';

/**
 * Required credentials per command category.
 * Loaded from process.env, which is populated by `node --env-file=.env` (no dotenv).
 * [AR3, Story 1.5, FR47, NFR2]
 */

export interface OpenAIEnv {
  OPENAI_API_KEY: string;
  ADI_S_MODEL: string;
}

export interface ShopifyEnv {
  SHOPIFY_STORE_DOMAIN: string;
  SHOPIFY_ADMIN_API_ACCESS_TOKEN: string;
  SHOPIFY_API_SECRET_KEY: string;
}

const DEFAULT_MODEL = 'gpt-5.4';

/**
 * Validates and returns OpenAI credentials from process.env.
 * Throws `ConfigError` with a list of missing keys if any are absent.
 * Never prints secret values in error messages.
 */
export function loadOpenAIEnv(): OpenAIEnv {
  const missing: string[] = [];

  const apiKey = process.env['OPENAI_API_KEY'];
  if (!apiKey) missing.push('OPENAI_API_KEY');

  if (missing.length > 0) {
    throw new ConfigError('env', [
      `Missing required environment variables: ${missing.join(', ')}`,
      'Ensure these are set in your .env file and you are running with node --env-file=.env',
    ]);
  }

  return {
    OPENAI_API_KEY: apiKey!,
    ADI_S_MODEL: process.env['ADI_S_MODEL'] ?? DEFAULT_MODEL,
  };
}

/**
 * Validates and returns Shopify credentials from process.env.
 * Throws `ConfigError` with a list of missing keys if any are absent.
 */
export function loadShopifyEnv(): ShopifyEnv {
  const missing: string[] = [];

  const storeDomain = process.env['SHOPIFY_STORE_DOMAIN'];
  const accessToken = process.env['SHOPIFY_ADMIN_API_ACCESS_TOKEN'];
  const secretKey = process.env['SHOPIFY_API_SECRET_KEY'];

  if (!storeDomain) missing.push('SHOPIFY_STORE_DOMAIN');
  if (!accessToken) missing.push('SHOPIFY_ADMIN_API_ACCESS_TOKEN');
  if (!secretKey) missing.push('SHOPIFY_API_SECRET_KEY');

  if (missing.length > 0) {
    throw new ConfigError('env', [
      `Missing required environment variables: ${missing.join(', ')}`,
      'Ensure these are set in your .env file and you are running with node --env-file=.env',
    ]);
  }

  return {
    SHOPIFY_STORE_DOMAIN: storeDomain!,
    SHOPIFY_ADMIN_API_ACCESS_TOKEN: accessToken!,
    SHOPIFY_API_SECRET_KEY: secretKey!,
  };
}

/**
 * Returns a list of all loaded env values that should be redacted from logs.
 * Only values ≥8 characters are included to avoid false positives on short test values.
 * [Decision 4 #4]
 */
export function getRedactionList(): string[] {
  const candidates = [
    process.env['OPENAI_API_KEY'],
    process.env['SHOPIFY_ADMIN_API_ACCESS_TOKEN'],
    process.env['SHOPIFY_API_SECRET_KEY'],
    process.env['SHOPIFY_STOREFRONT_ACCESS_TOKEN'],
    process.env['HOSTINGER_FTP_PASSWORD'],
    process.env['HOSTINGER_SFTP_PASSWORD'],
  ];

  return candidates.filter((v): v is string => typeof v === 'string' && v.length >= 8);
}
