/**
 * Upload non-product site images to Shopify (portrait, hero, exhibition).
 *
 * Drop files in inputs/site/ — see inputs/site/README.md
 *
 *   node --env-file=.env --import tsx scripts/upload-site-assets.mjs [--dry-run|--apply]
 *   node --env-file=.env scripts/upload-site-assets.mjs --apply --artist itzik-mevorah
 */

import { readFile, access } from 'node:fs/promises';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ShopifyClientImpl } from '../src/shopify/client-impl.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SITE_DIR = join(ROOT, 'inputs', 'site');
const API = '2026-01';
const APPLY = process.argv.includes('--apply');
const DRY = !APPLY;
const artistHandle =
  process.argv.find((a, i) => process.argv[i - 1] === '--artist') ?? 'itzik-mevorah';

const PORTRAIT_NAMES = ['artist-portrait.jpg', 'artist-portrait.png', 'artist-portrait.webp'];
const HERO_NAMES = ['hero.jpg', 'hero.png', 'hero.webp'];
const EXHIBITION_BANNER_NAMES = [
  'exhibition-banner.jpg',
  'exhibition-banner.png',
  'exhibition-banner.webp',
];

const EXTRA_METAFIELD_DEFS = [
  {
    namespace: 'adi_s',
    key: 'home_hero',
    type: 'json',
    name: 'Home Hero',
    ownerType: 'COLLECTION',
    storefront: true,
  },
  {
    namespace: 'adi_s',
    key: 'current_exhibition',
    type: 'json',
    name: 'Current Exhibition',
    ownerType: 'COLLECTION',
    storefront: true,
  },
];

function mimeFromExt(filename) {
  const ext = extname(filename).toLowerCase();
  return (
    { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }[
      ext
    ] ?? 'application/octet-stream'
  );
}

async function firstExisting(names) {
  for (const name of names) {
    const path = join(SITE_DIR, name);
    try {
      await access(path);
      return path;
    } catch {
      /* try next */
    }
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

  console.log(DRY ? '=== DRY RUN ===' : '=== UPLOAD SITE ASSETS ===');
  console.log(`Artist collection: ${artistHandle}\n`);

  const client = new ShopifyClientImpl({
    SHOPIFY_STORE_DOMAIN: domain,
    SHOPIFY_ADMIN_API_ACCESS_TOKEN: token,
    SHOPIFY_API_SECRET_KEY: secret,
  });

  if (!DRY) {
    await client.ensureMetafieldDefinitions(EXTRA_METAFIELD_DEFS);
  }

  const collectionGid = await client.findOrCreateCollection({
    handle: artistHandle,
    title: artistHandle,
    bodyHtml: '',
    metafields: [],
  });

  const portraitPath = await firstExisting(PORTRAIT_NAMES);
  const heroPath = await firstExisting(HERO_NAMES);
  const bannerPath = await firstExisting(EXHIBITION_BANNER_NAMES);
  let exhibitionJson = null;
  try {
    exhibitionJson = JSON.parse(await readFile(join(SITE_DIR, 'exhibition.json'), 'utf8'));
  } catch {
    /* optional */
  }

  if (!portraitPath && !heroPath && !bannerPath && !exhibitionJson) {
    console.log('Nothing to upload. Add files to inputs/site/ (see README.md).');
    process.exit(0);
  }

  if (portraitPath) {
    console.log(`Portrait: ${portraitPath.split(/[/\\]/).pop()}`);
    if (DRY) {
      console.log('  [dry-run] set collection image → live artist portrait');
    } else {
      const name = portraitPath.split(/[/\\]/).pop();
      const url = await client.stageImageUpload(portraitPath, name, mimeFromExt(name));
      await client.setCollectionImage(collectionGid, url, 'Artist portrait');
      console.log('  ✓ collection portrait uploaded (homepage spotlight + artist page)');
    }
  }

  if (heroPath) {
    console.log(`Hero: ${heroPath.split(/[/\\]/).pop()}`);
    if (DRY) {
      console.log('  [dry-run] set adi_s.home_hero metafield');
    } else {
      const name = heroPath.split(/[/\\]/).pop();
      const url = await client.stageImageUpload(heroPath, name, mimeFromExt(name));
      const heroMeta = { url, altText: 'Featured hero', linkPath: `/artists/${artistHandle}` };
      await setCollectionJsonMetafield(domain, token, collectionGid, 'home_hero', heroMeta);
      console.log('  ✓ home hero metafield set');
    }
  }

  if (exhibitionJson || bannerPath) {
    console.log('Exhibition:', exhibitionJson ? 'exhibition.json' : '(banner only)');
    if (DRY) {
      console.log('  [dry-run] set adi_s.current_exhibition metafield');
    } else {
      const payload = { ...(exhibitionJson ?? { active: true, title: 'Exhibition' }) };
      if (bannerPath) {
        const name = bannerPath.split(/[/\\]/).pop();
        payload.bannerUrl = await client.stageImageUpload(bannerPath, name, mimeFromExt(name));
        console.log('  ✓ exhibition banner uploaded');
      }
      await setCollectionJsonMetafield(
        domain,
        token,
        collectionGid,
        'current_exhibition',
        payload,
      );
      console.log('  ✓ current_exhibition metafield set');
    }
  }

  console.log('\nDone. Portrait updates the live site immediately.');
  console.log('Hero + exhibition need a small site code read (see docs/site-assets-workflow.md).');
  if (DRY) console.log('Re-run with --apply to upload.');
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

async function setCollectionJsonMetafield(domain, token, ownerId, key, value) {
  const data = await gql(
    domain,
    token,
    `mutation($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) {
        userErrors { field message }
      }
    }`,
    {
      metafields: [
        {
          ownerId,
          namespace: 'adi_s',
          key,
          type: 'json',
          value: JSON.stringify(value),
        },
      ],
    },
  );
  const err = data.metafieldsSet.userErrors;
  if (err?.length) throw new Error(`metafieldsSet(${key}): ${JSON.stringify(err)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
