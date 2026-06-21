import { readFile, writeFile, rename, access } from 'node:fs/promises';
import { join, resolve, extname, basename, dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { z } from 'zod/v4';
import { ShopifyPayloadsSchema } from '../schemas/shopify.js';
import type { ShopifyClient, MetafieldDefinitionInput } from './client.js';
import type { Logger } from '../logging/logger.js';

// ── Push log ────────────────────────────────────────────────────────────────

const PushLogEntrySchema = z.object({
  productSlug: z.string(),
  status: z.enum(['created', 'skipped', 'failed']),
  shopifyProductId: z.string().optional(),
  error: z.string().optional(),
  completedAt: z.string(),
});

export type PushLogEntry = z.infer<typeof PushLogEntrySchema>;

const PushLogSchema = z.array(PushLogEntrySchema);

async function readPushLog(runDir: string): Promise<PushLogEntry[]> {
  const path = join(runDir, 'push_log.json');
  try {
    await access(path);
    const raw = await readFile(path, 'utf8');
    return PushLogSchema.parse(JSON.parse(raw));
  } catch {
    return [];
  }
}

async function appendPushLogEntry(runDir: string, entry: PushLogEntry): Promise<void> {
  const path = join(runDir, 'push_log.json');
  const existing = await readPushLog(runDir);
  existing.push(entry);
  const tmp = `${path}.${randomBytes(4).toString('hex')}.tmp`;
  await writeFile(tmp, JSON.stringify(existing, null, 2), 'utf8');
  await rename(tmp, path);
}

// ── MIME helper ──────────────────────────────────────────────────────────────

function mimeFromExt(filename: string): string {
  const ext = extname(filename).toLowerCase();
  const map: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
  };
  return map[ext] ?? 'application/octet-stream';
}

// ── Metafield definitions to register ───────────────────────────────────────

// `storefront: true` → readable by the headless site via the Storefront API.
// Internal-only fields (slug, backups, positioning notes) stay admin-only.
const PRODUCT_METAFIELD_DEFS: MetafieldDefinitionInput[] = [
  { namespace: 'adi_s', key: 'product_slug', type: 'single_line_text_field', name: 'Product Slug', ownerType: 'PRODUCT' },
  { namespace: 'adi_s', key: 'artist_name', type: 'single_line_text_field', name: 'Artist Name', ownerType: 'PRODUCT', storefront: true },
  { namespace: 'adi_s', key: 'purchase_mode', type: 'single_line_text_field', name: 'Purchase Mode', ownerType: 'PRODUCT' },
  { namespace: 'adi_s', key: 'contact_for_price', type: 'boolean', name: 'Contact For Price', ownerType: 'PRODUCT', storefront: true },
  { namespace: 'adi_s', key: 'medium', type: 'single_line_text_field', name: 'Medium', ownerType: 'PRODUCT', storefront: true },
  { namespace: 'adi_s', key: 'dimensions', type: 'single_line_text_field', name: 'Dimensions', ownerType: 'PRODUCT', storefront: true },
  { namespace: 'adi_s', key: 'edition_info', type: 'single_line_text_field', name: 'Edition Info', ownerType: 'PRODUCT', storefront: true },
  { namespace: 'adi_s', key: 'collector_angle', type: 'multi_line_text_field', name: 'Collector Angle', ownerType: 'PRODUCT' },
  { namespace: 'adi_s', key: 'original_body', type: 'multi_line_text_field', name: 'Original Body (pre-AI backup)', ownerType: 'PRODUCT' },
];

const COLLECTION_METAFIELD_DEFS: MetafieldDefinitionInput[] = [
  { namespace: 'adi_s', key: 'is_artist', type: 'boolean', name: 'Is Artist', ownerType: 'COLLECTION', storefront: true },
  { namespace: 'adi_s', key: 'short_bio', type: 'multi_line_text_field', name: 'Short Bio', ownerType: 'COLLECTION', storefront: true },
  { namespace: 'adi_s', key: 'social_links', type: 'json', name: 'Social Links', ownerType: 'COLLECTION', storefront: true },
  { namespace: 'adi_s', key: 'palette', type: 'json', name: 'Palette', ownerType: 'COLLECTION', storefront: true },
  { namespace: 'adi_s', key: 'mood_keywords', type: 'json', name: 'Mood Keywords', ownerType: 'COLLECTION', storefront: true },
  { namespace: 'adi_s', key: 'home_hero', type: 'json', name: 'Home Hero', ownerType: 'COLLECTION', storefront: true },
  { namespace: 'adi_s', key: 'current_exhibition', type: 'json', name: 'Current Exhibition', ownerType: 'COLLECTION', storefront: true },
  { namespace: 'adi_s', key: 'home_curation', type: 'json', name: 'Homepage Curation', ownerType: 'COLLECTION', storefront: true },
  { namespace: 'adi_s', key: 'collector_angle', type: 'multi_line_text_field', name: 'Collector Angle', ownerType: 'COLLECTION' },
];

/** Artist portrait filenames, in priority order, looked for in the input dir root. */
const COLLECTION_IMAGE_NAMES = ['collection_image.jpg', 'collection_image.png', 'collection_image.webp'];

/**
 * Normalize a handle the way Shopify does (lowercase, non-alphanumerics → single
 * hyphen, no leading/trailing hyphens). Critical for series handles like
 * `artist--series`: Shopify collapses the `--`, so we must match on the collapsed
 * form everywhere or lookups miss and duplicate collections get created.
 */
function normalizeHandle(handle: string): string {
  return handle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// ── Main orchestrator ────────────────────────────────────────────────────────

export interface PushPayloadsOptions {
  runDir: string;
  /** Absolute or relative path to the artist input directory (e.g. inputs/gil-ezra). */
  inputDir: string;
  client: ShopifyClient;
  logger: Logger;
}

export interface PushPayloadsResult {
  succeeded: number;
  skipped: number;
  failed: number;
  failedSlugs: string[];
}

/**
 * Push orchestrator. Reads shopify_payloads.json, creates collections + draft products,
 * uploads images, assigns collections, and writes push_log.json.
 *
 * Order of operations per Decision 2 #16:
 * 1. Validate payloads schema
 * 2. ensureMetafieldDefinitions (idempotent)
 * 3. findOrCreateCollection for artist + series collections
 * 4. Per product: skip-if-in-log → skip-if-exists → stage images → create draft → assign → log
 * [AR16–AR21, Story 7.2–7.5, FR34–FR40]
 */
export async function pushPayloads(opts: PushPayloadsOptions): Promise<PushPayloadsResult> {
  const { runDir, inputDir, client, logger } = opts;
  const absInputDir = resolve(inputDir);

  // ── 1. Read and validate payloads ─────────────────────────────────────────
  const payloadsPath = join(runDir, 'shopify_payloads.json');
  const raw = await readFile(payloadsPath, 'utf8');
  const payloads = ShopifyPayloadsSchema.parse(JSON.parse(raw));

  logger.info('push', 'Payloads validated', {
    products: String(payloads.products.length),
    series: String(payloads.seriesCollections.length),
  });

  // ── 2. Ensure metafield definitions ───────────────────────────────────────
  logger.info('push', 'Registering metafield definitions');
  await client.ensureMetafieldDefinitions([
    ...PRODUCT_METAFIELD_DEFS,
    ...COLLECTION_METAFIELD_DEFS,
  ]);

  // ── 3. Find or create collections ─────────────────────────────────────────
  const artistHandle = normalizeHandle(payloads.artistCollection.handle);
  logger.info('push', 'Ensuring artist collection', { handle: artistHandle });
  const artistCollectionGid = await client.findOrCreateCollection({
    handle: artistHandle,
    title: payloads.artistCollection.title,
    bodyHtml: payloads.artistCollection.bodyHtml,
    metafields: payloads.artistCollection.metafields,
  });

  const collectionGids = new Map<string, string>();
  collectionGids.set(artistHandle, artistCollectionGid);

  // Artist portrait → collection image (optional). [Headless spec §4.1]
  for (const name of COLLECTION_IMAGE_NAMES) {
    const imgPath = join(absInputDir, name);
    try {
      await access(imgPath);
    } catch {
      continue; // not present — try next candidate
    }
    try {
      logger.info('push', `Setting collection image: ${name}`);
      const resourceUrl = await client.stageImageUpload(imgPath, name, mimeFromExt(name));
      await client.setCollectionImage(
        artistCollectionGid,
        resourceUrl,
        payloads.artistCollection.title,
      );
    } catch (err) {
      // Non-fatal: a missing portrait shouldn't block the product push.
      logger.warn('push', `Could not set collection image: ${err instanceof Error ? err.message : String(err)}`);
    }
    break;
  }

  for (const series of payloads.seriesCollections) {
    const seriesHandle = normalizeHandle(series.handle);
    logger.info('push', 'Ensuring series collection', { handle: seriesHandle });
    const gid = await client.findOrCreateCollection({
      handle: seriesHandle,
      title: series.title,
      bodyHtml: '',
      metafields: [],
    });
    collectionGids.set(seriesHandle, gid);
  }

  // ── 4. Push products ───────────────────────────────────────────────────────
  const existingLog = await readPushLog(runDir);
  const doneSet = new Set(
    existingLog
      .filter((e) => e.status === 'created' || e.status === 'skipped')
      .map((e) => e.productSlug),
  );

  let succeeded = 0;
  let skipped = 0;
  let failed = 0;
  const failedSlugs: string[] = [];

  for (const product of payloads.products) {
    const slug = product.productSlug;

    // Skip if already in push log (crash-resilient re-run) [Decision 2 #15]
    if (doneSet.has(slug)) {
      logger.info('push', `Skipping ${slug} — already in push log`);
      skipped++;
      continue;
    }

    try {
      // Idempotency: skip if product already exists in Shopify [Decision 2 #7, #8]
      const existingGid = await client.findProductBySlug(slug);
      if (existingGid) {
        logger.info('push', `Skipping ${slug} — already exists in Shopify`, { id: existingGid });
        await appendPushLogEntry(runDir, {
          productSlug: slug,
          status: 'skipped',
          shopifyProductId: existingGid,
          completedAt: new Date().toISOString(),
        });
        skipped++;
        continue;
      }

      // Stage images [Decision 2 #9, AR19]
      const stagedMedia: Array<{ resourceUrl: string; altText: string | null }> = [];
      for (const img of product.images) {
        const localPath = join(absInputDir, img.filename);
        const filename = basename(img.filename);
        const mime = mimeFromExt(filename);
        logger.info('push', `Staging image: ${filename}`);
        const resourceUrl = await client.stageImageUpload(localPath, filename, mime);
        stagedMedia.push({ resourceUrl, altText: img.altText ?? null });
      }

      // Create draft product [AR18, Decision 2 #8]
      logger.info('push', `Creating draft product: ${product.title}`);
      const productGid = await client.createProductDraft(
        {
          productSlug: slug,
          title: product.title,
          bodyHtml: product.bodyHtml,
          vendor: product.vendor,
          productType: product.productType,
          tags: product.tags,
          price: product.price ?? null,
          purchaseMode: product.purchaseMode,
          metafields: product.metafields,
          seo: { metaTitle: product.seo.metaTitle, metaDescription: product.seo.metaDescription },
        },
        stagedMedia,
      );

      // Assign to all collections [Decision 2 #10]
      for (const handle of product.collectionHandles) {
        const normHandle = normalizeHandle(handle);
        const collGid = collectionGids.get(normHandle);
        if (collGid) {
          await client.assignProductToCollection(productGid, collGid);
        } else {
          logger.warn('push', `Collection handle '${normHandle}' not found for product ${slug}`);
        }
      }

      await appendPushLogEntry(runDir, {
        productSlug: slug,
        status: 'created',
        shopifyProductId: productGid,
        completedAt: new Date().toISOString(),
      });

      logger.info('push', `Created draft product: ${slug}`, { id: productGid });
      succeeded++;
    } catch (err) {
      // Per-product failure tolerance — log and continue [AR21, Decision 2 #15]
      const message = err instanceof Error ? err.message : String(err);
      logger.warn('push', `Failed to push product ${slug}: ${message}`);
      await appendPushLogEntry(runDir, {
        productSlug: slug,
        status: 'failed',
        error: message,
        completedAt: new Date().toISOString(),
      });
      failed++;
      failedSlugs.push(slug);
    }
  }

  logger.info('push', 'Push complete', {
    succeeded: String(succeeded),
    skipped: String(skipped),
    failed: String(failed),
  });

  return { succeeded, skipped, failed, failedSlugs };
}
