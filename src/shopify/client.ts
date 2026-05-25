/**
 * ShopifyClient interface — the only Shopify dependency surface in the codebase.
 * `push` and all tests interact exclusively through this interface.
 * Implementations: ShopifyClientImpl (real) and InMemoryShopifyClient (tests).
 * [Decision 2 #6, AR16, Story 7.1]
 */

export interface MetafieldEntry {
  namespace: string;
  key: string;
  type: string;
  value: string;
}

export interface MetafieldDefinitionInput {
  namespace: string;
  key: string;
  /** Shopify metafield type string, e.g. 'single_line_text_field' */
  type: string;
  name: string;
  ownerType: 'PRODUCT' | 'COLLECTION';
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
   * Lookup collection by handle; create it if absent and publish to Online Store.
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
