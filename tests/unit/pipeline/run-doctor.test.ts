import { describe, it, expect } from 'vitest';
import { runDoctor } from '../../../src/pipeline/run-doctor.js';
import { InMemoryShopifyClient } from '../../../src/shopify/client-memory.js';
import type { ExistingProduct } from '../../../src/schemas/enhance.js';

function product(overrides: Partial<ExistingProduct>): ExistingProduct {
  return {
    id: 'gid://shopify/Product/1',
    title: 'Test',
    descriptionHtml: '',
    vendor: 'Guzmmelier',
    productType: 'Art',
    status: 'ACTIVE',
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

describe('runDoctor [Epic 12.1]', () => {
  it('reports red when Shopify env is missing', async () => {
    const result = await runDoctor({
      client: null,
      hasShopifyEnv: false,
      hasOpenAIEnv: true,
      outputsRoot: 'outputs',
    });
    expect(result.overall).toBe('red');
    expect(result.checks.some((c) => c.id === 'env-shopify' && c.level === 'fail')).toBe(true);
  });

  it('reports product counts when client is provided', async () => {
    const client = new InMemoryShopifyClient();
    client.existingProducts.push(
      product({ id: 'gid://shopify/Product/1', status: 'ACTIVE' }),
      product({ id: 'gid://shopify/Product/2', status: 'DRAFT' }),
    );

    const result = await runDoctor({
      client,
      hasShopifyEnv: true,
      hasOpenAIEnv: true,
      outputsRoot: 'outputs',
    });

    expect(result.checks.some((c) => c.id === 'shopify-products' && c.message.includes('2 total'))).toBe(
      true,
    );
    expect(result.checks.some((c) => c.id === 'shopify-drafts')).toBe(true);
  });

  it('overall is red when env shopify fails', async () => {
    const result = await runDoctor({
      client: null,
      hasShopifyEnv: false,
      hasOpenAIEnv: false,
      outputsRoot: 'nonexistent-outputs-xyz',
    });
    expect(result.overall).toBe('red');
  });
});
