/**
 * Reorganize Itzik Mevorah collections to locked model:
 *   itzik-mevorah + one-line | color-portrait | tubeface
 * Deletes 3 test drafts, renames series, reassigns products, sets artist metafields.
 *
 * Run: node --env-file=.env scripts/reorganize-itzik-collections.mjs [--dry-run|--apply]
 */

const shop = process.env.SHOPIFY_STORE_DOMAIN;
const token = process.env.SHOPIFY_ADMIN_API_ACCESS_TOKEN;
const API = '2026-01';
const APPLY = process.argv.includes('--apply');
const DRY = !APPLY;

const ARTIST_COLLECTION = 'itzik-mevorah';
const SERIES = {
  oneLine: { title: 'One Line', handle: 'itzik-mevorah-one-line', renameFrom: 'itzik-mevorah-line-art' },
  colorPortrait: {
    title: 'Color Portrait',
    handle: 'itzik-mevorah-color-portrait',
    renameFrom: 'itzik-mevorah-neo-pop',
  },
  tubeFace: { title: 'TubeFace', handle: 'itzik-mevorah-tubeface', renameFrom: 'itzik-mevorah-popi' },
};

const JUNK_HANDLES = ['tubeface-1', 'frontpage'];

const DRAFT_TITLE_PATTERNS = [
  /^pop\.i — delft blue/i,
  /^pop\.i — iridescent/i,
  /^the fly by itzik mevorah/i,
];

const SHORT_BIO = `Itzhaq "Itzik" Mevorah (b. 1971, Tel Aviv) is a Tel Aviv-based artist who works across painting and sculpture, defining his visual language as Neo-Pop. He studied at the Avni Institute of Art and Design in Tel Aviv, graduating in 1999, and has exhibited internationally including at Art Miami, Art Context Miami, Carel Gallery Dubai, and the India Art Fair.`;

const LEGACY_SERIES_HANDLES = new Set([
  'itzik-mevorah-line-art',
  'itzik-mevorah-neo-pop',
  'itzik-mevorah-popi',
  'itzik-mevorah-one-line',
  'itzik-mevorah-color-portrait',
  'itzik-mevorah-tubeface',
  'tubeface-1',
  'frontpage',
]);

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

function errCheck(label, userErrors) {
  if (userErrors?.length) throw new Error(`${label}: ${JSON.stringify(userErrors)}`);
}

function seriesForTitle(title) {
  const t = title.toLowerCase();
  if (t.includes('tubeface') || t.includes('pop.i') || t.includes('popi')) return SERIES.tubeFace.handle;
  if (t.includes('one line') || t.includes('line art') || t.includes('line drawing')) {
    return SERIES.oneLine.handle;
  }
  if (t.includes('pop art') || t.includes('portrait')) return SERIES.colorPortrait.handle;
  return SERIES.colorPortrait.handle;
}

function isTestDraft(title, status) {
  return status === 'DRAFT' && DRAFT_TITLE_PATTERNS.some((re) => re.test(title));
}

async function getCollectionByHandle(handle) {
  const data = await gql(
    `query($h: String!) { collectionByHandle(handle: $h) { id handle title productsCount { count } } }`,
    { h: handle },
  );
  return data.collectionByHandle;
}

async function renameCollection(oldHandle, title, newHandle) {
  const col = await getCollectionByHandle(oldHandle);
  if (!col) {
    const existing = await getCollectionByHandle(newHandle);
    if (existing) {
      console.log(`  skip rename ${oldHandle} → already at ${newHandle}`);
      return existing.id;
    }
    console.log(`  skip rename ${oldHandle} (not found)`);
    return null;
  }
  if (DRY) {
    console.log(`  [dry-run] rename ${oldHandle} → "${title}" (${newHandle})`);
    return col.id;
  }
  const r = await gql(
    `mutation($input: CollectionInput!) {
      collectionUpdate(input: $input) {
        collection { id handle title }
        userErrors { field message }
      }
    }`,
    { input: { id: col.id, title, handle: newHandle } },
  );
  errCheck('collectionUpdate', r.collectionUpdate.userErrors);
  console.log(`  renamed: ${oldHandle} → ${newHandle} ("${title}")`);
  return r.collectionUpdate.collection.id;
}

async function deleteCollection(handle) {
  const col = await getCollectionByHandle(handle);
  if (!col) {
    console.log(`  skip delete ${handle} (missing)`);
    return;
  }
  if (col.productsCount.count > 0) {
    console.log(`  skip delete ${handle} (${col.productsCount.count} products)`);
    return;
  }
  if (DRY) {
    console.log(`  [dry-run] delete collection ${handle}`);
    return;
  }
  const r = await gql(
    `mutation($input: CollectionDeleteInput!) {
      collectionDelete(input: $input) { deletedCollectionId userErrors { message } }
    }`,
    { input: { id: col.id } },
  );
  errCheck('collectionDelete', r.collectionDelete.userErrors);
  console.log(`  deleted collection: ${handle}`);
}

async function deleteProduct(id, title) {
  if (DRY) {
    console.log(`  [dry-run] delete product: ${title}`);
    return;
  }
  const r = await gql(
    `mutation($input: ProductDeleteInput!) {
      productDelete(input: $input) { deletedProductId userErrors { message } }
    }`,
    { input: { id } },
  );
  errCheck('productDelete', r.productDelete.userErrors);
  console.log(`  deleted draft: ${title}`);
}

async function setArtistMetafields(collectionId) {
  const metafields = [
    { namespace: 'adi_s', key: 'is_artist', type: 'boolean', value: 'true' },
    { namespace: 'adi_s', key: 'short_bio', type: 'multi_line_text_field', value: SHORT_BIO },
  ];
  if (DRY) {
    console.log('  [dry-run] set is_artist + short_bio on itzik-mevorah');
    return;
  }
  const r = await gql(
    `mutation($input: CollectionInput!) {
      collectionUpdate(input: $input) {
        collection { id }
        userErrors { field message }
      }
    }`,
    { input: { id: collectionId, metafields } },
  );
  errCheck('collectionUpdate metafields', r.collectionUpdate.userErrors);
  console.log('  set artist metafields on itzik-mevorah');
}

async function main() {
  console.log(DRY ? '=== DRY RUN (pass --apply to execute) ===' : '=== REORGANIZE ITZIK COLLECTIONS ===');

  const prodData = await gql(`{
    products(first: 50) {
      nodes { id title status collections(first: 15) { nodes { id handle } } }
    }
  }`);

  console.log('\n1. Delete 3 test drafts');
  for (const p of prodData.products.nodes) {
    if (isTestDraft(p.title, p.status)) {
      await deleteProduct(p.id, p.title);
    }
  }

  console.log('\n2. Rename series collections');
  await renameCollection(SERIES.oneLine.renameFrom, SERIES.oneLine.title, SERIES.oneLine.handle);
  await renameCollection(
    SERIES.colorPortrait.renameFrom,
    SERIES.colorPortrait.title,
    SERIES.colorPortrait.handle,
  );
  await renameCollection(SERIES.tubeFace.renameFrom, SERIES.tubeFace.title, SERIES.tubeFace.handle);

  const artistCol = await getCollectionByHandle(ARTIST_COLLECTION);
  if (!artistCol) throw new Error(`Missing ${ARTIST_COLLECTION} collection`);
  const seriesIds = new Map();
  for (const key of ['oneLine', 'colorPortrait', 'tubeFace']) {
    const s = SERIES[key];
    const col = await getCollectionByHandle(s.handle);
    if (col) seriesIds.set(s.handle, col.id);
  }

  console.log('\n3. Reassign live products');
  for (const p of prodData.products.nodes) {
    if (isTestDraft(p.title, p.status)) continue;
    if (p.status !== 'ACTIVE') continue;

    const seriesHandle = seriesForTitle(p.title);
    const seriesId = seriesIds.get(seriesHandle);
    const targets = [artistCol.id, seriesId].filter(Boolean);

    for (const col of p.collections.nodes) {
      if (LEGACY_SERIES_HANDLES.has(col.handle) && !targets.includes(col.id)) {
        if (col.handle === 'tubeface-1') {
          console.log(`  skip remove ${p.title.slice(0, 40)}… from tubeface-1 (smart collection)`);
          continue;
        }
        if (!DRY) {
          try {
            const rem = await gql(
              `mutation($id: ID!, $p: [ID!]!) {
                collectionRemoveProducts(id: $id, productIds: $p) { userErrors { message } }
              }`,
              { id: col.id, p: [p.id] },
            );
            errCheck('collectionRemoveProducts', rem.collectionRemoveProducts.userErrors);
          } catch (e) {
            console.log(`  skip remove from ${col.handle}: ${String(e).slice(0, 80)}`);
          }
        }
      }
    }

    for (const colId of targets) {
      if (DRY) {
        console.log(`  [dry-run] add ${p.title.slice(0, 45)}… → collection ${colId}`);
      } else {
        const add = await gql(
          `mutation($id: ID!, $p: [ID!]!) {
            collectionAddProducts(id: $id, productIds: $p) { userErrors { message } }
          }`,
          { id: colId, p: [p.id] },
        );
        errCheck('collectionAddProducts', add.collectionAddProducts.userErrors);
      }
    }
    console.log(`  ✓ ${p.title.slice(0, 55)} → ${ARTIST_COLLECTION} + ${seriesHandle}`);
  }

  console.log('\n4. Delete junk collections');
  for (const h of JUNK_HANDLES) await deleteCollection(h);

  console.log('\n5. Artist collection metafields');
  await setArtistMetafields(artistCol.id);

  console.log('\nDone.');
  if (DRY) console.log('Re-run with --apply to execute.');
  else console.log('Next: publish collections to Online Store in Admin, then paste Lovable message from docs/shopify-collection-model-itzik.md');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
