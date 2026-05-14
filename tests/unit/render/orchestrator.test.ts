import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, mkdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PersistenceClient, initRunDir } from '../../../src/persistence/client.js';
import { runRenderOrchestrator, runStandaloneRender } from '../../../src/render/orchestrator.js';

// ---------------------------------------------------------------------------
// Mock loadBrandRules so tests don't require config/brand-rules.yaml on PATH
// ---------------------------------------------------------------------------

vi.mock('../../../src/config/brand-rules.js', () => ({
  loadBrandRules: async () => ({
    voicePrinciples: ['Premium, never generic'],
    bannedPhrases: ['amazing'],
    requiredCapabilities: ['artistStory'],
  }),
}));

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const RESEARCH_REPORT = {
  verifiedFacts: {
    artistName: 'Elena Voss',
    publicSocialLinks: [{ platform: 'instagram', url: 'https://instagram.com/elenavoss' }],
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
    designLanguageImagery: [
      {
        url: 'https://elenavoss.com/studio.jpg',
        sourceDescription: 'Artist in studio',
        citation: 'elenavoss.com/about',
        rationale: 'Establishes studio context',
        type: 'studio',
        confidence: 0.85,
      },
    ],
  },
  dataConfidence: 'medium',
  lowConfidenceReasons: ['Limited public history'],
  groupingSuggestions: null,
};

const CONTENT_PACKAGE = {
  factSources: {
    verifiedFacts: RESEARCH_REPORT.verifiedFacts,
    inferredAnalysis: RESEARCH_REPORT.inferredAnalysis,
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

// Minimal valid PNG (1×1 pixel) — passes magic byte + dimension checks
function makePngBuffer(width = 900, height = 900): Buffer {
  const buf = Buffer.alloc(24);
  buf.write('\x89PNG\r\n\x1a\n', 0, 'binary');         // PNG magic (8 bytes)
  buf.writeUInt32BE(13, 8);                              // IHDR length
  buf.write('IHDR', 12, 'ascii');                        // chunk type
  buf.writeUInt32BE(width, 16);                          // width
  buf.writeUInt32BE(height, 20);                         // height
  return buf;
}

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

  await client.writeText('research_report.json', JSON.stringify(RESEARCH_REPORT));
  await client.writeText('content_package.json', JSON.stringify(CONTENT_PACKAGE));
  await client.writeText('shopify_payloads.json', JSON.stringify(SHOPIFY_PAYLOADS));

  // Write a real PNG product image into the input dir
  const inputDir = join(base, 'input');
  await mkdir(join(inputDir, '01-product'), { recursive: true });
  await (await import('node:fs/promises')).writeFile(
    join(inputDir, '01-product', 'hero.jpg'),
    makePngBuffer(), // use PNG bytes — the base64 encoder trusts ext, not magic
  );

  return { client, inputDir };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('runRenderOrchestrator', () => {
  let base: string;

  beforeEach(async () => {
    base = await makeTmpDir();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string) => ({
        ok: true,
        status: 200,
        headers: { get: () => 'image/png' },
        arrayBuffer: async () => makePngBuffer().buffer,
      })),
    );
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    await rm(base, { recursive: true });
  });

  it('writes preview.html to run dir', async () => {
    const { client, inputDir } = await makeRunDir(base);
    await runRenderOrchestrator(client, { inputDir });
    expect(await client.exists('preview.html')).toBe(true);
  });

  it('writes lovable_prompt.md to run dir', async () => {
    const { client, inputDir } = await makeRunDir(base);
    await runRenderOrchestrator(client, { inputDir });
    expect(await client.exists('lovable_prompt.md')).toBe(true);
  });

  it('preview.html contains artist name', async () => {
    const { client, inputDir } = await makeRunDir(base);
    await runRenderOrchestrator(client, { inputDir });
    const html = await readFile(join(client.dir, 'preview.html'), 'utf8');
    expect(html).toContain('Elena Voss');
  });

  it('lovable_prompt.md contains brand voice', async () => {
    const { client, inputDir } = await makeRunDir(base);
    await runRenderOrchestrator(client, { inputDir });
    const md = await readFile(join(client.dir, 'lovable_prompt.md'), 'utf8');
    expect(md).toContain('Premium, never generic');
  });

  it('writes reference image file when fetch succeeds', async () => {
    const { client, inputDir } = await makeRunDir(base);
    await runRenderOrchestrator(client, { inputDir });
    expect(await client.exists('lovable_references/0_studio.png')).toBe(true);
  });

  it('returns renderId matching render_YYYYMMDD_HHMMSS_xxxx pattern', async () => {
    const { client, inputDir } = await makeRunDir(base);
    const result = await runRenderOrchestrator(client, { inputDir });
    expect(result.renderId).toMatch(/^render_\d{8}_\d{6}_[0-9a-f]{4}$/);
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

  it('degrades gracefully when fetch fails — produces text-only output', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 403, headers: { get: () => null } })),
    );
    const { client, inputDir } = await makeRunDir(base);
    const result = await runRenderOrchestrator(client, { inputDir });

    expect(await client.exists('preview.html')).toBe(true);
    expect(await client.exists('lovable_prompt.md')).toBe(true);
    expect(result.referenceImageCount).toBe(0);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('degrades gracefully when product image file is missing', async () => {
    const { client, inputDir } = await makeRunDir(base);
    // Remove the product image
    await rm(join(inputDir, '01-product', 'hero.jpg'));
    // Should not throw
    await expect(runRenderOrchestrator(client, { inputDir })).resolves.toBeDefined();
    const result = await runRenderOrchestrator(client, { inputDir });
    expect(result.warnings.some((w) => w.includes('hero.jpg'))).toBe(true);
  });

  it('applies designMoodOverride in lovable_prompt.md', async () => {
    const { client, inputDir } = await makeRunDir(base);
    await runRenderOrchestrator(client, {
      inputDir,
      designMoodOverride: 'Use rich forest greens and raw timber textures.',
    });
    const md = await readFile(join(client.dir, 'lovable_prompt.md'), 'utf8');
    expect(md).toContain('Use rich forest greens and raw timber textures.');
  });
});

describe('runStandaloneRender', () => {
  let base: string;

  beforeEach(async () => {
    base = await makeTmpDir();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string) => ({
        ok: true,
        status: 200,
        headers: { get: () => 'image/png' },
        arrayBuffer: async () => makePngBuffer().buffer,
      })),
    );
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    await rm(base, { recursive: true });
  });

  it('writes artifacts to renders/<renderId>/ subdir, not run dir root', async () => {
    const { client, inputDir } = await makeRunDir(base);
    const result = await runStandaloneRender(client, { inputDir });

    expect(await client.exists(`renders/${result.renderId}/preview.html`)).toBe(true);
    expect(await client.exists(`renders/${result.renderId}/lovable_prompt.md`)).toBe(true);
    expect(await client.exists('preview.html')).toBe(false);
  });

  it('does not overwrite original run dir artifacts', async () => {
    const { client, inputDir } = await makeRunDir(base);
    // Write a sentinel preview.html at root
    await client.writeText('preview.html', 'ORIGINAL');
    await runStandaloneRender(client, { inputDir });
    const original = await readFile(join(client.dir, 'preview.html'), 'utf8');
    expect(original).toBe('ORIGINAL'); // AR13 — append-only
  });

  it('writes render_meta.json with override context', async () => {
    const { client, inputDir } = await makeRunDir(base);
    const result = await runStandaloneRender(client, {
      inputDir,
      designMoodOverride: 'Forest green mood.',
    });

    expect(await client.exists(`renders/${result.renderId}/render_meta.json`)).toBe(true);
    const meta = JSON.parse(
      await readFile(join(client.dir, `renders/${result.renderId}/render_meta.json`), 'utf8'),
    );
    expect(meta.designMoodOverride).toBe('Forest green mood.');
  });

  it('records render in manifest.json renders[]', async () => {
    const { client, inputDir } = await makeRunDir(base);
    const result = await runStandaloneRender(client, { inputDir });
    const manifest = await client.readJson(
      'manifest.json',
      (await import('../../../src/persistence/manifest.js')).ManifestSchema,
    );
    expect(manifest.renders.some((r) => r.renderId === result.renderId)).toBe(true);
  });
});
