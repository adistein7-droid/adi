import type { ShopifyPayloads } from '../schemas/shopify.js';
import type { ResearchReport } from '../schemas/research.js';
import type { BrandRules } from '../schemas/brand-rules.js';
import {
  previewHtml,
  lovablePromptMd,
  type ProductCardData,
  type ReferenceImageLink,
} from './templates.js';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

/**
 * A design-language reference image that has already been fetched by the orchestrator.
 * Filename is assigned by the orchestrator per the convention: `{ordinal}_{type}.{ext}`.
 * [Decision 5 #4]
 */
export interface FetchedReferenceImage {
  filename: string;
  bytes: Buffer;
  sourceDescription: string;
  citation: string;
  originalUrl: string;
}

/**
 * Input to the pure render() function.
 * All I/O (image fetching, file reads) has been handled by the orchestrator before this call.
 * [Decision 5 #1]
 */
export interface RenderInput {
  shopifyPayloads: ShopifyPayloads;
  /**
   * factSources.verifiedFacts + factSources.inferredAnalysis from the ContentPackage.
   * Carries both the artist copy (artistStory, bio) and the page mood data.
   */
  factSources: {
    verifiedFacts: ResearchReport['verifiedFacts'];
    inferredAnalysis: ResearchReport['inferredAnalysis'];
  };
  brandRules: BrandRules;
  /**
   * Map of image filename (relative to input dir, e.g. "01-summer-bronze/01_hero.jpg")
   * → data URI ready for `<img src=...>`. Missing entries produce a placeholder.
   * [Decision 5, Implementer Best Practice #2]
   */
  productImageDataUris: Record<string, string>;
  /** Reference images already fetched and validated by the orchestrator. */
  referenceImages: FetchedReferenceImage[];
  /** When set, overrides pageMoodRecommendation in lovable_prompt.md only. [Decision 5 #11] */
  designMoodOverride?: string | null;
  /**
   * Generated copy for artist story and bio, passed in from ContentPackage.generatedCopy.
   * Render does not re-derive copy from schemas — it consumes what the agent produced.
   */
  generatedCopy: {
    artistStory: string;
    artistShortBio: string;
    products: Array<{
      productSlug: string;
      title: string;
      description: string;
      ctaCopy: string;
      purchaseMode: 'priced' | 'contact_for_price';
    }>;
  };
}

/**
 * Output of the pure render() function.
 * All three artifacts are returned as strings/bytes; the orchestrator writes them to disk.
 * [Decision 5 #1, #3]
 */
export interface RenderOutput {
  previewHtml: string;
  lovablePromptMd: string;
  /** Pass-through of input.referenceImages bytes, for the orchestrator to write to disk. */
  referenceImageFiles: Array<{ filename: string; bytes: Buffer }>;
}

// ---------------------------------------------------------------------------
// Pure render function
// ---------------------------------------------------------------------------

/**
 * Pure render function — no I/O, no network, no side effects.
 * Combines Shopify payloads + content copy + brand rules + pre-fetched imagery
 * into three artifacts: preview.html, lovable_prompt.md, and reference image files.
 * [Decision 5 #1, FR29–FR31]
 */
export function render(input: RenderInput): RenderOutput {
  const { shopifyPayloads, factSources, brandRules, productImageDataUris, referenceImages, generatedCopy, designMoodOverride } =
    input;

  const artistName = shopifyPayloads.artistCollection.title;
  const pageMood = factSources.inferredAnalysis.pageMoodRecommendation;

  // Build product card data — join payload (images, purchaseMode, price) with generated copy
  const productCards: ProductCardData[] = shopifyPayloads.products.map((payload) => {
    const copy = generatedCopy.products.find((c) => c.productSlug === payload.productSlug);
    const heroImage = payload.images.find((img) => img.order === 0) ?? payload.images[0];
    const dataUri = heroImage != null ? (productImageDataUris[heroImage.filename] ?? null) : null;

    return {
      slug: payload.productSlug,
      title: payload.title,
      bodyHtml: payload.bodyHtml,
      ctaCopy: copy?.ctaCopy ?? (payload.purchaseMode === 'priced' ? 'Add to Cart' : 'Inquire About This Piece'),
      purchaseMode: payload.purchaseMode,
      price: payload.price ?? null,
      imageDataUri: dataUri,
      imageAlt: heroImage?.altText ?? null,
    };
  });

  // Build reference image links for the Lovable prompt
  const refImageLinks: ReferenceImageLink[] = referenceImages.map((img) => ({
    filename: img.filename,
    sourceDescription: img.sourceDescription,
    citation: img.citation,
    originalUrl: img.originalUrl,
  }));

  // Lovable product entries — use copy for description, payload for hero path
  const lovableProducts = shopifyPayloads.products.map((payload) => {
    const copy = generatedCopy.products.find((c) => c.productSlug === payload.productSlug);
    const heroImage = payload.images.find((img) => img.order === 0) ?? payload.images[0];
    // Hero path relative to where lovable_prompt.md is written
    const heroImagePath = heroImage != null ? heroImage.filename : null;

    return {
      slug: payload.productSlug,
      title: payload.title,
      description: copy?.description ?? payload.bodyHtml,
      ctaCopy: copy?.ctaCopy ?? (payload.purchaseMode === 'priced' ? 'Add to Cart' : 'Inquire About This Piece'),
      purchaseMode: payload.purchaseMode,
      price: payload.price ?? null,
      heroImagePath,
    };
  });

  const html = previewHtml({
    artistName,
    artistStory: generatedCopy.artistStory,
    artistShortBio: generatedCopy.artistShortBio,
    palette: pageMood.palette,
    moodKeywords: pageMood.moodKeywords,
    products: productCards,
  });

  const promptMd = lovablePromptMd({
    artistName,
    artistStory: generatedCopy.artistStory,
    artistShortBio: generatedCopy.artistShortBio,
    brandVoicePrinciples: brandRules.voicePrinciples,
    referenceImages: refImageLinks,
    pageMood,
    products: lovableProducts,
    designMoodOverride: designMoodOverride ?? null,
  });

  return {
    previewHtml: html,
    lovablePromptMd: promptMd,
    referenceImageFiles: referenceImages.map((img) => ({
      filename: img.filename,
      bytes: img.bytes,
    })),
  };
}
