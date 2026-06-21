import { describe, it, expect } from 'vitest';
import { suggestFaqAnswer, type KnowledgeEntry } from '../../../src/jun/knowledge.js';
import { runJunBrief } from '../../../src/jun/run-brief.js';
import { InMemoryShopifyClient } from '../../../src/shopify/client-memory.js';

const entries: KnowledgeEntry[] = [
  {
    id: 'shipping',
    title: 'Shipping',
    body: 'International shipping takes 2-4 weeks from Israel.',
    sourcePath: 'inputs/jun/knowledge/shipping.md',
  },
];

describe('suggestFaqAnswer [Epic 15]', () => {
  it('matches shipping questions to shipping.md not returns', () => {
    const all = [
      ...entries,
      {
        id: 'returns-and-coa',
        title: 'Returns & authenticity',
        body: 'Returns: contact before shipping back. COA for collectors.',
        sourcePath: 'inputs/jun/knowledge/returns-and-coa.md',
      },
    ];
    const s = suggestFaqAnswer('how long does shipping take?', all);
    expect(s).not.toBeNull();
    expect(s!.sourceTitle).toMatch(/shipping/i);
  });
});

describe('runJunBrief [Epic 15]', () => {
  it('produces markdown with orders and catalog sections', async () => {
    const client = new InMemoryShopifyClient();
    client.recentOrders.push({
      id: 'gid://shopify/Order/1',
      name: '#1001',
      createdAt: new Date().toISOString(),
      financialStatus: 'PAID',
      fulfillmentStatus: 'UNFULFILLED',
      totalAmount: '150.00',
      currencyCode: 'USD',
      customerEmail: null,
      customerName: null,
      lineItemTitles: ['Print'],
      shippingCountry: 'US',
      riskLevel: 'LOW',
    });
    client.existingProducts.push({
      id: 'gid://shopify/Product/1',
      title: 'Work',
      descriptionHtml: '',
      vendor: 'Itzik',
      productType: 'Art',
      status: 'ACTIVE',
      purchaseMode: 'priced',
      price: '100',
      medium: null,
      dimensions: null,
      editionInfo: null,
      artistName: 'Itzik',
      imageUrls: [],
      hasOriginalBackup: false,
    });

    const result = await runJunBrief({
      client,
      hasShopifyEnv: true,
      writeFile: false,
    });

    expect(result.markdown).toMatch(/Jun — Guzmmelier daily brief/);
    expect(result.markdown).toMatch(/Orders/);
    expect(result.sections.some((s) => s.title === 'Approval queue')).toBe(true);
  });
});
