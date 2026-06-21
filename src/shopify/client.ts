/**
 * ShopifyClient interface — the only Shopify dependency surface in the codebase.
 * `push` and all tests interact exclusively through this interface.
 * Implementations: ShopifyClientImpl (real) and InMemoryShopifyClient (tests).
 * [Decision 2 #6, AR16, Story 7.1]
 */

import type { ExistingProduct } from '../schemas/enhance.js';
import type { JunOrderSummary } from '../schemas/jun-orders.js';

export interface MetafieldEntry {
  namespace: string;
  key: string;
  type: string;
  value: string;
}

/** Fields updated by the `enhance` flow on an existing product. [Headless spec §7] */
export interface ProductListingUpdate {
  title: string;
  descriptionHtml: string;
  seo: { metaTitle: string; metaDescription: string };
  tags: string[];
  /**
   * When non-null, write this as the `adi_s.original_body` backup before overwriting.
   * Pass null when a backup already exists (never clobber the first original).
   */
  originalBodyHtml: string | null;
}

export interface MetafieldDefinitionInput {
  namespace: string;
  key: string;
  /** Shopify metafield type string, e.g. 'single_line_text_field' */
  type: string;
  name: string;
  ownerType: 'PRODUCT' | 'COLLECTION';
  /**
   * When true, the definition is granted PUBLIC_READ Storefront access so the
   * headless site can read it via the Storefront API. [Headless spec §4]
   */
  storefront?: boolean;
}

/**
 * Snapshot of how much of the live catalog is published to the Guzmmelier
 * Headless publication — the Storefront channel the static site reads.
 * Used by `doctor` / the dashboard to confirm Epic 10 is satisfied (and stay
 * quiet when it is) instead of nagging unconditionally. [Headless spec §10–12]
 */
export interface HeadlessCoverage {
  /** Whether a "Guzmmelier Headless" publication exists in the store. */
  headlessFound: boolean;
  /** Count of ACTIVE products in the store. */
  activeProducts: number;
  /** ACTIVE products NOT yet published to the Headless channel (the gap). */
  activeNotPublished: number;
  /** Total collections in the store. */
  totalCollections: number;
  /** Collections NOT yet published to the Headless channel (the gap). */
  collectionsNotPublished: number;
}

export interface CollectionInput {
  handle: string;
  title: string;
  bodyHtml: string;
  metafields: MetafieldEntry[];
}

export interface StagedMedia {
  /** resourceUrl returned by stagedUploadsCreate — passed to productCreate.media[].originalSource */
  resourceUrl: string;
  altText: string | null;
}

export interface ProductDraftInput {
  productSlug: string;
  title: string;
  bodyHtml: string;
  vendor: string;
  productType: string;
  tags: string[];
  /** Decimal string, e.g. "1500.00". Null for contact_for_price. */
  price: string | null;
  purchaseMode: 'priced' | 'contact_for_price';
  metafields: MetafieldEntry[];
  seo: { metaTitle: string; metaDescription: string };
}

export interface ShopifyClient {
  /**
   * Idempotent metafield definition registration.
   * Called once per push before any product mutations. [Decision 2 #13]
   */
  ensureMetafieldDefinitions(defs: MetafieldDefinitionInput[]): Promise<void>;

  /**
   * Lookup collection by handle; create it if absent and publish to Guzmmelier Headless.
   * Returns the Shopify GID of the collection. [Decision 2 #10, AR16]
   */
  findOrCreateCollection(input: CollectionInput): Promise<string>;

  /**
   * Find a product by its `adi_s.product_slug` custom metafield.
   * Returns the Shopify GID if found; null if not yet created. [Decision 2 #7]
   */
  findProductBySlug(slug: string): Promise<string | null>;

  /**
   * Two-step staged upload: stagedUploadsCreate → POST bytes to signed URL.
   * Returns a resourceUrl ready for productCreate.media[].originalSource. [Decision 2 #9, AR19]
   */
  stageImageUpload(
    localPath: string,
    filename: string,
    mimeType: string,
  ): Promise<string>;

  /**
   * Create a draft product with metafields and staged media in a single mutation.
   * Status is hardcoded DRAFT — no path to publish. [AR18, Decision 2 #8]
   * Returns the Shopify Product GID.
   */
  createProductDraft(input: ProductDraftInput, media: StagedMedia[]): Promise<string>;

  /**
   * Add a product to a collection. [Decision 2 #10]
   */
  assignProductToCollection(productGid: string, collectionGid: string): Promise<void>;

  /**
   * Set (or replace) a collection's image from a staged upload resource URL.
   * Used for the artist portrait on the artist collection. [Headless spec §4.1]
   */
  setCollectionImage(
    collectionGid: string,
    imageSrc: string,
    altText: string | null,
  ): Promise<void>;

  /**
   * Read all products in the store (paginated) for the `enhance` flow. [Headless spec §7]
   */
  listAllProducts(): Promise<ExistingProduct[]>;

  /**
   * Read all products in a single collection (by handle) for the `enhance` flow.
   */
  listProductsInCollection(handle: string): Promise<ExistingProduct[]>;

  /**
   * Update an existing product's listing copy (title/description/SEO), optionally
   * backing up the original description to `adi_s.original_body`. [Headless spec §7]
   */
  updateProductListing(productGid: string, update: ProductListingUpdate): Promise<void>;

  /**
   * Read recent orders for Jun daily brief (read-only). Requires `read_orders` scope.
   * [Epic 15 — Jun assistant]
   */
  listRecentOrders(limit?: number): Promise<JunOrderSummary[]>;

  /**
   * Flip a product's publish status. Used by the local dashboard to publish a
   * draft (DRAFT → ACTIVE) or pull a product back to draft. No AI tokens spent.
   * The dashboard guards this behind an explicit confirmation.
   */
  setProductStatus(productGid: string, status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED'): Promise<void>;

  /**
   * Update the price of a product's default (first) variant. Used by the local
   * dashboard for quick price corrections. No AI tokens spent.
   */
  updateProductPrice(productGid: string, price: string): Promise<void>;

  /**
   * Report how many ACTIVE products and collections are published to the
   * Guzmmelier Headless channel (Epic 10 coverage). Read-only, no AI tokens.
   */
  getHeadlessCoverage(): Promise<HeadlessCoverage>;

  /**
   * Publish every ACTIVE product and every collection that is not yet on the
   * Guzmmelier Headless channel to it (Epic 10 "go live" action). Idempotent —
   * already-published resources are skipped. No AI tokens; the dashboard guards
   * this behind an explicit confirmation. Returns counts of newly published
   * products and collections.
   */
  publishActiveToHeadless(): Promise<{ products: number; collections: number }>;
}

/**
 * Structured error thrown by ShopifyClientImpl when Shopify returns userErrors[].
 * Maps to exit code 3 (push failure) in CLI. [Decision 2, Decision 4]
 */
export class ShopifyOperationError extends Error {
  constructor(
    public readonly operation: string,
    public readonly userErrors: Array<{ field?: string[]; message: string }>,
  ) {
    super(
      `Shopify operation '${operation}' failed: ${userErrors.map((e) => e.message).join('; ')}`,
    );
    this.name = 'ShopifyOperationError';
  }
}
