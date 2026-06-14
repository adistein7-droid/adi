import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { loadOpenAIEnv, loadShopifyEnv, getRedactionList } from '../../../src/config/env.js';
import { ConfigError } from '../../../src/errors/map-to-exit-code.js';

function setEnv(vars: Record<string, string | undefined>) {
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) {
      delete process.env[k];
    } else {
      process.env[k] = v;
    }
  }
}

describe('loadOpenAIEnv [Story 1.5, FR47]', () => {
  let originalApiKey: string | undefined;

  beforeEach(() => {
    originalApiKey = process.env['OPENAI_API_KEY'];
  });

  afterEach(() => {
    setEnv({ OPENAI_API_KEY: originalApiKey });
  });

  it('returns env when OPENAI_API_KEY is set', () => {
    setEnv({ OPENAI_API_KEY: 'sk-test-key-12345678' });
    const env = loadOpenAIEnv();
    expect(env.OPENAI_API_KEY).toBe('sk-test-key-12345678');
  });

  it('uses default model when ADI_S_MODEL is not set', () => {
    setEnv({ OPENAI_API_KEY: 'sk-test-key-12345678', ADI_S_MODEL: undefined });
    const env = loadOpenAIEnv();
    expect(env.ADI_S_MODEL).toBe('gpt-5.4');
  });

  it('uses ADI_S_MODEL when set', () => {
    setEnv({ OPENAI_API_KEY: 'sk-test-key-12345678', ADI_S_MODEL: 'gpt-5.5' });
    const env = loadOpenAIEnv();
    expect(env.ADI_S_MODEL).toBe('gpt-5.5');
  });

  it('throws ConfigError when OPENAI_API_KEY is missing', () => {
    setEnv({ OPENAI_API_KEY: undefined });
    expect(() => loadOpenAIEnv()).toThrowError(ConfigError);
  });

  it('ConfigError message lists the missing key without revealing any value', () => {
    setEnv({ OPENAI_API_KEY: undefined });
    try {
      loadOpenAIEnv();
      expect.fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigError);
      const msg = (err as ConfigError).message;
      expect(msg).toContain('OPENAI_API_KEY');
      // Must not contain any actual secret value
      expect(msg).not.toContain('sk-');
    }
  });
});

describe('loadShopifyEnv [Story 1.5]', () => {
  const SHOPIFY_VARS = {
    SHOPIFY_STORE_DOMAIN: 'test.myshopify.com',
    SHOPIFY_ADMIN_API_ACCESS_TOKEN: 'shpat_test_token_12345',
    SHOPIFY_API_SECRET_KEY: 'test_secret_key_abcde',
  };

  let originals: Record<string, string | undefined> = {};

  beforeEach(() => {
    originals = Object.fromEntries(
      Object.keys(SHOPIFY_VARS).map((k) => [k, process.env[k]]),
    );
  });

  afterEach(() => {
    setEnv(originals);
  });

  it('returns env when all Shopify vars are set', () => {
    setEnv(SHOPIFY_VARS);
    const env = loadShopifyEnv();
    expect(env.SHOPIFY_STORE_DOMAIN).toBe('test.myshopify.com');
    expect(env.SHOPIFY_ADMIN_API_ACCESS_TOKEN).toBe('shpat_test_token_12345');
  });

  it('throws ConfigError listing all missing Shopify keys', () => {
    setEnv({
      SHOPIFY_STORE_DOMAIN: undefined,
      SHOPIFY_ADMIN_API_ACCESS_TOKEN: undefined,
      SHOPIFY_API_SECRET_KEY: undefined,
    });
    try {
      loadShopifyEnv();
      expect.fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigError);
      const msg = (err as ConfigError).message;
      expect(msg).toContain('SHOPIFY_STORE_DOMAIN');
      expect(msg).toContain('SHOPIFY_ADMIN_API_ACCESS_TOKEN');
      expect(msg).toContain('SHOPIFY_API_SECRET_KEY');
    }
  });
});

describe('getRedactionList [Decision 4 #4]', () => {
  let originals: Record<string, string | undefined> = {};

  beforeEach(() => {
    const keys = [
      'OPENAI_API_KEY',
      'SHOPIFY_ADMIN_API_ACCESS_TOKEN',
      'SHOPIFY_API_SECRET_KEY',
      'SHOPIFY_STOREFRONT_ACCESS_TOKEN',
      'HOSTINGER_FTP_PASSWORD',
      'HOSTINGER_SFTP_PASSWORD',
    ];
    originals = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  });

  afterEach(() => {
    setEnv(originals);
  });

  it('includes deploy and storefront secrets when set', () => {
    setEnv({
      OPENAI_API_KEY: 'sk-test-key-12345678',
      SHOPIFY_ADMIN_API_ACCESS_TOKEN: 'shpat_test_token_12345',
      SHOPIFY_API_SECRET_KEY: 'test_secret_key_abcde',
      SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'storefront_token_abcdef',
      HOSTINGER_FTP_PASSWORD: 'hostinger_ftp_secret',
      HOSTINGER_SFTP_PASSWORD: undefined,
    });
    const list = getRedactionList();
    expect(list).toContain('storefront_token_abcdef');
    expect(list).toContain('hostinger_ftp_secret');
  });

  it('skips secrets shorter than 8 characters', () => {
    setEnv({ HOSTINGER_FTP_PASSWORD: 'short' });
    expect(getRedactionList()).not.toContain('short');
  });
});
