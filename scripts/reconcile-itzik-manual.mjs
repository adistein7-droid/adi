/**
 * One-time reconcile: delete duplicate empty collections, normalize manually
 * uploaded Itzik listings (vendor/metafields/collections), then run enhance.
 *
 * Run: node --env-file=.env scripts/reconcile-itzik-manual.mjs [--dry-run]
 */

import { spawn } from 'node:child_process';

const shop = process.env.SHOPIFY_STORE_DOMAIN;
const token = process.env.SHOPIFY_ADMIN_API_ACCESS_TOKEN;
const API = '2026-01';
const DRY = process.argv.includes('--dry-run');
const ARTIST = 'Itzik Mevorah';
const VENDOR = 'Guzmmelier';

if (!shop || !token) {
  console.error('Missing SHOPIFY env vars');
  process.exit(1);
}

async function gql(query, variables = {}) {
  const resp = await fetch(`https://${shop}/admin/api/${API}/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
    body: JSON.stringify({ query, variables }),
  });
  const json = await resp.json();
  if (json.errors?.length) throw new Error(JSON.stringify(json.errors, null, 2));
  return json.data;
}

function slugFromTitle(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function seriesHandle(title) {
  const t = title.toLowerCase();
  if (t.includes('tubeface') || t.includes('pop.i') || t.includes('popi')) return 'itzik-mevorah-popi';
  if (t.includes('one line') || t.includes('line art') || t.includes('line drawing')) {
    return 'itzik-mevorah-line-art';
  }
  if (t.includes('pop art') || t.includes('portrait') || t.includes('the fly')) {
    return 'itzik-mevorah-neo-pop';
  }
  return null;
}

const DUPLICATE_HANDLES = [
  'itzik-mevorah-neo-pop-1',
  'itzik-mevorah-neo-pop-2',
  'itzik-mevorah-neo-pop-3',
  'itzik-mevorah-neo-pop-4',
  'itzik-mevorah-popi-1',
  'itzik-mevorah-popi-2',
  'itzik-mevorah-popi-3',
  'itzik-mevorah-popi-4',
];

const QUERY_COLLECTIONS = `query {
  collections(first: 50) {
    nodes { id handle title productsCount { count } }
  }
}`;

const QUERY_PRODUCTS = `query {
  products(first: 50) {
    nodes {
      id title status vendor
      variants(first: 1) { nodes { price } }
      collections(first: 10) { nodes { id handle } }
      metafields(first: 10, namespace: "adi_s") { nodes { key value } }
    }
  }
}`;

const MUTATION_COLLECTION_DELETE = `mutation DeleteCol($input: CollectionDeleteInput!) {
  collectionDelete(input: $input) {
    deletedCollectionId
    userErrors { field message }
  }
}`;

const MUTATION_COLLECTION_CREATE = `mutation CreateCol($input: CollectionInput!) {
  collectionCreate(input: $input) {
    collection { id handle }
    userErrors { field message }
  }
}`;

const MUTATION_COLLECTION_ADD = `mutation Add($id: ID!, $productIds: [ID!]!) {
  collectionAddProducts(id: $id, productIds: $productIds) {
    userErrors { field message }
  }
}`;

const MUTATION_COLLECTION_REMOVE = `mutation Remove($id: ID!, $productIds: [ID!]!) {
  collectionRemoveProducts(id: $id, productIds: $productIds) {
    userErrors { field message }
  }
}`;

const MUTATION_PRODUCT_UPDATE = `mutation UpdateProduct($input: ProductInput!) {
  productUpdate(input: $input) {
    product { id title vendor }
    userErrors { field message }
  }
}`;

function errCheck(label, userErrors) {
  if (userErrors?.length) throw new Error(`${label}: ${JSON.stringify(userErrors)}`);
}

async function ensureCollection(handle, title) {
  const data = await gql(`query($h: String!) { collectionByHandle(handle: $h) { id handle } }`, {
    h: handle,
  });
  if (data.collectionByHandle) return data.collectionByHandle.id;
  if (DRY) {
    console.log(`  [dry-run] would create collection ${handle}`);
    return `dry-run-${handle}`;
  }
  const created = await gql(MUTATION_COLLECTION_CREATE, {
    input: { handle, title },
  });
  errCheck('collectionCreate', created.collectionCreate.userErrors);
  console.log(`  Created collection: ${handle}`);
  return created.collectionCreate.collection.id;
}

async function main() {
  console.log(DRY ? '=== DRY RUN ===' : '=== RECONCILE ITZIK MANUAL LISTINGS ===');

  const colData = await gql(QUERY_COLLECTIONS);
  const collections = new Map(colData.collections.nodes.map((c) => [c.handle, c]));

  // 1. Delete empty duplicate collections
  console.log('\n1. Delete duplicate empty collections');
  for (const handle of DUPLICATE_HANDLES) {
    const col = collections.get(handle);
    if (!col) {
      console.log(`  skip (missing): ${handle}`);
      continue;
    }
    if (col.productsCount.count > 0) {
      console.log(`  skip (has products): ${handle} (${col.productsCount.count})`);
      continue;
    }
    if (DRY) {
      console.log(`  [dry-run] delete ${handle}`);
      continue;
    }
    const del = await gql(MUTATION_COLLECTION_DELETE, { input: { id: col.id } });
    errCheck('collectionDelete', del.collectionDelete.userErrors);
    console.log(`  deleted: ${handle}`);
  }

  // Ensure target collections exist
  console.log('\n2. Ensure artist collections');
  const artistColId = await ensureCollection('itzik-mevorah', 'Itzik Mevorah');
  const neoPopId = await ensureCollection('itzik-mevorah-neo-pop', 'Neo Pop');
  const popiId = await ensureCollection('itzik-mevorah-popi', 'Popi');
  const lineArtId = await ensureCollection('itzik-mevorah-line-art', 'Line Art');
  const seriesMap = {
    'itzik-mevorah-neo-pop': neoPopId,
    'itzik-mevorah-popi': popiId,
    'itzik-mevorah-line-art': lineArtId,
  };

  const prodData = await gql(QUERY_PRODUCTS);
  const manual = prodData.products.nodes.filter((p) => p.vendor !== VENDOR);
  console.log(`\n3. Normalize ${manual.length} manual listing(s)`);

  for (const p of manual) {
    // Gallery-style listings: match the adi_s Itzik products (inquire, not cart).
    const purchaseMode = 'contact_for_price';
    const slug = slugFromTitle(p.title);
    const tags = [ARTIST, 'Guzmmelier', 'contact-for-price'];

    console.log(`\n  → ${p.title.slice(0, 70)}…`);
    console.log(`    vendor ${p.vendor} → ${VENDOR} | ${purchaseMode}`);

    const metafields = [
      { namespace: 'adi_s', key: 'product_slug', type: 'single_line_text_field', value: slug },
      { namespace: 'adi_s', key: 'artist_name', type: 'single_line_text_field', value: ARTIST },
      { namespace: 'adi_s', key: 'purchase_mode', type: 'single_line_text_field', value: purchaseMode },
      { namespace: 'adi_s', key: 'contact_for_price', type: 'boolean', value: 'true' },
    ];

    if (!DRY) {
      const upd = await gql(MUTATION_PRODUCT_UPDATE, {
        input: {
          id: p.id,
          vendor: VENDOR,
          productType: 'Art',
          tags,
          metafields,
        },
      });
      errCheck('productUpdate', upd.productUpdate.userErrors);
    }

    // Remove from old Lovable manual collections (skip smart collections — Shopify blocks manual remove).
    const removeFrom = ['frontpage', 'tubeface-1'];
    for (const h of removeFrom) {
      const old = p.collections.nodes.find((c) => c.handle === h);
      if (!old || DRY) continue;
      try {
        const rem = await gql(MUTATION_COLLECTION_REMOVE, { id: old.id, productIds: [p.id] });
        errCheck('collectionRemoveProducts', rem.collectionRemoveProducts.userErrors);
        console.log(`    removed from ${h}`);
      } catch (e) {
        const msg = String(e);
        if (msg.includes('smart collection')) {
          console.log(`    skip remove from ${h} (smart collection)`);
        } else {
          throw e;
        }
      }
    }

    // Add to artist + series collections
    const targets = [artistColId];
    const series = seriesHandle(p.title);
    if (series && seriesMap[series]) targets.push(seriesMap[series]);

    for (const colId of targets) {
      if (DRY) {
        console.log(`    [dry-run] add to collection ${colId}`);
        continue;
      }
      const add = await gql(MUTATION_COLLECTION_ADD, { id: colId, productIds: [p.id] });
      errCheck('collectionAddProducts', add.collectionAddProducts.userErrors);
    }
    if (series) console.log(`    added to itzik-mevorah + ${series}`);
    else console.log(`    added to itzik-mevorah`);
  }

  // Optionally delete empty tubeface-1
  const tubeface = collections.get('tubeface-1');
  if (tubeface && tubeface.productsCount.count <= manual.filter((p) =>
    p.collections.nodes.some((c) => c.handle === 'tubeface-1'),
  ).length) {
    // Re-query count after moves — skip auto-delete in same run; mention to user
  }

  if (DRY) {
    console.log('\n[dry-run] Skipping enhance. Re-run without --dry-run to apply.');
    return;
  }

  console.log('\n4. Run enhance --apply on full itzik-mevorah collection');
  await new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        '--env-file=.env',
        'dist/main.js',
        'enhance',
        '--collection',
        'itzik-mevorah',
        '--input-dir',
        'inputs/itzik-mevorah',
        '--apply',
      ],
      { cwd: process.cwd(), stdio: 'inherit', shell: false },
    );
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`enhance exited ${code}`))));
  });

  console.log('\nDone. All Itzik listings normalized and polished.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
