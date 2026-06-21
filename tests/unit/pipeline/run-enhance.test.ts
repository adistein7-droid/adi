import { describe, it, expect, beforeEach } from 'vitest';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type OpenAI from 'openai';
import { runEnhance } from '../../../src/pipeline/run-enhance.js';
import { InMemoryShopifyClient } from '../../../src/shopify/client-memory.js';
import { Logger } from '../../../src/logging/logger.js';
import type { BrandRules } from '../../../src/schemas/brand-rules.js';
import type { ExistingProduct } from '../../../src/schemas/enhance.js';

const brandRules: BrandRules = {
  voicePrinciples: ['Premium, never generic'],
  bannedPhrases: [],
  requiredCapabilities: [],
};

/** OpenAI stub that returns a fixed improved listing. */
function stubOpenAI(): Pick<OpenAI, 'responses'> {
  return {
    responses: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      parse: async () =>
        ({
          output_parsed: {
            title: 'Improved Title',
            description: '<p>Improved description.</p>',
            seo: { metaTitle: 'Meta', metaDescription: 'Meta desc', tags: ['art'] },
          },
        }) as any,
    },
  } as unknown as Pick<OpenAI, 'responses'>;
}

function product(overrides: Partial<ExistingProduct>): ExistingProduct {
  return {
    id: 'gid://shopify/Product/1',
    title: 'Old Title',
    descriptionHtml: '<p>old</p>',
    vendor: 'Itzik Mevorah',
    productType: 'Art',
    status: 'DRAFT',
    purchaseMode: 'contact_for_price',
    price: null,
    medium: null,
    dimensions: null,
    editionInfo: null,
    artistName: 'Itzik Mevorah',
    imageUrls: [],
    hasOriginalBackup: false,
    ...overrides,
  };
}

describe('runEnhance [Epic 9]', () => {
  let outputsRoot: string;

  beforeEach(async () => {
    outputsRoot = await mkdtemp(join(tmpdir(), 'adi-enhance-'));
  });

  it('preview mode writes a review file and does NOT touch Shopify', async () => {
    const client = new InMemoryShopifyClient();
    client.existingProducts.push(product({ id: 'gid://shopify/Product/1' }));

    const result = await runEnhance({
      client,
      openai: stubOpenAI(),
      model: 'test-model',
      brandRules,
      logger: new Logger([]),
      apply: false,
      outputsRoot,
    });

    expect(result.items).toHaveLength(1);
    expect(result.appliedCount).toBe(0);
    expect(client.listingUpdates).toHaveLength(0); // nothing written
    const review = await readFile(result.reviewPath, 'utf8');
    expect(review).toContain('PREVIEW ONLY');
    expect(review).toContain('Improved Title');
  });

  it('apply mode updates products and backs up the original only when absent', async () => {
    const client = new InMemoryShopifyClient();
    client.existingProducts.push(
      product({ id: 'gid://shopify/Product/1', descriptionHtml: '<p>first</p>', hasOriginalBackup: false }),
      product({ id: 'gid://shopify/Product/2', descriptionHtml: '<p>second</p>', hasOriginalBackup: true }),
    );

    const result = await runEnhance({
      client,
      openai: stubOpenAI(),
      model: 'test-model',
      brandRules,
      logger: new Logger([]),
      apply: true,
      outputsRoot,
    });

    expect(result.appliedCount).toBe(2);
    expect(client.listingUpdates).toHaveLength(2);

    const first = client.listingUpdates.find((u) => u.gid === 'gid://shopify/Product/1')!;
    const second = client.listingUpdates.find((u) => u.gid === 'gid://shopify/Product/2')!;

    // No prior backup → original description is preserved.
    expect(first.update.originalBodyHtml).toBe('<p>first</p>');
    // Already backed up → do not clobber.
    expect(second.update.originalBodyHtml).toBeNull();

    expect(first.update.title).toBe('Improved Title');
    expect(first.update.descriptionHtml).toBe('<p>Improved description.</p>');

    // original_body metafield definition was ensured before applying.
    expect(client.metafieldDefinitions.has('adi_s.original_body')).toBe(true);
  });
});
