import '@shopify/shopify-api/adapters/node';
import { shopifyApi, ApiVersion } from '@shopify/shopify-api';
import { readFile, stat } from 'node:fs/promises';
import type {
  ShopifyClient,
  CollectionInput,
  MetafieldDefinitionInput,
  ProductDraftInput,
  ProductListingUpdate,
  StagedMedia,
  HeadlessCoverage,
  ShopifyOperationError as ShopifyOpError,
} from './client.js';
import { ShopifyOperationError } from './client.js';
import type { ExistingProduct } from '../schemas/enhance.js';
import type { JunOrderSummary } from '../schemas/jun-orders.js';
import type { ShopifyEnv } from '../config/env.js';
import { sanitizeGalleryHtml } from '../util/sanitize-html.js';

// ── Existing-product read fields (shared by list queries) ────────────────────

const PRODUCT_FIELDS = `
  id
  title
  descriptionHtml
  vendor
  productType
  status
  variants(first: 1) { nodes { price } }
  media(first: 10) { nodes { preview { image { url } } } }
  metafields(first: 25, namespace: "adi_s") { nodes { key value } }
`;

const QUERY_ALL_PRODUCTS = `
  query AllProducts($cursor: String) {
    products(first: 50, after: $cursor) {
      pageInfo { hasNextPage endCursor }
      nodes { ${PRODUCT_FIELDS} }
    }
  }
`;

const QUERY_COLLECTION_PRODUCTS = `
  query CollectionProducts($handle: String!, $cursor: String) {
    collectionByHandle(handle: $handle) {
      products(first: 50, after: $cursor) {
        pageInfo { hasNextPage endCursor }
        nodes { ${PRODUCT_FIELDS} }
      }
    }
  }
`;

const QUERY_RECENT_ORDERS = `
  query RecentOrders($first: Int!) {
    orders(first: $first, sortKey: CREATED_AT, reverse: true) {
      nodes {
        id
        name
        createdAt
        displayFinancialStatus
        displayFulfillmentStatus
        riskLevel
        totalPriceSet { shopMoney { amount currencyCode } }
        customer { displayName email }
        shippingAddress { countryCodeV2 }
        lineItems(first: 8) { nodes { title } }
      }
    }
  }
`;

interface RawOrderNode {
  id: string;
  name: string;
  createdAt: string;
  displayFinancialStatus: string;
  displayFulfillmentStatus: string;
  riskLevel: string | null;
  totalPriceSet: { shopMoney: { amount: string; currencyCode: string } };
  customer: { displayName: string | null; email: string | null } | null;
  shippingAddress: { countryCodeV2: string | null } | null;
  lineItems: { nodes: Array<{ title: string }> };
}

function mapOrderNode(n: RawOrderNode): JunOrderSummary {
  return {
    id: n.id,
    name: n.name,
    createdAt: n.createdAt,
    financialStatus: n.displayFinancialStatus,
    fulfillmentStatus: n.displayFulfillmentStatus,
    totalAmount: n.totalPriceSet.shopMoney.amount,
    currencyCode: n.totalPriceSet.shopMoney.currencyCode,
    customerEmail: n.customer?.email ?? null,
    customerName: n.customer?.displayName ?? null,
    lineItemTitles: n.lineItems.nodes.map((li) => li.title),
    shippingCountry: n.shippingAddress?.countryCodeV2 ?? null,
    riskLevel: n.riskLevel,
  };
}

const MUTATION_PRODUCT_UPDATE = `
  mutation ProductUpdate($input: ProductInput!) {
    productUpdate(input: $input) {
      product { id }
      userErrors { field message }
    }
  }
`;

interface RawProductNode {
  id: string;
  title: string;
  descriptionHtml: string | null;
  vendor: string | null;
  productType: string | null;
  status: string;
  variants: { nodes: Array<{ price: string | null }> };
  media: { nodes: Array<{ preview: { image: { url: string } | null } | null }> };
  metafields: { nodes: Array<{ key: string; value: string }> };
}

function mapProductNode(n: RawProductNode): ExistingProduct {
  const mf = new Map(n.metafields.nodes.map((m) => [m.key, m.value]));
  const purchaseMode =
    mf.get('purchase_mode') === 'contact_for_price' || mf.get('contact_for_price') === 'true'
      ? ('contact_for_price' as const)
      : ('priced' as const);
  const price = n.variants.nodes[0]?.price ?? null;
  return {
    id: n.id,
    title: n.title,
    descriptionHtml: n.descriptionHtml ?? '',
    vendor: n.vendor ?? '',
    productType: n.productType ?? '',
    status: n.status,
    purchaseMode,
    price: purchaseMode === 'priced' ? price : null,
    medium: mf.get('medium') ?? null,
    dimensions: mf.get('dimensions') ?? null,
    editionInfo: mf.get('edition_info') ?? null,
    artistName: mf.get('artist_name') ?? n.vendor ?? null,
    imageUrls: n.media.nodes
      .map((x) => x.preview?.image?.url)
      .filter((u): u is string => typeof u === 'string'),
    hasOriginalBackup: mf.has('original_body'),
    hasHebrewTitle: mf.has('title_he'),
    hasHebrewDescription: mf.has('description_he'),
  };
}

// ── GraphQL mutations and queries ────────────────────────────────────────────

const QUERY_COLLECTION_BY_HANDLE = `
  query CollectionByHandle($handle: String!) {
    collectionByHandle(handle: $handle) { id title }
  }
`;

const MUTATION_COLLECTION_CREATE = `
  mutation CollectionCreate($input: CollectionInput!) {
    collectionCreate(input: $input) {
      collection { id handle }
      userErrors { field message }
    }
  }
`;

const QUERY_PUBLICATIONS = `
  query GetPublications {
    publications(first: 20) {
      nodes { id name }
    }
  }
`;

const MUTATION_PUBLISHABLE_PUBLISH = `
  mutation PublishablePublish($id: ID!, $input: [PublicationInput!]!) {
    publishablePublish(id: $id, input: $input) {
      publishable { ... on Collection { id } }
      userErrors { field message }
    }
  }
`;

const QUERY_PRODUCTS_PUBLICATIONS = `
  query ProductsPublications($cursor: String) {
    products(first: 50, after: $cursor) {
      pageInfo { hasNextPage endCursor }
      nodes {
        id
        status
        resourcePublications(first: 25) {
          nodes { isPublished publication { id } }
        }
      }
    }
  }
`;

const QUERY_COLLECTIONS_PUBLICATIONS = `
  query CollectionsPublications($cursor: String) {
    collections(first: 50, after: $cursor) {
      pageInfo { hasNextPage endCursor }
      nodes {
        id
        resourcePublications(first: 25) {
          nodes { isPublished publication { id } }
        }
      }
    }
  }
`;

const QUERY_PRODUCT_BY_IDENTIFIER = `
  query ProductBySlug($identifier: ProductIdentifierInput!) {
    productByIdentifier(identifier: $identifier) { id title }
  }
`;

const MUTATION_STAGED_UPLOADS_CREATE = `
  mutation StagedUploadsCreate($input: [StagedUploadInput!]!) {
    stagedUploadsCreate(input: $input) {
      stagedTargets {
        url
        resourceUrl
        parameters { name value }
      }
      userErrors { field message }
    }
  }
`;

const MUTATION_PRODUCT_CREATE = `
  mutation ProductCreate($input: ProductInput!, $media: [CreateMediaInput!]) {
    productCreate(input: $input, media: $media) {
      product {
        id
        variants(first: 1) { nodes { id } }
      }
      userErrors { field message }
    }
  }
`;

const MUTATION_PRODUCT_VARIANTS_BULK_UPDATE = `
  mutation ProductVariantsBulkUpdate($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
    productVariantsBulkUpdate(productId: $productId, variants: $variants) {
      product { id }
      userErrors { field message }
    }
  }
`;

const QUERY_PRODUCT_DEFAULT_VARIANT = `
  query ProductDefaultVariant($id: ID!) {
    product(id: $id) { variants(first: 1) { nodes { id } } }
  }
`;

const MUTATION_PRODUCT_STATUS_UPDATE = `
  mutation ProductStatusUpdate($input: ProductInput!) {
    productUpdate(input: $input) {
      product { id status }
      userErrors { field message }
    }
  }
`;

const MUTATION_COLLECTION_UPDATE = `
  mutation CollectionUpdate($input: CollectionInput!) {
    collectionUpdate(input: $input) {
      collection { id }
      userErrors { field message }
    }
  }
`;

const MUTATION_COLLECTION_ADD_PRODUCTS = `
  mutation CollectionAddProducts($id: ID!, $productIds: [ID!]!) {
    collectionAddProducts(id: $id, productIds: $productIds) {
      collection { id }
      userErrors { field message }
    }
  }
`;

const MUTATION_METAFIELD_DEFINITION_CREATE = `
  mutation MetafieldDefinitionCreate($definition: MetafieldDefinitionInput!) {
    metafieldDefinitionCreate(definition: $definition) {
      createdDefinition { id name namespace key }
      userErrors { field message code }
    }
  }
`;

const MUTATION_METAFIELD_DEFINITION_UPDATE = `
  mutation MetafieldDefinitionUpdate($definition: MetafieldDefinitionUpdateInput!) {
    metafieldDefinitionUpdate(definition: $definition) {
      updatedDefinition { id }
      userErrors { field message code }
    }
  }
`;

// ── ShopifyClientImpl ────────────────────────────────────────────────────────

/**
 * Real ShopifyClient implementation using @shopify/shopify-api v13.
 * API version pinned to 2026-01 per Decision 2 #2.
 * All mutations check userErrors[] and throw ShopifyOperationError on failure.
 * [Decision 2, AR16–AR20, Story 7.2–7.4]
 */
export class ShopifyClientImpl implements ShopifyClient {
  private readonly gqlClient;
  /** Guzmmelier Headless publication GID — fetched once and cached. */
  private headlessPublicationId: string | null = null;

  constructor(env: ShopifyEnv) {
    const shopify = shopifyApi({
      apiSecretKey: env.SHOPIFY_API_SECRET_KEY,
      apiVersion: ApiVersion.January26,
      isCustomStoreApp: true,
      adminApiAccessToken: env.SHOPIFY_ADMIN_API_ACCESS_TOKEN,
      isEmbeddedApp: false,
      hostName: env.SHOPIFY_STORE_DOMAIN,
    });
    const session = shopify.session.customAppSession(env.SHOPIFY_STORE_DOMAIN);
    this.gqlClient = new shopify.clients.Graphql({ session });
  }

  // ── Metafield definitions ──────────────────────────────────────────────────

  async ensureMetafieldDefinitions(defs: MetafieldDefinitionInput[]): Promise<void> {
    for (const def of defs) {
      const access = def.storefront ? { storefront: 'PUBLIC_READ' } : undefined;

      const resp = await this.gqlClient.request(MUTATION_METAFIELD_DEFINITION_CREATE, {
        variables: {
          definition: {
            namespace: def.namespace,
            key: def.key,
            type: def.type,
            name: def.name,
            ownerType: def.ownerType,
            ...(access ? { access } : {}),
          },
        },
      });
      const data = resp.data as {
        metafieldDefinitionCreate: {
          createdDefinition: unknown;
          userErrors: Array<{ field: string[]; message: string; code: string }>;
        };
      };
      const ue = data.metafieldDefinitionCreate.userErrors;
      // A pre-existing definition is non-fatal. Shopify reports this as either
      // ALREADY_EXISTS or TAKEN ("key in use") depending on the path. [Decision 2 #13]
      const alreadyExists = ue.some(
        (e) => e.code === 'ALREADY_EXISTS' || e.code === 'TAKEN' || /in use|already/i.test(e.message),
      );
      const fatal = ue.filter(
        (e) =>
          e.code !== 'ALREADY_EXISTS' &&
          e.code !== 'TAKEN' &&
          !/in use|already/i.test(e.message),
      );
      if (fatal.length > 0) {
        throw new ShopifyOperationError('metafieldDefinitionCreate', fatal);
      }

      // If the definition already existed and needs Storefront access, update it
      // (idempotent) so previously-created definitions also become site-readable.
      if (alreadyExists && access) {
        const upResp = await this.gqlClient.request(MUTATION_METAFIELD_DEFINITION_UPDATE, {
          variables: {
            definition: {
              namespace: def.namespace,
              key: def.key,
              ownerType: def.ownerType,
              access,
            },
          },
        });
        const upData = upResp.data as {
          metafieldDefinitionUpdate: {
            userErrors: Array<{ field: string[]; message: string; code: string }>;
          };
        };
        if (upData.metafieldDefinitionUpdate.userErrors.length > 0) {
          throw new ShopifyOperationError(
            'metafieldDefinitionUpdate',
            upData.metafieldDefinitionUpdate.userErrors,
          );
        }
      }
    }
  }

  // ── Collections ───────────────────────────────────────────────────────────

  async findOrCreateCollection(input: CollectionInput): Promise<string> {
    // Check existing
    const checkResp = await this.gqlClient.request(QUERY_COLLECTION_BY_HANDLE, {
      variables: { handle: input.handle },
    });
    const existing = (checkResp.data as { collectionByHandle: { id: string } | null })
      .collectionByHandle;
    if (existing) return existing.id;

    // Create
    const createResp = await this.gqlClient.request(MUTATION_COLLECTION_CREATE, {
      variables: {
        input: {
          title: input.title,
          handle: input.handle,
          descriptionHtml: sanitizeGalleryHtml(input.bodyHtml),
          metafields: input.metafields.map((m) => ({
            namespace: m.namespace,
            key: m.key,
            type: m.type,
            value: m.value,
          })),
        },
      },
    });
    const createData = (
      createResp.data as {
        collectionCreate: {
          collection: { id: string } | null;
          userErrors: Array<{ field: string[]; message: string }>;
        };
      }
    ).collectionCreate;
    if (createData.userErrors.length > 0) {
      throw new ShopifyOperationError('collectionCreate', createData.userErrors);
    }
    const collectionId = createData.collection!.id;

    // Publish to Guzmmelier Headless (Storefront API channel the site reads)
    const pubId = await this.getHeadlessPublicationId();
    if (pubId) {
      const pubResp = await this.gqlClient.request(MUTATION_PUBLISHABLE_PUBLISH, {
        variables: { id: collectionId, input: [{ publicationId: pubId }] },
      });
      const pubData = (
        pubResp.data as {
          publishablePublish: { userErrors: Array<{ field: string[]; message: string }> };
        }
      ).publishablePublish;
      if (pubData.userErrors.length > 0) {
        throw new ShopifyOperationError('publishablePublish', pubData.userErrors);
      }
    }

    return collectionId;
  }

  private async getHeadlessPublicationId(): Promise<string | null> {
    if (this.headlessPublicationId !== null) return this.headlessPublicationId;
    const resp = await this.gqlClient.request(QUERY_PUBLICATIONS, {});
    const pubs = (
      resp.data as { publications: { nodes: Array<{ id: string; name: string }> } }
    ).publications.nodes;
    // Prefer the exact "Guzmmelier Headless" channel; fall back to any headless.
    const headless =
      pubs.find((p) => /guzmmelier/i.test(p.name) && /headless/i.test(p.name)) ??
      pubs.find((p) => /headless/i.test(p.name));
    this.headlessPublicationId = headless?.id ?? null;
    return this.headlessPublicationId;
  }

  // ── Product lookup ────────────────────────────────────────────────────────

  async findProductBySlug(slug: string): Promise<string | null> {
    // Custom-ID lookup requires the `adi_s.product_slug` metafield definition to
    // be type `id` (which auto-enables unique values). When it isn't configured
    // that way, Shopify rejects the query; we then treat the product as "not
    // found" and rely on push_log.json for idempotency instead of throwing.
    // [Phase 1 hardening: migrate product_slug to type `id` for cross-run dedupe.]
    try {
      const resp = await this.gqlClient.request(QUERY_PRODUCT_BY_IDENTIFIER, {
        variables: {
          identifier: {
            customId: { namespace: 'adi_s', key: 'product_slug', value: slug },
          },
        },
      });
      const product = (resp.data as { productByIdentifier: { id: string } | null })
        .productByIdentifier;
      return product?.id ?? null;
    } catch {
      return null;
    }
  }

  // ── Staged image upload ───────────────────────────────────────────────────

  async stageImageUpload(localPath: string, filename: string, mimeType: string): Promise<string> {
    const { size } = await stat(localPath);

    const stageResp = await this.gqlClient.request(MUTATION_STAGED_UPLOADS_CREATE, {
      variables: {
        // httpMethod MUST be POST: Shopify signs the GCS upload for this method,
        // and the parameters returned are a POST form policy. Omitting it yields
        // a signature mismatch (SignatureDoesNotMatch) on the upload. 
        input: [{ filename, mimeType, fileSize: String(size), resource: 'IMAGE', httpMethod: 'POST' }],
      },
    });
    const stageData = (
      stageResp.data as {
        stagedUploadsCreate: {
          stagedTargets: Array<{
            url: string;
            resourceUrl: string;
            parameters: Array<{ name: string; value: string }>;
          }>;
          userErrors: Array<{ field: string[]; message: string }>;
        };
      }
    ).stagedUploadsCreate;

    if (stageData.userErrors.length > 0) {
      throw new ShopifyOperationError('stagedUploadsCreate', stageData.userErrors);
    }

    const target = stageData.stagedTargets[0];
    if (!target) throw new Error(`stagedUploadsCreate returned no targets for ${filename}`);

    // Upload bytes to signed URL using form data [Decision 2 #9]
    const fileBytes = await readFile(localPath);
    const form = new FormData();
    for (const { name, value } of target.parameters) {
      form.append(name, value);
    }
    form.append('file', new Blob([fileBytes], { type: mimeType }), filename);

    const uploadResp = await fetch(target.url, { method: 'POST', body: form });
    if (!uploadResp.ok) {
      const body = await uploadResp.text().catch(() => '');
      throw new Error(
        `Staged upload POST failed for ${filename}: ${uploadResp.status} ${uploadResp.statusText} :: ${body.slice(0, 600)}`,
      );
    }

    return target.resourceUrl;
  }

  // ── Product create ────────────────────────────────────────────────────────

  async createProductDraft(input: ProductDraftInput, media: StagedMedia[]): Promise<string> {
    const mediaInput = media.map((m) => ({
      originalSource: m.resourceUrl,
      alt: m.altText ?? input.title,
      mediaContentType: 'IMAGE',
    }));

    const productInput = {
      title: input.title,
      descriptionHtml: sanitizeGalleryHtml(input.bodyHtml),
      vendor: input.vendor,
      productType: input.productType,
      tags: input.purchaseMode === 'contact_for_price'
        ? [...input.tags, 'contact-for-price']
        : input.tags,
      status: 'DRAFT',
      metafields: input.metafields.map((m) => ({
        namespace: m.namespace,
        key: m.key,
        type: m.type,
        value: m.value,
      })),
      seo: {
        title: input.seo.metaTitle,
        description: input.seo.metaDescription,
      },
    };

    const resp = await this.gqlClient.request(MUTATION_PRODUCT_CREATE, {
      variables: { input: productInput, media: mediaInput.length > 0 ? mediaInput : undefined },
    });
    const data = (
      resp.data as {
        productCreate: {
          product: { id: string; variants: { nodes: Array<{ id: string }> } } | null;
          userErrors: Array<{ field: string[]; message: string }>;
        };
      }
    ).productCreate;

    if (data.userErrors.length > 0) {
      throw new ShopifyOperationError('productCreate', data.userErrors);
    }
    const product = data.product!;
    const productGid = product.id;

    // productCreate no longer accepts variants inline (API 2026-01). The default
    // variant is auto-created; set its price for priced items. contact_for_price
    // keeps the default 0.00, paired with the contact-for-price tag/metafield.
    if (input.purchaseMode === 'priced' && input.price != null) {
      const variantGid = product.variants.nodes[0]?.id;
      if (variantGid) {
        const vResp = await this.gqlClient.request(MUTATION_PRODUCT_VARIANTS_BULK_UPDATE, {
          variables: {
            productId: productGid,
            variants: [{ id: variantGid, price: input.price }],
          },
        });
        const vData = (
          vResp.data as {
            productVariantsBulkUpdate: {
              userErrors: Array<{ field: string[]; message: string }>;
            };
          }
        ).productVariantsBulkUpdate;
        if (vData.userErrors.length > 0) {
          throw new ShopifyOperationError('productVariantsBulkUpdate', vData.userErrors);
        }
      }
    }
    return productGid;
  }

  // ── Collection assignment ─────────────────────────────────────────────────

  async assignProductToCollection(productGid: string, collectionGid: string): Promise<void> {
    const resp = await this.gqlClient.request(MUTATION_COLLECTION_ADD_PRODUCTS, {
      variables: { id: collectionGid, productIds: [productGid] },
    });
    const data = (
      resp.data as {
        collectionAddProducts: {
          collection: unknown;
          userErrors: Array<{ field: string[]; message: string }>;
        };
      }
    ).collectionAddProducts;
    if (data.userErrors.length > 0) {
      throw new ShopifyOperationError('collectionAddProducts', data.userErrors);
    }
  }

  async setCollectionImage(
    collectionGid: string,
    imageSrc: string,
    altText: string | null,
  ): Promise<void> {
    const resp = await this.gqlClient.request(MUTATION_COLLECTION_UPDATE, {
      variables: {
        input: { id: collectionGid, image: { src: imageSrc, altText: altText ?? undefined } },
      },
    });
    const data = (
      resp.data as {
        collectionUpdate: {
          collection: unknown;
          userErrors: Array<{ field: string[]; message: string }>;
        };
      }
    ).collectionUpdate;
    if (data.userErrors.length > 0) {
      throw new ShopifyOperationError('collectionUpdate', data.userErrors);
    }
  }

  // ── Read existing products (enhance flow) ──────────────────────────────────

  async listAllProducts(): Promise<ExistingProduct[]> {
    const out: ExistingProduct[] = [];
    let cursor: string | null = null;
    do {
      const resp = await this.gqlClient.request(QUERY_ALL_PRODUCTS, { variables: { cursor } });
      const conn = (
        resp.data as {
          products: { pageInfo: { hasNextPage: boolean; endCursor: string }; nodes: RawProductNode[] };
        }
      ).products;
      out.push(...conn.nodes.map(mapProductNode));
      cursor = conn.pageInfo.hasNextPage ? conn.pageInfo.endCursor : null;
    } while (cursor != null);
    return out;
  }

  async listProductsInCollection(handle: string): Promise<ExistingProduct[]> {
    const out: ExistingProduct[] = [];
    let cursor: string | null = null;
    do {
      const resp = await this.gqlClient.request(QUERY_COLLECTION_PRODUCTS, {
        variables: { handle, cursor },
      });
      const col = (
        resp.data as {
          collectionByHandle: {
            products: { pageInfo: { hasNextPage: boolean; endCursor: string }; nodes: RawProductNode[] };
          } | null;
        }
      ).collectionByHandle;
      if (col == null) return out;
      out.push(...col.products.nodes.map(mapProductNode));
      cursor = col.products.pageInfo.hasNextPage ? col.products.pageInfo.endCursor : null;
    } while (cursor != null);
    return out;
  }

  async updateProductListing(productGid: string, update: ProductListingUpdate): Promise<void> {
    const metafields =
      update.originalBodyHtml != null
        ? [
            {
              namespace: 'adi_s',
              key: 'original_body',
              type: 'multi_line_text_field',
              value: update.originalBodyHtml,
            },
          ]
        : [];

    const input: Record<string, unknown> = {
      id: productGid,
      title: update.title,
      descriptionHtml: sanitizeGalleryHtml(update.descriptionHtml),
      seo: { title: update.seo.metaTitle, description: update.seo.metaDescription },
      tags: update.tags,
    };
    if (metafields.length > 0) input.metafields = metafields;

    const resp = await this.gqlClient.request(MUTATION_PRODUCT_UPDATE, { variables: { input } });
    const data = (
      resp.data as {
        productUpdate: {
          product: { id: string } | null;
          userErrors: Array<{ field: string[]; message: string }>;
        };
      }
    ).productUpdate;
    if (data.userErrors.length > 0) {
      throw new ShopifyOperationError('productUpdate', data.userErrors);
    }
  }

  async listRecentOrders(limit = 50): Promise<JunOrderSummary[]> {
    const resp = await this.gqlClient.request(QUERY_RECENT_ORDERS, {
      variables: { first: Math.min(limit, 50) },
    });
    const data = resp.data as {
      orders: { nodes: RawOrderNode[] } | null;
    };
    if (!data.orders) return [];
    return data.orders.nodes.map(mapOrderNode);
  }

  async setProductStatus(
    productGid: string,
    status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED',
  ): Promise<void> {
    const resp = await this.gqlClient.request(MUTATION_PRODUCT_STATUS_UPDATE, {
      variables: { input: { id: productGid, status } },
    });
    const data = (
      resp.data as {
        productUpdate: {
          product: { id: string } | null;
          userErrors: Array<{ field: string[]; message: string }>;
        };
      }
    ).productUpdate;
    if (data.userErrors.length > 0) {
      throw new ShopifyOperationError('productUpdate(status)', data.userErrors);
    }
  }

  async getHeadlessCoverage(): Promise<HeadlessCoverage> {
    const pubId = await this.getHeadlessPublicationId();
    if (!pubId) {
      return {
        headlessFound: false,
        activeProducts: 0,
        activeNotPublished: 0,
        totalCollections: 0,
        collectionsNotPublished: 0,
      };
    }

    const onHeadless = (
      pubs: Array<{ isPublished: boolean; publication: { id: string } }>,
    ): boolean => pubs.some((n) => n.isPublished && n.publication.id === pubId);

    let activeProducts = 0;
    let activeNotPublished = 0;
    let cursor: string | null = null;
    do {
      const resp = await this.gqlClient.request(QUERY_PRODUCTS_PUBLICATIONS, {
        variables: { cursor },
      });
      const conn = (
        resp.data as {
          products: {
            pageInfo: { hasNextPage: boolean; endCursor: string };
            nodes: Array<{
              status: string;
              resourcePublications: { nodes: Array<{ isPublished: boolean; publication: { id: string } }> };
            }>;
          };
        }
      ).products;
      for (const node of conn.nodes) {
        if (node.status !== 'ACTIVE') continue;
        activeProducts += 1;
        if (!onHeadless(node.resourcePublications.nodes)) activeNotPublished += 1;
      }
      cursor = conn.pageInfo.hasNextPage ? conn.pageInfo.endCursor : null;
    } while (cursor != null);

    let totalCollections = 0;
    let collectionsNotPublished = 0;
    cursor = null;
    do {
      const resp = await this.gqlClient.request(QUERY_COLLECTIONS_PUBLICATIONS, {
        variables: { cursor },
      });
      const conn = (
        resp.data as {
          collections: {
            pageInfo: { hasNextPage: boolean; endCursor: string };
            nodes: Array<{
              resourcePublications: { nodes: Array<{ isPublished: boolean; publication: { id: string } }> };
            }>;
          };
        }
      ).collections;
      for (const node of conn.nodes) {
        totalCollections += 1;
        if (!onHeadless(node.resourcePublications.nodes)) collectionsNotPublished += 1;
      }
      cursor = conn.pageInfo.hasNextPage ? conn.pageInfo.endCursor : null;
    } while (cursor != null);

    return {
      headlessFound: true,
      activeProducts,
      activeNotPublished,
      totalCollections,
      collectionsNotPublished,
    };
  }

  async publishActiveToHeadless(): Promise<{ products: number; collections: number }> {
    const pubId = await this.getHeadlessPublicationId();
    if (!pubId) {
      throw new Error('Guzmmelier Headless publication not found — cannot publish.');
    }

    const onHeadless = (
      pubs: Array<{ isPublished: boolean; publication: { id: string } }>,
    ): boolean => pubs.some((n) => n.isPublished && n.publication.id === pubId);

    const publish = async (id: string, label: string): Promise<void> => {
      const resp = await this.gqlClient.request(MUTATION_PUBLISHABLE_PUBLISH, {
        variables: { id, input: [{ publicationId: pubId }] },
      });
      const data = (
        resp.data as {
          publishablePublish: { userErrors: Array<{ field: string[]; message: string }> };
        }
      ).publishablePublish;
      if (data.userErrors.length > 0) {
        throw new ShopifyOperationError(`publishablePublish(${label})`, data.userErrors);
      }
    };

    let products = 0;
    let cursor: string | null = null;
    do {
      const resp = await this.gqlClient.request(QUERY_PRODUCTS_PUBLICATIONS, {
        variables: { cursor },
      });
      const conn = (
        resp.data as {
          products: {
            pageInfo: { hasNextPage: boolean; endCursor: string };
            nodes: Array<{
              id: string;
              status: string;
              resourcePublications: { nodes: Array<{ isPublished: boolean; publication: { id: string } }> };
            }>;
          };
        }
      ).products;
      for (const node of conn.nodes) {
        if (node.status !== 'ACTIVE') continue;
        if (onHeadless(node.resourcePublications.nodes)) continue;
        await publish(node.id, 'product');
        products += 1;
      }
      cursor = conn.pageInfo.hasNextPage ? conn.pageInfo.endCursor : null;
    } while (cursor != null);

    let collections = 0;
    cursor = null;
    do {
      const resp = await this.gqlClient.request(QUERY_COLLECTIONS_PUBLICATIONS, {
        variables: { cursor },
      });
      const conn = (
        resp.data as {
          collections: {
            pageInfo: { hasNextPage: boolean; endCursor: string };
            nodes: Array<{
              id: string;
              resourcePublications: { nodes: Array<{ isPublished: boolean; publication: { id: string } }> };
            }>;
          };
        }
      ).collections;
      for (const node of conn.nodes) {
        if (onHeadless(node.resourcePublications.nodes)) continue;
        await publish(node.id, 'collection');
        collections += 1;
      }
      cursor = conn.pageInfo.hasNextPage ? conn.pageInfo.endCursor : null;
    } while (cursor != null);

    return { products, collections };
  }

  async updateProductPrice(productGid: string, price: string): Promise<void> {
    const vResp = await this.gqlClient.request(QUERY_PRODUCT_DEFAULT_VARIANT, {
      variables: { id: productGid },
    });
    const variantGid = (
      vResp.data as { product: { variants: { nodes: Array<{ id: string }> } } | null }
    ).product?.variants.nodes[0]?.id;
    if (!variantGid) {
      throw new Error(`No default variant found for product ${productGid}`);
    }
    const resp = await this.gqlClient.request(MUTATION_PRODUCT_VARIANTS_BULK_UPDATE, {
      variables: { productId: productGid, variants: [{ id: variantGid, price }] },
    });
    const data = (
      resp.data as {
        productVariantsBulkUpdate: {
          userErrors: Array<{ field: string[]; message: string }>;
        };
      }
    ).productVariantsBulkUpdate;
    if (data.userErrors.length > 0) {
      throw new ShopifyOperationError('productVariantsBulkUpdate(price)', data.userErrors);
    }
  }
}
