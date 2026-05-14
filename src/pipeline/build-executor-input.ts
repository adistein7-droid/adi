import type { ContentPackage } from '../schemas/content.js';
import type { ProductInputType } from '../schemas/shared.js';
import { ExecutorInputSchema, type ExecutorInput } from '../schemas/shopify.js';

export interface ShopifyConfig {
  defaultVendor: string;
  artistCollectionPrefix: string;
  metafieldNamespace: string;
}

/**
 * Assembles and validates the Executor Agent input.
 * The Executor receives both the QA-approved ContentPackage AND the original
 * founder ProductInputs because ContentPackage does not carry price, images,
 * material, dimensions, editionInfo, or group — all needed for Shopify payloads.
 * [Story 6.2, Decision 1.2]
 */
export function buildExecutorInput(
  contentPackage: ContentPackage,
  qaStatus: 'pass' | 'warning',
  artistSlug: string,
  founderProducts: ProductInputType[],
  shopifyConfig: ShopifyConfig,
): ExecutorInput {
  return ExecutorInputSchema.parse({
    contentPackage,
    qaReport: { status: qaStatus },
    artistSlug,
    founderProducts,
    shopifyConfig,
  });
}
