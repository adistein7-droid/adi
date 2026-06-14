import '@shopify/shopify-api/adapters/node';
import { shopifyApi, ApiVersion } from '@shopify/shopify-api';
import { readFile, stat } from 'node:fs/promises';
import type {
  ShopifyClient,
  CollectionInput,
  MetafieldDefinitionInput,
  ProductDraftInput,
  StagedMedia,
  ShopifyOperationError as ShopifyOpError,
} from './client.js';
import { ShopifyOperationError } from './client.js';
import type { ShopifyEnv } from '../config/env.js';
import { sanitizeGalleryHtml } from '../util/sanitize-html.js';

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

// ── ShopifyClientImpl ────────────────────────────────────────────────────────

/**
 * Real ShopifyClient implementation using @shopify/shopify-api v13.
 * API version pinned to 2026-01 per Decision 2 #2.
 * All mutations check userErrors[] and throw ShopifyOperationError on failure.
 * [Decision 2, AR16–AR20, Story 7.2–7.4]
 */
export class ShopifyClientImpl implements ShopifyClient {
  private readonly gqlClient;
  /** Online Store publication GID — fetched once and cached. */
  private onlineStorePublicationId: string | null = null;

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
      const resp = await this.gqlClient.request(MUTATION_METAFIELD_DEFINITION_CREATE, {
        variables: {
          definition: {
            namespace: def.namespace,
            key: def.key,
            type: def.type,
            name: def.name,
            ownerType: def.ownerType,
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
      // Code ALREADY_EXISTS is non-fatal — definition already registered [Decision 2 #13]
      const fatal = ue.filter((e) => e.code !== 'ALREADY_EXISTS');
      if (fatal.length > 0) {
        throw new ShopifyOperationError('metafieldDefinitionCreate', fatal);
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

    // Publish to Online Store [Decision 2 #10]
    const pubId = await this.getOnlineStorePublicationId();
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

  private async getOnlineStorePublicationId(): Promise<string | null> {
    if (this.onlineStorePublicationId !== null) return this.onlineStorePublicationId;
    const resp = await this.gqlClient.request(QUERY_PUBLICATIONS, {});
    const pubs = (
      resp.data as { publications: { nodes: Array<{ id: string; name: string }> } }
    ).publications.nodes;
    const onlineStore = pubs.find((p) => p.name === 'Online Store');
    this.onlineStorePublicationId = onlineStore?.id ?? null;
    return this.onlineStorePublicationId;
  }

  // ── Product lookup ────────────────────────────────────────────────────────

  async findProductBySlug(slug: string): Promise<string | null> {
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
  }

  // ── Staged image upload ───────────────────────────────────────────────────

  async stageImageUpload(localPath: string, filename: string, mimeType: string): Promise<string> {
    const { size } = await stat(localPath);

    const stageResp = await this.gqlClient.request(MUTATION_STAGED_UPLOADS_CREATE, {
      variables: {
        input: [{ filename, mimeType, fileSize: String(size), resource: 'IMAGE' }],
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
      throw new Error(
        `Staged upload POST failed for ${filename}: ${uploadResp.status} ${uploadResp.statusText}`,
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

    const variants =
      input.purchaseMode === 'priced' && input.price != null
        ? [{ price: input.price }]
        : [{ price: '0.00' }]; // contact_for_price: $0 + tags + metafield signal

    const productInput = {
      title: input.title,
      bodyHtml: sanitizeGalleryHtml(input.bodyHtml),
      vendor: input.vendor,
      productType: input.productType,
      tags: input.purchaseMode === 'contact_for_price'
        ? [...input.tags, 'contact-for-price']
        : input.tags,
      status: 'DRAFT',
      variants,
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
          product: { id: string } | null;
          userErrors: Array<{ field: string[]; message: string }>;
        };
      }
    ).productCreate;

    if (data.userErrors.length > 0) {
      throw new ShopifyOperationError('productCreate', data.userErrors);
    }
    return data.product!.id;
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
}
