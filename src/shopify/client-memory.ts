import type {
  ShopifyClient,
  CollectionInput,
  MetafieldDefinitionInput,
  ProductDraftInput,
  ProductListingUpdate,
  StagedMedia,
  HeadlessCoverage,
} from './client.js';
import type { ExistingProduct } from '../schemas/enhance.js';
import type { JunOrderSummary } from '../schemas/jun-orders.js';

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

  /** Collection images set: collectionGid → { imageSrc, altText } */
  readonly collectionImages = new Map<string, { imageSrc: string; altText: string | null }>();

  async setCollectionImage(
    collectionGid: string,
    imageSrc: string,
    altText: string | null,
  ): Promise<void> {
    this.collectionImages.set(collectionGid, { imageSrc, altText });
  }

  // ── Enhance flow (existing-product read/update) ────────────────────────────

  /** Seed this in tests; returned by listAllProducts / listProductsInCollection. */
  readonly existingProducts: ExistingProduct[] = [];

  /** Recorded listing updates for assertions. */
  readonly listingUpdates: Array<{ gid: string; update: ProductListingUpdate }> = [];

  async listAllProducts(): Promise<ExistingProduct[]> {
    return [...this.existingProducts];
  }

  async listProductsInCollection(_handle: string): Promise<ExistingProduct[]> {
    return [...this.existingProducts];
  }

  async updateProductListing(productGid: string, update: ProductListingUpdate): Promise<void> {
    this.listingUpdates.push({ gid: productGid, update });
  }

  /** Seed in tests for Jun brief. */
  readonly recentOrders: JunOrderSummary[] = [];

  async listRecentOrders(_limit?: number): Promise<JunOrderSummary[]> {
    return [...this.recentOrders];
  }

  /** Recorded status changes for assertions. */
  readonly statusChanges: Array<{ gid: string; status: string }> = [];

  async setProductStatus(
    productGid: string,
    status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED',
  ): Promise<void> {
    this.statusChanges.push({ gid: productGid, status });
  }

  /** Recorded price changes for assertions. */
  readonly priceChanges: Array<{ gid: string; price: string }> = [];

  async updateProductPrice(productGid: string, price: string): Promise<void> {
    this.priceChanges.push({ gid: productGid, price });
  }

  /** Seed in tests to control coverage; defaults to "everything published". */
  headlessCoverage: HeadlessCoverage = {
    headlessFound: true,
    activeProducts: 0,
    activeNotPublished: 0,
    totalCollections: 0,
    collectionsNotPublished: 0,
  };

  async getHeadlessCoverage(): Promise<HeadlessCoverage> {
    return { ...this.headlessCoverage };
  }

  /** Recorded publishActiveToHeadless calls. */
  readonly headlessPublishes: Array<{ products: number; collections: number }> = [];

  async publishActiveToHeadless(): Promise<{ products: number; collections: number }> {
    const result = {
      products: this.headlessCoverage.activeNotPublished,
      collections: this.headlessCoverage.collectionsNotPublished,
    };
    this.headlessPublishes.push(result);
    this.headlessCoverage = {
      ...this.headlessCoverage,
      activeNotPublished: 0,
      collectionsNotPublished: 0,
    };
    return result;
  }
}
