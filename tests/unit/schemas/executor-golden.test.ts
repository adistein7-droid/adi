import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ExecutorInputSchema, ShopifyPayloadsSchema } from '../../../src/schemas/shopify.js';
import { buildExecutorInput } from '../../../src/pipeline/build-executor-input.js';
import type { ContentPackage } from '../../../src/schemas/content.js';
import type { ProductInputType } from '../../../src/schemas/shared.js';

const here = dirname(fileURLToPath(import.meta.url));
const inputPath = join(here, '../../fixtures/executor/golden-executor-input.json');
const outputPath = join(here, '../../fixtures/executor/golden-executor-output.json');

describe('ExecutorInputSchema [Story 6.2, AC1]', () => {
  it('accepts golden executor input fixture', async () => {
    const raw = await readFile(inputPath, 'utf8');
    const result = ExecutorInputSchema.safeParse(JSON.parse(raw));
    expect(result.success, JSON.stringify(result.error?.issues)).toBe(true);
  });

  it('buildExecutorInput assembles a valid ExecutorInput', async () => {
    const raw = JSON.parse(await readFile(inputPath, 'utf8')) as {
      contentPackage: ContentPackage;
      founderProducts: ProductInputType[];
    };
    const input = buildExecutorInput(
      raw.contentPackage,
      'pass',
      'elena-voss',
      raw.founderProducts,
      { defaultVendor: 'Guzmmelier', artistCollectionPrefix: 'artist', metafieldNamespace: 'adi_s' },
    );
    expect(input.artistSlug).toBe('elena-voss');
    expect(input.qaReport.status).toBe('pass');
    expect(input.founderProducts).toHaveLength(2);
    expect(input.shopifyConfig.metafieldNamespace).toBe('adi_s');
  });

  it('buildExecutorInput rejects blocked qaStatus via type', () => {
    // 'blocked' is excluded from ExecutorInputSchema.qaReport.status on purpose
    // (the gate assertExecutorAllowedByQA prevents ever reaching here with blocked).
    // Validate that the schema only accepts 'pass' | 'warning'.
    const result = ExecutorInputSchema.safeParse({
      contentPackage: {},
      qaReport: { status: 'blocked' },
      artistSlug: 'x',
      founderProducts: [],
      shopifyConfig: { defaultVendor: 'x', artistCollectionPrefix: 'x', metafieldNamespace: 'x' },
    });
    expect(result.success).toBe(false);
  });
});

describe('ShopifyPayloadsSchema [Story 6.2, NFR3 + AC1]', () => {
  it('accepts golden executor output fixture', async () => {
    const raw = await readFile(outputPath, 'utf8');
    const result = ShopifyPayloadsSchema.safeParse(JSON.parse(raw));
    expect(result.success, JSON.stringify(result.error?.issues)).toBe(true);
  });

  it('golden output contains no API secrets', async () => {
    const raw = await readFile(outputPath, 'utf8');
    // Confirm no token/key patterns appear in the output (NFR3)
    expect(raw).not.toMatch(/shpat_|sk-|token|secret|password/i);
  });

  it('price is null for contact_for_price products', async () => {
    const raw = await readFile(outputPath, 'utf8');
    const payloads = ShopifyPayloadsSchema.parse(JSON.parse(raw));
    const cfp = payloads.products.find((p) => p.purchaseMode === 'contact_for_price');
    expect(cfp).toBeDefined();
    expect(cfp?.price).toBeNull();
  });

  it('price is a decimal string for priced products', async () => {
    const raw = await readFile(outputPath, 'utf8');
    const payloads = ShopifyPayloadsSchema.parse(JSON.parse(raw));
    const priced = payloads.products.find((p) => p.purchaseMode === 'priced');
    expect(priced).toBeDefined();
    expect(priced?.price).toMatch(/^\d+\.\d{2}$/);
  });

  it('every product has a product_slug metafield (idempotency key)', async () => {
    const raw = await readFile(outputPath, 'utf8');
    const payloads = ShopifyPayloadsSchema.parse(JSON.parse(raw));
    for (const product of payloads.products) {
      const slugMeta = product.metafields.find((m) => m.key === 'product_slug');
      expect(slugMeta).toBeDefined();
      expect(slugMeta?.value).toBe(product.productSlug);
    }
  });

  it('series collection handle uses artistSlug--groupSlug convention', async () => {
    const raw = await readFile(outputPath, 'utf8');
    const payloads = ShopifyPayloadsSchema.parse(JSON.parse(raw));
    const series = payloads.seriesCollections.find((c) => c.handle.includes('summer-bronze'));
    expect(series?.handle).toBe('elena-voss--summer-bronze');
  });
});
