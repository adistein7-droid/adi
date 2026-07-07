import { z } from 'zod/v4';
import { nullableOptional } from './_helpers.js';
import { PurchaseMode, SEOFields } from './shared.js';

/**
 * An existing Shopify product, read back from the store for the `enhance` flow.
 * All fields are treated as VERIFIED ground truth — the enhance agent rewrites
 * copy in brand voice but must never invent facts beyond these. [Headless spec §7]
 */
export const ExistingProductSchema = z.object({
  id: z.string().describe('Shopify Product GID'),
  title: z.string(),
  descriptionHtml: z.string(),
  vendor: z.string(),
  productType: z.string(),
  status: z.string(),
  purchaseMode: PurchaseMode,
  price: nullableOptional(z.string()),
  medium: nullableOptional(z.string()),
  dimensions: nullableOptional(z.string()),
  editionInfo: nullableOptional(z.string()),
  artistName: nullableOptional(z.string()),
  imageUrls: z.array(z.string()),
  /** True when adi_s.original_body already exists (do not overwrite the backup). */
  hasOriginalBackup: z.boolean(),
  /** True when adi_s.title_he exists. Absent/null = source didn't report it. */
  hasHebrewTitle: nullableOptional(z.boolean()),
  /** True when adi_s.description_he exists. Absent/null = source didn't report it. */
  hasHebrewDescription: nullableOptional(z.boolean()),
});

export type ExistingProduct = z.infer<typeof ExistingProductSchema>;

/**
 * Input to the Enhance Agent — one existing product plus brand voice + artist.
 */
export const EnhanceInputSchema = z.object({
  artistName: z.string(),
  brandVoice: z.array(z.string()),
  /** Verified artist background from founder notes — context only, not a license to invent product facts. */
  artistFounderNotes: nullableOptional(z.string()),
  product: z.object({
    title: z.string(),
    currentDescription: z.string(),
    medium: nullableOptional(z.string()),
    dimensions: nullableOptional(z.string()),
    editionInfo: nullableOptional(z.string()),
    purchaseMode: PurchaseMode,
    price: nullableOptional(z.string()),
  }),
});

export type EnhanceInput = z.infer<typeof EnhanceInputSchema>;

/**
 * Output of the Enhance Agent — improved listing copy for one product.
 * Facts are constrained to the input; no fabrication.
 */
export const EnhanceOutputSchema = z.object({
  title: z.string().describe('Improved, premium, SEO-aware title. Keep the work identifiable.'),
  description: z
    .string()
    .describe('Rewritten description in premium gallery voice. HTML allowed. No invented facts.'),
  seo: SEOFields,
});

export type EnhanceOutput = z.infer<typeof EnhanceOutputSchema>;
