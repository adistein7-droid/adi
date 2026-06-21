import type { ShopifyPayloads } from '../schemas/shopify.js';
import type { ResearchReport } from '../schemas/research.js';
import { previewHtml, type ProductCardData } from './templates.js';

export interface RenderInput {
  shopifyPayloads: ShopifyPayloads;
  factSources: {
    verifiedFacts: ResearchReport['verifiedFacts'];
    inferredAnalysis: ResearchReport['inferredAnalysis'];
  };
  productImageDataUris: Record<string, string>;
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

export interface RenderOutput {
  previewHtml: string;
}

/**
 * Pure render function — no I/O, no network, no side effects.
 * Produces preview.html for operator review before push.
 */
export function render(input: RenderInput): RenderOutput {
  const { shopifyPayloads, factSources, productImageDataUris, generatedCopy } = input;

  const artistName = shopifyPayloads.artistCollection.title;
  const pageMood = factSources.inferredAnalysis.pageMoodRecommendation;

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

  const html = previewHtml({
    artistName,
    artistStory: generatedCopy.artistStory,
    artistShortBio: generatedCopy.artistShortBio,
    palette: pageMood.palette,
    moodKeywords: pageMood.moodKeywords,
    products: productCards,
  });

  return { previewHtml: html };
}
