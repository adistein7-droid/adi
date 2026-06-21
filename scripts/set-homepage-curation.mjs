/**
 * Set homepage hero + featured grid from inputs/site/homepage.json.
 *
 * Agents edit homepage.json (mix per series or explicit handles), then run:
 *   node --env-file=.env --import tsx scripts/set-homepage-curation.mjs --apply
 *
 * The live site reads adi_s.home_curation from Shopify — no Hostinger redeploy.
 */

import { readFile, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ShopifyClientImpl } from '../src/shopify/client-impl.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const CONFIG_PATH = join(ROOT, 'inputs', 'site', 'homepage.json');
const API = '2026-01';
const APPLY = process.argv.includes('--apply');
const DRY = !APPLY;
const artistHandle =
  process.argv.find((a, i) => process.argv[i - 1] === '--artist') ?? 'itzik-mevorah';

const METAFIELD_DEF = {
  namespace: 'adi_s',
  key: 'home_curation',
  type: 'json',
  name: 'Homepage Curation',
  ownerType: 'COLLECTION',
  storefront: true,
};

const DEFAULT_MIX = {
  'itzik-mevorah-one-line': 3,
  'itzik-mevorah-color-portrait': 3,
  'itzik-mevorah-tubeface': 2,
};

async function main() {
  const domain = process.env.SHOPIFY_STORE_DOMAIN;
  const token = process.env.SHOPIFY_ADMIN_API_ACCESS_TOKEN;
  const secret = process.env.SHOPIFY_API_SECRET_KEY;
  if (!domain || !token || !secret) {
    console.error('Missing SHOPIFY_* in .env');
    process.exit(1);
  }

  let config;
  try {
    await access(CONFIG_PATH);
    config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  } catch {
    console.error(`Missing ${CONFIG_PATH}`);
    console.error('Copy inputs/site/homepage.example.json → homepage.json');
    process.exit(1);
  }

  console.log(DRY ? '=== DRY RUN — homepage curation ===' : '=== SET HOMEPAGE CURATION ===');
  console.log(`Artist: ${artistHandle}\n`);

  const client = new ShopifyClientImpl({
    SHOPIFY_STORE_DOMAIN: domain,
    SHOPIFY_ADMIN_API_ACCESS_TOKEN: token,
    SHOPIFY_API_SECRET_KEY: secret,
  });

  if (!DRY) {
    await client.ensureMetafieldDefinitions([METAFIELD_DEF]);
  }

  const collectionGid = await client.findOrCreateCollection({
    handle: artistHandle,
    title: artistHandle,
    bodyHtml: '',
    metafields: [],
  });

  let featuredHandles = config.featuredHandles;
  let heroHandle = config.heroHandle;

  if (!featuredHandles?.length && config.mix) {
    const mix = config.mix;
    const buckets = {};
    for (const [seriesHandle, count] of Object.entries(mix)) {
      const n = Number(count);
      if (n <= 0) continue;
      buckets[seriesHandle] = await fetchCollectionHandles(domain, token, seriesHandle, n);
      console.log(`${seriesHandle}: ${buckets[seriesHandle].length} works`);
    }
    featuredHandles = interleave(mix, buckets);
  }

  if (!featuredHandles?.length) {
    console.error('No featured handles — set featuredHandles[] or mix{} in homepage.json');
    process.exit(1);
  }

  if (!heroHandle) {
    const heroSeries = config.heroSeries ?? 'itzik-mevorah-color-portrait';
    const fromSeries = await fetchCollectionHandles(domain, token, heroSeries, 1);
    heroHandle = fromSeries[0] ?? featuredHandles[0];
    console.log(`Hero from series ${heroSeries}: ${heroHandle}`);
  }

  const payload = {
    heroHandle,
    featuredHandles,
    mix: config.mix ?? null,
    heroSeries: config.heroSeries ?? null,
    updatedAt: new Date().toISOString(),
  };

  console.log('\nResolved curation:');
  console.log(`  hero: ${heroHandle}`);
  console.log(`  featured (${featuredHandles.length}):`);
  for (const h of featuredHandles) console.log(`    - ${h}`);

  if (DRY) {
    console.log('\n[dry-run] Would write adi_s.home_curation metafield');
    return;
  }

  await setCollectionJsonMetafield(domain, token, collectionGid, 'home_curation', payload);
  console.log('\n✓ Homepage curation saved to Shopify. Refresh the site to see changes.');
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

async function fetchCollectionHandles(domain, token, handle, count) {
  const data = await gql(
    domain,
    token,
    `query($h: String!, $n: Int!) {
      collectionByHandle(handle: $h) {
        products(first: $n, sortKey: CREATED, reverse: true) {
          nodes { handle title }
        }
      }
    }`,
    { h: handle, n: count },
  );
  return (data.collectionByHandle?.products?.nodes ?? []).map((p) => p.handle);
}

/** Round-robin across series so the grid shows a bit of everything. */
function interleave(mix, buckets) {
  const seriesOrder = Object.keys(mix);
  const limits = { ...mix };
  const indices = Object.fromEntries(seriesOrder.map((k) => [k, 0]));
  const out = [];
  const seen = new Set();
  let progress = true;

  while (progress) {
    progress = false;
    for (const series of seriesOrder) {
      const list = buckets[series] ?? [];
      const i = indices[series];
      const limit = Number(limits[series] ?? 0);
      if (i < list.length && i < limit) {
        const handle = list[i];
        if (!seen.has(handle)) {
          out.push(handle);
          seen.add(handle);
        }
        indices[series] = i + 1;
        progress = true;
      }
    }
  }
  return out;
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
