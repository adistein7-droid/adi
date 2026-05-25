import { describe, it, expect, beforeEach } from 'vitest';
import { InMemoryShopifyClient } from '../../../src/shopify/client-memory.js';

describe('InMemoryShopifyClient [Story 7.1]', () => {
  let client: InMemoryShopifyClient;

  beforeEach(() => {
    client = new InMemoryShopifyClient();
  });

  describe('ensureMetafieldDefinitions', () => {
    it('registers definitions by namespace.key', async () => {
      await client.ensureMetafieldDefinitions([
        { namespace: 'adi_s', key: 'product_slug', type: 'single_line_text_field', name: 'Slug', ownerType: 'PRODUCT' },
      ]);
      expect(client.metafieldDefinitions.has('adi_s.product_slug')).toBe(true);
    });

    it('is idempotent — second call overwrites without error', async () => {
      const def = { namespace: 'adi_s', key: 'artist_name', type: 'single_line_text_field', name: 'Name', ownerType: 'PRODUCT' as const };
      await client.ensureMetafieldDefinitions([def]);
      await client.ensureMetafieldDefinitions([def]);
      expect(client.metafieldDefinitions.size).toBe(1);
    });
  });

  describe('findOrCreateCollection', () => {
    it('creates collection and returns GID', async () => {
      const gid = await client.findOrCreateCollection({
        handle: 'gil-ezra',
        title: 'Gil Ezra',
        bodyHtml: '<p>Test</p>',
        metafields: [],
      });
      expect(gid).toMatch(/^gid:\/\/shopify\/Collection\//);
      expect(client.collections.get('gil-ezra')).toBe(gid);
    });

    it('returns same GID on second call (idempotent)', async () => {
      const input = { handle: 'artist-x', title: 'Artist X', bodyHtml: '', metafields: [] };
      const first = await client.findOrCreateCollection(input);
      const second = await client.findOrCreateCollection(input);
      expect(first).toBe(second);
      expect(client.collections.size).toBe(1);
    });
  });

  describe('findProductBySlug', () => {
    it('returns null for unknown slug', async () => {
      expect(await client.findProductBySlug('She_-_10')).toBeNull();
    });

    it('returns GID after product is created', async () => {
      await client.createProductDraft(
        { productSlug: 'She_-_10', title: 'She 10', bodyHtml: '', vendor: 'G', productType: 'Art', tags: [], price: '1500.00', purchaseMode: 'priced', metafields: [], seo: { metaTitle: 'T', metaDescription: 'D' } },
        [],
      );
      const gid = await client.findProductBySlug('She_-_10');
      expect(gid).toMatch(/^gid:\/\/shopify\/Product\//);
    });
  });

  describe('stageImageUpload', () => {
    it('returns a fake resourceUrl and records the upload', async () => {
      const url = await client.stageImageUpload('/inputs/she-10/hero.jpg', 'hero.jpg', 'image/jpeg');
      expect(url).toContain('hero.jpg');
      expect(client.stagedUploads.has('/inputs/she-10/hero.jpg')).toBe(true);
    });
  });

  describe('createProductDraft', () => {
    it('creates product and returns GID', async () => {
      const gid = await client.createProductDraft(
        { productSlug: 'She_-_11', title: 'She 11', bodyHtml: '<p>Test</p>', vendor: 'G', productType: 'Art', tags: ['art'], price: '1500.00', purchaseMode: 'priced', metafields: [], seo: { metaTitle: 'T', metaDescription: 'D' } },
        [{ resourceUrl: 'https://cdn.shopify.com/staged/hero.jpg', altText: 'Hero' }],
      );
      expect(gid).toMatch(/^gid:\/\/shopify\/Product\//);
      expect(client.createdDrafts).toHaveLength(1);
      expect(client.createdDrafts[0].input.productSlug).toBe('She_-_11');
      expect(client.createdDrafts[0].media).toHaveLength(1);
    });

    it('throws when failOnProduct is configured for that slug', async () => {
      client.failOnProduct.set('bad-slug', 'Simulated Shopify error');
      await expect(
        client.createProductDraft(
          { productSlug: 'bad-slug', title: 'Bad', bodyHtml: '', vendor: 'G', productType: 'Art', tags: [], price: null, purchaseMode: 'contact_for_price', metafields: [], seo: { metaTitle: 'T', metaDescription: 'D' } },
          [],
        ),
      ).rejects.toThrow('Simulated Shopify error');
    });
  });

  describe('assignProductToCollection', () => {
    it('records assignment for inspection', async () => {
      await client.assignProductToCollection(
        'gid://shopify/Product/1',
        'gid://shopify/Collection/1',
      );
      const assignments = client.assignments.get('gid://shopify/Product/1');
      expect(assignments?.has('gid://shopify/Collection/1')).toBe(true);
    });
  });
});
