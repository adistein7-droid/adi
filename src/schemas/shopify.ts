import { z } from 'zod/v4';
import { nullableOptional } from './_helpers.js';
import { PurchaseMode, Image, SEOFields, ProductInput } from './shared.js';
import { ContentPackageSchema } from './content.js';

/**
 * Input to the Executor Agent.
 * `artistSlug` is derived from the input directory name and used as the collection handle.
 * `founderProducts` carries the original structured ProductInput data (price, images,
 * dimensions, material, editionInfo, group) needed for Shopify payload assembly.
 * [Decision 1.2, Story 6.2]
 */
export const ExecutorInputSchema = z.object({
  contentPackage: ContentPackageSchema,
  qaReport: z.object({ status: z.enum(['pass', 'warning']) }),
  artistSlug: z.string().describe('Kebab-case artist identifier. Used as collection handle.'),
  founderProducts: z.array(ProductInput).describe(
    'Original ProductInput for each product. Provides price, images, material, dimensions, editionInfo, group — none of which survive in ContentPackage.',
  ),
  shopifyConfig: z.object({
    defaultVendor: z.string(),
    artistCollectionPrefix: z.string(),
    metafieldNamespace: z.string(),
  }),
});

export const ShopifyMetafield = z.object({
  namespace: z.string(),
  key: z.string(),
  type: z.enum([
    'single_line_text_field',
    'multi_line_text_field',
    'number_decimal',
    'number_integer',
    'json',
    'boolean',
  ]),
  value: z.string(),
});

/**
 * A single Shopify draft product payload.
 * `collectionHandles` includes the artist collection + series collection (if grouped).
 * [Decision 2, Amendment Decision 1.2 #7]
 */
export const ShopifyProductPayload = z.object({
  productSlug: z
    .string()
    .describe('Stable local id; matches ProductInput.productSlug. Used for idempotency.'),
  title: z.string(),
  bodyHtml: z.string(),
  vendor: z.string(),
  productType: z.string(),
  tags: z.array(z.string()),
  images: z.array(Image),
  purchaseMode: PurchaseMode,
  price: nullableOptional(z.string()).describe(
    'Decimal as string per Shopify Admin API. Required when purchaseMode=priced. Null when contact_for_price.',
  ),
  metafields: z.array(ShopifyMetafield),
  collectionHandles: z
    .array(z.string())
    .describe(
      'Collections this product belongs to. Always includes the artist collection handle. Also includes series collection handle if group is set.',
    ),
  seo: SEOFields,
});

/**
 * Series collection payload. One per unique group slug in the run.
 * Handle convention: `{artistSlug}--{groupSlug}` [Amendment Decision 1.2 #7]
 */
export const SeriesCollectionPayload = z.object({
  handle: z.string(),
  title: z.string(),
  productSlugs: z.array(z.string()),
});

/**
 * Full Shopify payloads for a run.
 * Written as `shopify_payloads.json` by the Executor Agent.
 * Read by `adi_s push`. [Decision 1.3, Decision 2]
 */
export const ShopifyPayloadsSchema = z.object({
  artistSlug: z.string(),
  artistCollection: z.object({
    handle: z.string(),
    title: z.string(),
    bodyHtml: z.string(),
    metafields: z.array(ShopifyMetafield),
  }),
  seriesCollections: z.array(SeriesCollectionPayload),
  products: z.array(ShopifyProductPayload),
});

export type ExecutorInput = z.infer<typeof ExecutorInputSchema>;
export type ShopifyPayloads = z.infer<typeof ShopifyPayloadsSchema>;
export type ShopifyProductPayloadType = z.infer<typeof ShopifyProductPayload>;
