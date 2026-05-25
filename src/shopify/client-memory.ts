import type {
  ShopifyClient,
  CollectionInput,
  MetafieldDefinitionInput,
  ProductDraftInput,
  StagedMedia,
} from './client.js';

/**
 * In-memory ShopifyClient for unit tests.
 * Implements the full ShopifyClient interface without any network calls.
 * Tracks all operations in public maps for test assertions. [Decision 2 #20, AR16, Story 7.1]
 */
export class InMemoryShopifyClient implements ShopifyClient {
  /** Registered metafield definitions: `${namespace}.${key}` → def */
  readonly metafieldDefinitions = new Map<string, MetafieldDefinitionInput>();

  /** Collections by handle → GID */
  readonly collections = new Map<string, string>();

  /** Products by productSlug → GID */
  readonly products = new Map<string, string>();

  /** Staged uploads: localPath → fake resourceUrl */
  readonly stagedUploads = new Map<string, string>();

  /** Collection assignments: productGid → Set<collectionGid> */
  readonly assignments = new Map<string, Set<string>>();

  /** All product draft inputs recorded for assertion */
  readonly createdDrafts: Array<{ input: ProductDraftInput; media: StagedMedia[] }> = [];

  /** Simulated per-product failures: productSlug → error message */
  readonly failOnProduct = new Map<string, string>();

  private gidCounter = 1;
  private nextGid(type: string): string {
    return `gid://shopify/${type}/${this.gidCounter++}`;
  }

  async ensureMetafieldDefinitions(defs: MetafieldDefinitionInput[]): Promise<void> {
    for (const def of defs) {
      this.metafieldDefinitions.set(`${def.namespace}.${def.key}`, def);
    }
  }

  async findOrCreateCollection(input: CollectionInput): Promise<string> {
    const existing = this.collections.get(input.handle);
    if (existing) return existing;
    const gid = this.nextGid('Collection');
    this.collections.set(input.handle, gid);
    return gid;
  }

  async findProductBySlug(slug: string): Promise<string | null> {
    return this.products.get(slug) ?? null;
  }

  async stageImageUpload(localPath: string, filename: string): Promise<string> {
    const resourceUrl = `https://cdn.shopify.com/staged/${filename}`;
    this.stagedUploads.set(localPath, resourceUrl);
    return resourceUrl;
  }

  async createProductDraft(input: ProductDraftInput, media: StagedMedia[]): Promise<string> {
    const failure = this.failOnProduct.get(input.productSlug);
    if (failure) throw new Error(failure);

    this.createdDrafts.push({ input, media });
    const gid = this.nextGid('Product');
    this.products.set(input.productSlug, gid);
    return gid;
  }

  async assignProductToCollection(productGid: string, collectionGid: string): Promise<void> {
    if (!this.assignments.has(productGid)) {
      this.assignments.set(productGid, new Set());
    }
    this.assignments.get(productGid)!.add(collectionGid);
  }
}
