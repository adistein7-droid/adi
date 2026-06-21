import { describe, it, expect } from 'vitest';
import { render, type RenderInput } from '../../../src/render/render.js';

const brandRules = {
  voicePrinciples: ['Premium, never generic', 'Craft-focused, no hyperbole'],
  bannedPhrases: ['amazing', 'stunning'],
  requiredCapabilities: ['artistStory'],
};

const pageMood = {
  palette: ['#2C2C2C', '#8B7355', '#F5F0E8'],
  moodKeywords: ['warm', 'material', 'intimate'],
  rationale: 'Bronze tones with off-white ground evokes foundry and gallery.',
};

const verifiedFacts = {
  artistName: 'Elena Voss',
  publicSocialLinks: [{ platform: 'instagram', url: 'https://instagram.com/elenavoss' }],
  quotedFromArtist: [],
  founderProvidedNotes: 'Elena works in cast bronze.',
};

const inferredAnalysis = {
  visualStyle: ['sculptural', 'minimalist'],
  collectorAppeal: 'Appeals to collectors seeking material integrity.',
  pageMoodRecommendation: pageMood,
  designLanguageImagery: [],
};

const shopifyPayloads = {
  artistSlug: 'elena-voss',
  artistCollection: {
    handle: 'elena-voss',
    title: 'Elena Voss',
    bodyHtml: '<p>Artist bio here.</p>',
    metafields: [],
  },
  seriesCollections: [],
  products: [
    {
      productSlug: '01-summer-bronze',
      title: 'Summer Bronze No. 1',
      bodyHtml: '<p>Cast bronze sculpture.</p>',
      vendor: 'Guzmmelier',
      productType: 'Original Artwork',
      tags: ['bronze'],
      images: [
        { filename: '01-summer-bronze/01_hero.jpg', altText: 'Summer Bronze hero', order: 0 },
      ],
      purchaseMode: 'priced' as const,
      price: '3500.00',
      metafields: [],
      collectionHandles: ['elena-voss'],
      seo: { metaTitle: 'Test', metaDescription: 'Test desc', tags: [] },
    },
    {
      productSlug: '02-untitled-figure',
      title: 'Untitled Figure',
      bodyHtml: '<p>Unique bronze.</p>',
      vendor: 'Guzmmelier',
      productType: 'Original Artwork',
      tags: ['bronze'],
      images: [
        { filename: '02-untitled-figure/01_hero.jpg', altText: null, order: 0 },
      ],
      purchaseMode: 'contact_for_price' as const,
      price: null,
      metafields: [],
      collectionHandles: ['elena-voss'],
      seo: { metaTitle: 'Test', metaDescription: 'Test desc', tags: [] },
    },
  ],
};

const generatedCopy = {
  artistStory: 'Elena Voss works in cast bronze from her Berlin studio.',
  artistShortBio: 'Contemporary sculptor based in Berlin.',
  products: [
    {
      productSlug: '01-summer-bronze',
      title: 'Summer Bronze No. 1',
      description: 'A refined sculptural work in cast bronze.',
      ctaCopy: 'Add to Cart',
      purchaseMode: 'priced' as const,
    },
    {
      productSlug: '02-untitled-figure',
      title: 'Untitled Figure',
      description: 'A unique figure; contact the gallery.',
      ctaCopy: 'Inquire About This Piece',
      purchaseMode: 'contact_for_price' as const,
    },
  ],
};

function makeInput(overrides: Partial<RenderInput> = {}): RenderInput {
  return {
    shopifyPayloads,
    factSources: { verifiedFacts, inferredAnalysis },
    productImageDataUris: {},
    generatedCopy,
    ...overrides,
  };
}

describe('render()', () => {
  it('includes artist name in title', () => {
    const { previewHtml } = render(makeInput());
    expect(previewHtml).toContain('<title>Elena Voss — Guzmmelier Gallery</title>');
  });

  it('includes product titles and CTAs', () => {
    const { previewHtml } = render(makeInput());
    expect(previewHtml).toContain('Summer Bronze No. 1');
    expect(previewHtml).toContain('Untitled Figure');
    expect(previewHtml).toContain('Add to Cart');
    expect(previewHtml).toContain('Inquire About This Piece');
  });

  it('embeds data URI when product image is provided', () => {
    const { previewHtml } = render(
      makeInput({
        productImageDataUris: {
          '01-summer-bronze/01_hero.jpg': 'data:image/jpeg;base64,/9j/test',
        },
      }),
    );
    expect(previewHtml).toContain('data:image/jpeg;base64,/9j/test');
  });

  it('uses placeholder when product image is missing', () => {
    const { previewHtml } = render(makeInput({ productImageDataUris: {} }));
    expect(previewHtml).toContain('product-img--placeholder');
  });

  it('is deterministic', () => {
    const input = makeInput();
    expect(render(input).previewHtml).toBe(render(input).previewHtml);
  });

  it('escapes HTML in artist name', () => {
    const payloads = {
      ...shopifyPayloads,
      artistCollection: { ...shopifyPayloads.artistCollection, title: '<Script>Alert</Script>' },
    };
    const { previewHtml } = render(makeInput({ shopifyPayloads: payloads }));
    expect(previewHtml).not.toContain('<Script>');
    expect(previewHtml).toContain('&lt;Script&gt;');
  });
});
