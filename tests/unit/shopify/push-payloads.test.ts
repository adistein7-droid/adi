import { describe, it, expect, beforeEach } from 'vitest';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { pushPayloads } from '../../../src/shopify/push-payloads.js';
import { InMemoryShopifyClient } from '../../../src/shopify/client-memory.js';
import { Logger } from '../../../src/logging/logger.js';

// ── Fixture helpers ───────────────────────────────────────────────────────────

function makePayloads(overrides: Record<string, unknown> = {}) {
  return {
    artistSlug: 'test-artist',
    artistCollection: {
      handle: 'test-artist',
      title: 'Test Artist',
      bodyHtml: '<p>Bio</p>',
      metafields: [],
    },
    seriesCollections: [
      { handle: 'test-artist--she', title: 'She', productSlugs: ['p1', 'p2'] },
    ],
    products: [
      {
        productSlug: 'p1',
        title: 'Product One',
        bodyHtml: '<p>Desc</p>',
        vendor: 'Gallery',
        productType: 'Original Artwork',
        tags: ['art'],
        images: [{ filename: 'product-folder/hero.jpg', order: 0 }],
        purchaseMode: 'priced',
        price: '1500.00',
        metafields: [{ namespace: 'adi_s', key: 'product_slug', type: 'single_line_text_field', value: 'p1' }],
        collectionHandles: ['test-artist', 'test-artist--she'],
        seo: { metaTitle: 'P1', metaDescription: 'Desc', tags: ['art'] },
      },
      {
        productSlug: 'p2',
        title: 'Product Two',
        bodyHtml: '<p>Desc</p>',
        vendor: 'Gallery',
        productType: 'Original Artwork',
        tags: ['art'],
        images: [{ filename: 'product-folder/hero2.jpg', order: 0 }],
        purchaseMode: 'contact_for_price',
        price: null,
        metafields: [{ namespace: 'adi_s', key: 'product_slug', type: 'single_line_text_field', value: 'p2' }],
        collectionHandles: ['test-artist'],
        seo: { metaTitle: 'P2', metaDescription: 'Desc2', tags: ['art'] },
      },
    ],
    ...overrides,
  };
}

async function makeRunDir(payloads: unknown): Promise<string> {
  const dir = join(tmpdir(), `push-test-${randomBytes(4).toString('hex')}`);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'shopify_payloads.json'), JSON.stringify(payloads, null, 2), 'utf8');
  return dir;
}

async function makeInputDir(): Promise<string> {
  const dir = join(tmpdir(), `input-test-${randomBytes(4).toString('hex')}`);
  await mkdir(join(dir, 'product-folder'), { recursive: true });
  // Create fake image files
  await writeFile(join(dir, 'product-folder', 'hero.jpg'), Buffer.alloc(100), 'binary');
  await writeFile(join(dir, 'product-folder', 'hero2.jpg'), Buffer.alloc(100), 'binary');
  return dir;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('pushPayloads [Story 7.2–7.5]', () => {
  let client: InMemoryShopifyClient;
  let logger: Logger;

  beforeEach(() => {
    client = new InMemoryShopifyClient();
    logger = new Logger([]);
  });

  it('creates artist and series collections', async () => {
    const runDir = await makeRunDir(makePayloads());
    const inputDir = await makeInputDir();

    await pushPayloads({ runDir, inputDir, client, logger });

    expect(client.collections.has('test-artist')).toBe(true);
    // Series handle `test-artist--she` is normalized to single-dash (Shopify collapses `--`).
    expect(client.collections.has('test-artist-she')).toBe(true);
  });

  it('creates draft products and assigns to collections', async () => {
    const runDir = await makeRunDir(makePayloads());
    const inputDir = await makeInputDir();

    const result = await pushPayloads({ runDir, inputDir, client, logger });

    expect(result.succeeded).toBe(2);
    expect(result.failed).toBe(0);
    expect(client.createdDrafts).toHaveLength(2);

    // p1 should be assigned to both collections
    const p1Gid = await client.findProductBySlug('p1');
    const artistGid = client.collections.get('test-artist')!;
    const seriesGid = client.collections.get('test-artist-she')!;
    expect(client.assignments.get(p1Gid!)?.has(artistGid)).toBe(true);
    expect(client.assignments.get(p1Gid!)?.has(seriesGid)).toBe(true);

    // p2 should be assigned only to artist collection
    const p2Gid = await client.findProductBySlug('p2');
    expect(client.assignments.get(p2Gid!)?.has(artistGid)).toBe(true);
    expect(client.assignments.get(p2Gid!)?.has(seriesGid)).toBe(false);
  });

  it('writes push_log.json with created entries', async () => {
    const runDir = await makeRunDir(makePayloads());
    const inputDir = await makeInputDir();

    await pushPayloads({ runDir, inputDir, client, logger });

    const log = JSON.parse(await readFile(join(runDir, 'push_log.json'), 'utf8')) as Array<{ productSlug: string; status: string }>;
    expect(log).toHaveLength(2);
    expect(log.every((e) => e.status === 'created')).toBe(true);
    expect(log.map((e) => e.productSlug).sort()).toEqual(['p1', 'p2']);
  });

  it('skips products already in push_log as created', async () => {
    const runDir = await makeRunDir(makePayloads());
    const inputDir = await makeInputDir();

    // Pre-populate log with p1 already created
    await writeFile(
      join(runDir, 'push_log.json'),
      JSON.stringify([{ productSlug: 'p1', status: 'created', shopifyProductId: 'gid://shopify/Product/999', completedAt: new Date().toISOString() }]),
      'utf8',
    );

    const result = await pushPayloads({ runDir, inputDir, client, logger });

    expect(result.skipped).toBe(1);
    expect(result.succeeded).toBe(1);
    expect(client.createdDrafts).toHaveLength(1);
    expect(client.createdDrafts[0].input.productSlug).toBe('p2');
  });

  it('skips products already existing in Shopify (idempotency)', async () => {
    const runDir = await makeRunDir(makePayloads());
    const inputDir = await makeInputDir();

    // Simulate p1 already existing in Shopify
    client.products.set('p1', 'gid://shopify/Product/existing-1');

    const result = await pushPayloads({ runDir, inputDir, client, logger });

    expect(result.skipped).toBe(1);
    expect(result.succeeded).toBe(1);
    expect(client.createdDrafts).toHaveLength(1);
  });

  it('continues on per-product failure and writes failed entry to log', async () => {
    const runDir = await makeRunDir(makePayloads());
    const inputDir = await makeInputDir();

    client.failOnProduct.set('p1', 'Shopify API error');

    const result = await pushPayloads({ runDir, inputDir, client, logger });

    expect(result.failed).toBe(1);
    expect(result.succeeded).toBe(1);
    expect(result.failedSlugs).toContain('p1');

    const log = JSON.parse(await readFile(join(runDir, 'push_log.json'), 'utf8')) as Array<{ productSlug: string; status: string; error?: string }>;
    const failedEntry = log.find((e) => e.productSlug === 'p1');
    expect(failedEntry?.status).toBe('failed');
    expect(failedEntry?.error).toContain('Shopify API error');
  });

  it('stages images before creating products', async () => {
    const runDir = await makeRunDir(makePayloads());
    const inputDir = await makeInputDir();

    await pushPayloads({ runDir, inputDir, client, logger });

    expect(client.stagedUploads.size).toBe(2);
    const urls = Array.from(client.stagedUploads.values());
    expect(urls.every((u) => u.startsWith('https://cdn.shopify.com/staged/'))).toBe(true);

    // Verify staged URLs are passed to createProductDraft
    const draft = client.createdDrafts.find((d) => d.input.productSlug === 'p1');
    expect(draft?.media[0].resourceUrl).toContain('hero.jpg');
  });

  it('registers metafield definitions before creating products', async () => {
    const runDir = await makeRunDir(makePayloads());
    const inputDir = await makeInputDir();

    await pushPayloads({ runDir, inputDir, client, logger });

    expect(client.metafieldDefinitions.size).toBeGreaterThan(0);
    expect(client.metafieldDefinitions.has('adi_s.product_slug')).toBe(true);
  });
});
