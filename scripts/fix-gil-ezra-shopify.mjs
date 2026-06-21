/**
 * Re-upload failed Gil Ezra product images and set ₪1,250 priced mode.
 * Resizes oversized originals (10247px wide) before Shopify upload.
 *
 *   node --env-file=.env --import tsx scripts/fix-gil-ezra-shopify.mjs [--apply]
 */

import { readFile, stat, mkdir, writeFile } from 'node:fs/promises';
import { join, dirname, extname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { ShopifyClientImpl } from '../src/shopify/client-impl.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const INPUTS = join(ROOT, 'inputs', 'gil-ezra');
const OPT_DIR = join(ROOT, 'outputs', 'gil-ezra', 'optimized-images');
const PUSH_LOG = join(
  ROOT,
  'outputs/gil-ezra/run_20260615_102144_7438/push_log.json',
);
const APPLY = process.argv.includes('--apply');
const PRICE = '1250.00';
const API = '2026-01';
const MAX_WIDTH = 2400;
const JPEG_QUALITY = 85;

async function prepareImage(sourcePath, slug) {
  await mkdir(OPT_DIR, { recursive: true });
  const meta = await sharp(sourcePath).metadata();
  const outPath = join(OPT_DIR, `${slug}-hero.jpg`);

  if ((meta.width ?? 0) <= MAX_WIDTH) {
    return { path: sourcePath, optimized: false, width: meta.width, height: meta.height };
  }

  await sharp(sourcePath)
    .rotate()
    .resize({ width: MAX_WIDTH, withoutEnlargement: true })
    .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
    .toFile(outPath);

  const { size } = await stat(outPath);
  const outMeta = await sharp(outPath).metadata();
  console.log(
    `  optimized ${meta.width}x${meta.height} → ${outMeta.width}x${outMeta.height} (${(size / 1024 / 1024).toFixed(2)} MB)`,
  );
  return { path: outPath, optimized: true, width: outMeta.width, height: outMeta.height };
}

function mimeFromExt(filename) {
  const ext = extname(filename).toLowerCase();
  return (
    { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }[
      ext
    ] ?? 'application/octet-stream'
  );
}

async function gql(domain, token, query, variables = {}) {
  const resp = await fetch(`https://${domain}/admin/api/${API}/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
    body: JSON.stringify({ query, variables }),
  });
  const json = await resp.json();
  if (json.errors?.length) throw new Error(JSON.stringify(json.errors, null, 2));
  return json.data;
}

function errCheck(label, userErrors) {
  if (userErrors?.length) throw new Error(`${label}: ${JSON.stringify(userErrors)}`);
}

async function getProductMedia(domain, token, productId) {
  const data = await gql(
    domain,
    token,
    `query($id: ID!) {
      product(id: $id) {
        id title handle
        tags
        variants(first: 1) { nodes { id price } }
        media(first: 10) {
          nodes {
            id
            ... on MediaImage { status image { url } }
          }
        }
        metafields(first: 10, namespace: "adi_s") { nodes { key value } }
      }
    }`,
    { id: productId },
  );
  return data.product;
}

async function deleteMedia(domain, token, productId, mediaIds) {
  if (!mediaIds.length) return;
  const r = await gql(
    domain,
    token,
    `mutation($productId: ID!, $mediaIds: [ID!]!) {
      productDeleteMedia(productId: $productId, mediaIds: $mediaIds) {
        deletedMediaIds
        mediaUserErrors { field message }
      }
    }`,
    { productId, mediaIds },
  );
  errCheck('productDeleteMedia', r.productDeleteMedia.mediaUserErrors);
}

async function createMedia(domain, token, productId, resourceUrl, alt) {
  const r = await gql(
    domain,
    token,
    `mutation($productId: ID!, $media: [CreateMediaInput!]!) {
      productCreateMedia(productId: $productId, media: $media) {
        media { ... on MediaImage { id status } }
        mediaUserErrors { field message }
      }
    }`,
    {
      productId,
      media: [{ originalSource: resourceUrl, alt, mediaContentType: 'IMAGE' }],
    },
  );
  errCheck('productCreateMedia', r.productCreateMedia.mediaUserErrors);
  return r.productCreateMedia.media;
}

async function updateProduct(domain, token, input) {
  const r = await gql(
    domain,
    token,
    `mutation($input: ProductInput!) {
      productUpdate(input: $input) { userErrors { field message } }
    }`,
    { input },
  );
  errCheck('productUpdate', r.productUpdate.userErrors);
}

async function updateVariantPrice(domain, token, productId, variantId) {
  const r = await gql(
    domain,
    token,
    `mutation($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
      productVariantsBulkUpdate(productId: $productId, variants: $variants) {
        userErrors { field message }
      }
    }`,
    { productId, variants: [{ id: variantId, price: PRICE }] },
  );
  errCheck('productVariantsBulkUpdate', r.productVariantsBulkUpdate.userErrors);
}

async function waitForMedia(domain, token, productId, maxAttempts = 12) {
  for (let i = 0; i < maxAttempts; i++) {
    const p = await getProductMedia(domain, token, productId);
    const media = p.media?.nodes ?? [];
    const img = media.find((m) => m.status === 'READY' && m.image?.url);
    if (img) return img;
    await new Promise((r) => setTimeout(r, 2000));
  }
  return null;
}

async function main() {
  const domain = process.env.SHOPIFY_STORE_DOMAIN;
  const token = process.env.SHOPIFY_ADMIN_API_ACCESS_TOKEN;
  const secret = process.env.SHOPIFY_API_SECRET_KEY;
  if (!domain || !token || !secret) {
    console.error('Missing SHOPIFY_* in .env');
    process.exit(1);
  }

  console.log(APPLY ? '=== FIX GIL EZRA (APPLY) ===' : '=== DRY RUN ===');

  const shop = await gql(domain, token, `{ shop { currencyCode name } }`);
  console.log(`Shop: ${shop.shop.name} (${shop.shop.currencyCode})`);

  const client = new ShopifyClientImpl({
    SHOPIFY_STORE_DOMAIN: domain,
    SHOPIFY_ADMIN_API_ACCESS_TOKEN: token,
    SHOPIFY_API_SECRET_KEY: secret,
  });

  const pushLog = JSON.parse(await readFile(PUSH_LOG, 'utf8'));

  for (const entry of pushLog) {
    const slug = entry.productSlug;
    const productId = entry.shopifyProductId;
    const sourcePath = join(INPUTS, slug, '01_hero.jpg');
    const prepared = await prepareImage(sourcePath, slug);
    const { size } = await stat(prepared.path);
    const mb = (size / 1024 / 1024).toFixed(2);

    const product = await getProductMedia(domain, token, productId);
    const media = product.media?.nodes ?? [];
    const hasWorkingImage = media.some((m) => m.status === 'READY' && m.image?.url);
    const variant = product.variants?.nodes?.[0];

    console.log(`\n${slug} (${(product.title || '').slice(0, 50)})`);
    console.log(`  local image: ${mb} MB | media: ${media.map((m) => m.status).join(', ') || 'none'}`);

    if (!APPLY) {
      console.log(`  [dry-run] price → ${PRICE}, purchase_mode → priced, re-upload if failed`);
      continue;
    }

    // Price + metafields + tags
    const tags = [...new Set([...(product.tags || []), 'Gil Ezra', 'artist:gil-ezra', 'Guzmmelier'])].filter(
      (t) => t !== 'contact-for-price',
    );

    await updateProduct(domain, token, {
      id: productId,
      tags,
      metafields: [
        { namespace: 'adi_s', key: 'purchase_mode', type: 'single_line_text_field', value: 'priced' },
        { namespace: 'adi_s', key: 'contact_for_price', type: 'boolean', value: 'false' },
      ],
    });

    if (variant?.id) {
      await updateVariantPrice(domain, token, productId, variant.id);
    }

    if (hasWorkingImage) {
      console.log('  image OK — price updated');
      continue;
    }

    // Remove broken media before re-upload
    const mediaIds = media.map((m) => m.id).filter(Boolean);
    if (mediaIds.length) {
      await deleteMedia(domain, token, productId, mediaIds);
      console.log(`  deleted ${mediaIds.length} old media`);
    }

    const filename = basename(prepared.path);
    const mime = mimeFromExt(filename);
    console.log(`  staging ${filename} (${mb} MB, ${prepared.width}x${prepared.height})...`);
    const resourceUrl = await client.stageImageUpload(prepared.path, filename, mime);
    await createMedia(domain, token, productId, resourceUrl, product.title);
    const readyMedia = await waitForMedia(domain, token, productId);
    if (readyMedia?.image?.url) {
      console.log(`  ✓ image READY: ${readyMedia.image.url.slice(0, 80)}...`);
    } else {
      console.log('  ⚠ image still processing or failed — check Admin');
    }
  }

  console.log('\nDone. Run publish-artist-headless.mjs gil-ezra --apply --storefront-visible');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
