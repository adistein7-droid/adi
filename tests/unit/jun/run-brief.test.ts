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

  it('reports whole-store counts and catalog hygiene gaps', async () => {
    const client = new InMemoryShopifyClient();
    client.existingProducts.push(
      {
        id: 'gid://shopify/Product/1',
        title: 'Complete Work',
        descriptionHtml: '<p>Lovely piece</p>',
        vendor: 'Itzik',
        productType: 'Art',
        status: 'ACTIVE',
        purchaseMode: 'priced',
        price: '100',
        medium: 'Giclée print',
        dimensions: '50x70 cm',
        editionInfo: null,
        artistName: 'Itzik Mevorah',
        imageUrls: [],
        hasOriginalBackup: false,
        hasHebrewTitle: true,
        hasHebrewDescription: true,
      },
      {
        id: 'gid://shopify/Product/2',
        title: 'Gappy Work',
        descriptionHtml: '',
        vendor: 'Gil',
        productType: 'Art',
        status: 'ACTIVE',
        purchaseMode: 'priced',
        price: '0',
        medium: null,
        dimensions: null,
        editionInfo: null,
        artistName: 'Gil Ezra',
        imageUrls: [],
        hasOriginalBackup: false,
        hasHebrewTitle: false,
        hasHebrewDescription: false,
      },
      {
        id: 'gid://shopify/Product/3',
        title: 'Draft Work',
        descriptionHtml: '<p>Pending</p>',
        vendor: 'Gil',
        productType: 'Art',
        status: 'DRAFT',
        purchaseMode: 'priced',
        price: '200',
        medium: 'Clay',
        dimensions: '30 cm',
        editionInfo: null,
        artistName: 'Gil Ezra',
        imageUrls: [],
        hasOriginalBackup: false,
      },
    );

    const result = await runJunBrief({
      client,
      hasShopifyEnv: true,
      writeFile: false,
    });

    const catalog = result.sections.find((s) => s.title === 'Catalog');
    expect(catalog).toBeDefined();
    expect(catalog!.lines.join('\n')).toMatch(/\*\*2\*\* active product/);
    expect(catalog!.lines.join('\n')).toMatch(/\*\*1\*\* draft product/);
    expect(catalog!.lines.join('\n')).toMatch(/Itzik Mevorah 1 · Gil Ezra 1|Gil Ezra 1 · Itzik Mevorah 1/);

    const gaps = result.sections.find((s) => s.title === 'Catalog gaps');
    expect(gaps).toBeDefined();
    const gapsText = gaps!.lines.join('\n');
    expect(gapsText).toMatch(/missing\/zero price/);
    expect(gapsText).toMatch(/empty description/);
    expect(gapsText).toMatch(/`medium`/);
    expect(gapsText).toMatch(/`dimensions`/);
    expect(gapsText).toMatch(/title_he/);
    expect(gapsText).toMatch(/description_he/);
    // Draft product's gaps are NOT counted (active-only hygiene).
    expect(gapsText).not.toMatch(/Draft Work/);
  });

  it('reports all-clear when active catalog has no gaps', async () => {
    const client = new InMemoryShopifyClient();
    client.existingProducts.push({
      id: 'gid://shopify/Product/1',
      title: 'Complete Work',
      descriptionHtml: '<p>Lovely piece</p>',
      vendor: 'Itzik',
      productType: 'Art',
      status: 'ACTIVE',
      purchaseMode: 'priced',
      price: '100',
      medium: 'Giclée print',
      dimensions: '50x70 cm',
      editionInfo: null,
      artistName: 'Itzik Mevorah',
      imageUrls: [],
      hasOriginalBackup: false,
      hasHebrewTitle: true,
      hasHebrewDescription: true,
    });

    const result = await runJunBrief({ client, hasShopifyEnv: true, writeFile: false });
    const gaps = result.sections.find((s) => s.title === 'Catalog gaps');
    expect(gaps!.lines.join('\n')).toMatch(/No gaps/);
  });
});
