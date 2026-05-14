import { z } from 'zod/v4';
import { nullableOptional } from './_helpers.js';

/** Two purchase modes supported in MS1. Adding more requires schema changes across all agents. */
export const PurchaseMode = z.enum(['priced', 'contact_for_price']);

export const SocialLink = z.object({
  platform: z.string(),
  url: z.string().describe('Full URL including https://'),
});

export const SourceQuote = z
  .object({
    text: z.string(),
    sourceUrl: z.string().describe('Full URL to the source page'),
  })
  .describe('A direct quote with verifiable URL. Used as evidence for verified facts.');

export const PageMood = z.object({
  palette: z.array(z.string()),
  moodKeywords: z.array(z.string()),
  rationale: z.string(),
});

/**
 * A product image. `filename` is a path relative to the artist input directory root
 * (e.g. `01-summer-bronze/01_hero.jpg`). Used across input, content, and
 * Shopify payload schemas.
 */
export const Image = z.object({
  filename: z.string(),
  altText: nullableOptional(z.string()),
  order: z.number().int().nonnegative(),
});

/**
 * Founder-provided product data. Treated as verified ground truth for all agents.
 * [Decision 1.2, AR9, Amendment Decision 1.2 #7]
 */
export const ProductInput = z
  .object({
    productSlug: z.string(),
    name: z.string(),
    images: z.array(Image).min(1),
    purchaseMode: PurchaseMode,
    price: nullableOptional(z.number().positive()),
    dimensions: nullableOptional(z.string()),
    material: nullableOptional(z.string()),
    editionInfo: nullableOptional(z.string()),
    group: nullableOptional(z.string()).describe(
      'Series slug. Products sharing this value are assigned to a named series collection in Shopify in addition to the artist collection. Null = artist collection only.',
    ),
  })
  .describe('Founder-provided product data. Treated as verified ground truth.');

export type ProductInputType = z.infer<typeof ProductInput>;

export const SEOFields = z.object({
  metaTitle: z.string().max(70),
  metaDescription: z.string().max(160),
  tags: z.array(z.string()),
});

export const ProductCopy = z.object({
  productSlug: z.string(),
  title: z.string().describe('Premium, non-generic. SEO-aware.'),
  description: z
    .string()
    .describe(
      'For priced items: emphasize accessibility and edition details. For contact_for_price: emphasize exclusivity and the collector experience. Never invent dimensions, material, or edition count not present in factSources.',
    ),
  ctaCopy: z
    .string()
    .describe(
      'For priced: action-oriented, exact phrasing "Add to Cart" (per brand standard). For contact_for_price: inquiry-oriented, exact phrasing "Inquire About This Piece" (per brand standard).',
    ),
  seo: SEOFields,
  purchaseMode: PurchaseMode.describe(
    'MUST match the corresponding ProductInput.purchaseMode. QA validates this.',
  ),
});
