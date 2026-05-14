import { describe, it, expect } from 'vitest';
import { render, type RenderInput, type FetchedReferenceImage } from '../../../src/render/render.js';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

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
    brandRules,
    productImageDataUris: {},
    referenceImages: [],
    generatedCopy,
    ...overrides,
  };
}

function makeRefImage(
  filename: string,
  description = 'Artist portrait',
  citation = 'elenavoss.com',
  url = 'https://elenavoss.com/portrait.jpg',
): FetchedReferenceImage {
  return {
    filename,
    bytes: Buffer.from('fake-image-bytes'),
    sourceDescription: description,
    citation,
    originalUrl: url,
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('render()', () => {
  describe('preview.html', () => {
    it('includes artist name in title', () => {
      const { previewHtml } = render(makeInput());
      expect(previewHtml).toContain('<title>Elena Voss — Guzmmelier Gallery</title>');
    });

    it('includes artist name in header and h1', () => {
      const { previewHtml } = render(makeInput());
      expect(previewHtml).toContain('Elena Voss');
    });

    it('includes product titles', () => {
      const { previewHtml } = render(makeInput());
      expect(previewHtml).toContain('Summer Bronze No. 1');
      expect(previewHtml).toContain('Untitled Figure');
    });

    it('includes CTA for priced product', () => {
      const { previewHtml } = render(makeInput());
      expect(previewHtml).toContain('Add to Cart');
    });

    it('includes inquiry CTA for contact_for_price product', () => {
      const { previewHtml } = render(makeInput());
      expect(previewHtml).toContain('Inquire About This Piece');
    });

    it('embeds data URI when product image is provided', () => {
      const input = makeInput({
        productImageDataUris: {
          '01-summer-bronze/01_hero.jpg': 'data:image/jpeg;base64,/9j/test',
        },
      });
      const { previewHtml } = render(input);
      expect(previewHtml).toContain('data:image/jpeg;base64,/9j/test');
    });

    it('uses placeholder when product image is missing', () => {
      const { previewHtml } = render(makeInput({ productImageDataUris: {} }));
      expect(previewHtml).toContain('product-img--placeholder');
    });

    it('includes palette accent colour in CSS', () => {
      const { previewHtml } = render(makeInput());
      expect(previewHtml).toContain('#8B7355'); // palette[1]
    });

    it('is deterministic — identical inputs produce identical output', () => {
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

  describe('lovable_prompt.md', () => {
    it('includes gallery context header', () => {
      const { lovablePromptMd } = render(makeInput());
      expect(lovablePromptMd).toContain('Lovable Build Prompt');
      expect(lovablePromptMd).toContain('Guzmmelier');
    });

    it('includes brand voice principles', () => {
      const { lovablePromptMd } = render(makeInput());
      expect(lovablePromptMd).toContain('Premium, never generic');
      expect(lovablePromptMd).toContain('Craft-focused, no hyperbole');
    });

    it('includes artist story and bio verbatim', () => {
      const { lovablePromptMd } = render(makeInput());
      expect(lovablePromptMd).toContain('Elena Voss works in cast bronze from her Berlin studio.');
      expect(lovablePromptMd).toContain('Contemporary sculptor based in Berlin.');
    });

    it('includes page mood keywords and palette', () => {
      const { lovablePromptMd } = render(makeInput());
      expect(lovablePromptMd).toContain('warm');
      expect(lovablePromptMd).toContain('#2C2C2C');
    });

    it('includes per-product cards with CTA', () => {
      const { lovablePromptMd } = render(makeInput());
      expect(lovablePromptMd).toContain('Summer Bronze No. 1');
      expect(lovablePromptMd).toContain('Add to Cart');
      expect(lovablePromptMd).toContain('Inquire About This Piece');
    });

    it('shows text-only note when no reference images', () => {
      const { lovablePromptMd } = render(makeInput({ referenceImages: [] }));
      expect(lovablePromptMd).toContain('No reference imagery available');
    });

    it('embeds reference images with Markdown image syntax', () => {
      const input = makeInput({
        referenceImages: [
          makeRefImage('0_portrait.jpg', 'Artist portrait at studio'),
          makeRefImage('1_studio.jpg', 'Studio workspace'),
        ],
      });
      const { lovablePromptMd } = render(input);
      expect(lovablePromptMd).toContain('![Artist portrait at studio](lovable_references/0_portrait.jpg)');
      expect(lovablePromptMd).toContain('![Studio workspace](lovable_references/1_studio.jpg)');
    });

    it('generates footnote markers for reference images', () => {
      const input = makeInput({
        referenceImages: [
          makeRefImage('0_portrait.jpg', 'Artist portrait', 'elenavoss.com', 'https://elenavoss.com/p.jpg'),
        ],
      });
      const { lovablePromptMd } = render(input);
      // Footnote marker in image line
      expect(lovablePromptMd).toContain('[^1]');
      // Footnote definition
      expect(lovablePromptMd).toContain('[^1]: Artist portrait — elenavoss.com (https://elenavoss.com/p.jpg)');
    });

    it('applies designMoodOverride when provided', () => {
      const input = makeInput({ designMoodOverride: 'Use deep forest greens and raw timber textures.' });
      const { lovablePromptMd } = render(input);
      expect(lovablePromptMd).toContain('Use deep forest greens and raw timber textures.');
      expect(lovablePromptMd).toContain('Design mood override');
    });

    it('does NOT include override section when designMoodOverride is null', () => {
      const input = makeInput({ designMoodOverride: null });
      const { lovablePromptMd } = render(input);
      expect(lovablePromptMd).not.toContain('Design mood override');
    });

    it('is deterministic — identical inputs produce identical output', () => {
      const input = makeInput();
      expect(render(input).lovablePromptMd).toBe(render(input).lovablePromptMd);
    });
  });

  describe('referenceImageFiles', () => {
    it('returns empty array when no reference images', () => {
      const { referenceImageFiles } = render(makeInput({ referenceImages: [] }));
      expect(referenceImageFiles).toHaveLength(0);
    });

    it('passes through reference image bytes unchanged', () => {
      const bytes = Buffer.from('real-png-bytes');
      const input = makeInput({
        referenceImages: [
          { filename: '0_portrait.jpg', bytes, sourceDescription: 'test', citation: 'test', originalUrl: 'http://x.com' },
        ],
      });
      const { referenceImageFiles } = render(input);
      expect(referenceImageFiles).toHaveLength(1);
      expect(referenceImageFiles[0].filename).toBe('0_portrait.jpg');
      expect(referenceImageFiles[0].bytes).toBe(bytes);
    });

    it('returns one file per reference image', () => {
      const input = makeInput({
        referenceImages: [
          makeRefImage('0_portrait.jpg'),
          makeRefImage('1_studio.png'),
          makeRefImage('2_work_in_situ.webp'),
        ],
      });
      const { referenceImageFiles } = render(input);
      expect(referenceImageFiles).toHaveLength(3);
      expect(referenceImageFiles.map((f) => f.filename)).toEqual([
        '0_portrait.jpg',
        '1_studio.png',
        '2_work_in_situ.webp',
      ]);
    });
  });

  describe('graceful degradation', () => {
    it('renders successfully with zero products', () => {
      const emptyPayloads = { ...shopifyPayloads, products: [] };
      const emptyGeneratedCopy = { ...generatedCopy, products: [] };
      const input = makeInput({ shopifyPayloads: emptyPayloads, generatedCopy: emptyGeneratedCopy });
      expect(() => render(input)).not.toThrow();
      const { previewHtml, lovablePromptMd } = render(input);
      expect(previewHtml).toContain('Elena Voss');
      expect(lovablePromptMd).toContain('Elena Voss');
    });

    it('renders successfully with zero reference images', () => {
      const input = makeInput({ referenceImages: [] });
      expect(() => render(input)).not.toThrow();
      const { lovablePromptMd } = render(input);
      expect(lovablePromptMd).toContain('No reference imagery available');
    });

    it('falls back to default CTA when copy product not found', () => {
      const input = makeInput({ generatedCopy: { ...generatedCopy, products: [] } });
      const { previewHtml } = render(input);
      expect(previewHtml).toContain('Add to Cart');
      expect(previewHtml).toContain('Inquire About This Piece');
    });
  });
});
