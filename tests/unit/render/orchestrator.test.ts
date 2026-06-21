import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, mkdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PersistenceClient, initRunDir } from '../../../src/persistence/client.js';
import { runRenderOrchestrator, runStandaloneRender } from '../../../src/render/orchestrator.js';

const CONTENT_PACKAGE = {
  factSources: {
    verifiedFacts: {
      artistName: 'Elena Voss',
      publicSocialLinks: [],
      quotedFromArtist: [],
      founderProvidedNotes: 'Bronze artist.',
    },
    inferredAnalysis: {
      visualStyle: ['sculptural'],
      collectorAppeal: 'Collectors seeking material integrity.',
      pageMoodRecommendation: {
        palette: ['#2C2C2C', '#8B7355', '#F5F0E8'],
        moodKeywords: ['warm', 'material'],
        rationale: 'Bronze tones.',
      },
      designLanguageImagery: [],
    },
  },
  generatedCopy: {
    artistStory: 'Elena Voss works in cast bronze.',
    artistShortBio: 'Sculptor, Berlin.',
    products: [
      {
        productSlug: '01-product',
        title: 'Product One',
        description: 'A refined bronze work.',
        ctaCopy: 'Add to Cart',
        purchaseMode: 'priced',
        seo: { metaTitle: 'Test', metaDescription: 'Test', tags: [] },
      },
    ],
    artistSeo: { metaTitle: 'Elena Voss', metaDescription: 'Bio', tags: [] },
  },
};

const SHOPIFY_PAYLOADS = {
  artistSlug: 'elena-voss',
  artistCollection: {
    handle: 'elena-voss',
    title: 'Elena Voss',
    bodyHtml: '<p>Bio</p>',
    metafields: [],
  },
  seriesCollections: [],
  products: [
    {
      productSlug: '01-product',
      title: 'Product One',
      bodyHtml: '<p>Bronze work.</p>',
      vendor: 'Guzmmelier',
      productType: 'Original Artwork',
      tags: ['bronze'],
      images: [{ filename: '01-product/hero.jpg', altText: 'Hero', order: 0 }],
      purchaseMode: 'priced',
      price: '1200.00',
      metafields: [],
      collectionHandles: ['elena-voss'],
      seo: { metaTitle: 'Test', metaDescription: 'Test', tags: [] },
    },
  ],
};

async function makeTmpDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'adi_s-render-test-'));
}

async function makeRunDir(base: string): Promise<{ client: PersistenceClient; inputDir: string }> {
  const runDir = join(base, 'run_test');
  const client = new PersistenceClient(runDir);

  await initRunDir(client, {
    runId: 'run_test',
    artistSlug: 'elena-voss',
    inputDigest: 'abc',
    model: 'gpt-test',
  });

  await client.writeText('content_package.json', JSON.stringify(CONTENT_PACKAGE));
  await client.writeText('shopify_payloads.json', JSON.stringify(SHOPIFY_PAYLOADS));

  const inputDir = join(base, 'input');
  await mkdir(join(inputDir, '01-product'), { recursive: true });
  await (await import('node:fs/promises')).writeFile(
    join(inputDir, '01-product', 'hero.jpg'),
    Buffer.from('fake-jpeg'),
  );

  return { client, inputDir };
}

describe('runRenderOrchestrator', () => {
  let base: string;

  beforeEach(async () => {
    base = await makeTmpDir();
  });

  afterEach(async () => {
    await rm(base, { recursive: true });
  });

  it('writes preview.html to run dir', async () => {
    const { client, inputDir } = await makeRunDir(base);
    await runRenderOrchestrator(client, { inputDir });
    expect(await client.exists('preview.html')).toBe(true);
  });

  it('does not write lovable artifacts', async () => {
    const { client, inputDir } = await makeRunDir(base);
    await runRenderOrchestrator(client, { inputDir });
    expect(await client.exists('lovable_prompt.md')).toBe(false);
    expect(await client.exists('lovable_references')).toBe(false);
  });

  it('preview.html contains artist name', async () => {
    const { client, inputDir } = await makeRunDir(base);
    await runRenderOrchestrator(client, { inputDir });
    const html = await readFile(join(client.dir, 'preview.html'), 'utf8');
    expect(html).toContain('Elena Voss');
  });

  it('records render in manifest.json', async () => {
    const { client, inputDir } = await makeRunDir(base);
    const { renderId } = await runRenderOrchestrator(client, { inputDir });
    const manifest = await client.readJson(
      'manifest.json',
      (await import('../../../src/persistence/manifest.js')).ManifestSchema,
    );
    expect(manifest.renders).toHaveLength(1);
    expect(manifest.renders[0].renderId).toBe(renderId);
  });

  it('warns when product image file is missing', async () => {
    const { client, inputDir } = await makeRunDir(base);
    await rm(join(inputDir, '01-product', 'hero.jpg'));
    const result = await runRenderOrchestrator(client, { inputDir });
    expect(result.warnings.some((w) => w.includes('hero.jpg'))).toBe(true);
  });
});

describe('runStandaloneRender', () => {
  let base: string;

  beforeEach(async () => {
    base = await makeTmpDir();
  });

  afterEach(async () => {
    await rm(base, { recursive: true });
  });

  it('writes preview to renders/<renderId>/ subdir', async () => {
    const { client, inputDir } = await makeRunDir(base);
    const result = await runStandaloneRender(client, { inputDir });
    expect(await client.exists(`renders/${result.renderId}/preview.html`)).toBe(true);
    expect(await client.exists('preview.html')).toBe(false);
  });

  it('does not overwrite original run dir preview when present', async () => {
    const { client, inputDir } = await makeRunDir(base);
    await client.writeText('preview.html', 'ORIGINAL');
    await runStandaloneRender(client, { inputDir });
    const original = await readFile(join(client.dir, 'preview.html'), 'utf8');
    expect(original).toBe('ORIGINAL');
  });
});
