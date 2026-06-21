/**
 * Simulate Store.tsx filter logic against live Storefront data.
 *   node --env-file=../guzmmelier-site/.env scripts/staging-store-filters.mjs
 */

const shop = process.env.VITE_SHOPIFY_STORE_DOMAIN;
const token = process.env.VITE_SHOPIFY_STOREFRONT_TOKEN;

const COLLECTION_HANDLES = {
  ITZIK_MEVORAH: 'itzik-mevorah',
  GIL_EZRA: 'gil-ezra',
  GIL_EZRA_SHE: 'gil-ezra-she',
  GIL_EZRA_SOLO: 'gil-ezra-solo',
  GIL_EZRA_INTIMACY: 'gil-ezra-intimacy',
  GIL_EZRA_THOUGHTS: 'gil-ezra-thoughts',
};

const GIL_SERIES_FROM_SLUG = {
  she: COLLECTION_HANDLES.GIL_EZRA_SHE,
  solo: COLLECTION_HANDLES.GIL_EZRA_SOLO,
  intimacy: COLLECTION_HANDLES.GIL_EZRA_INTIMACY,
  thoughts: COLLECTION_HANDLES.GIL_EZRA_THOUGHTS,
};

function getMetafield(mfs, key) {
  return mfs?.find((m) => m.key === key)?.value ?? null;
}

function resolveProductArtistHandle(tags, title) {
  if (tags?.includes('artist:gil-ezra') || tags?.includes('Gil Ezra')) return COLLECTION_HANDLES.GIL_EZRA;
  if (tags?.includes('artist:itzik-mevorah') || tags?.some((t) => /itzik|mevorah|tubeface/i.test(t)))
    return COLLECTION_HANDLES.ITZIK_MEVORAH;
  if (/gil ezra/i.test(title ?? '')) return COLLECTION_HANDLES.GIL_EZRA;
  return null;
}

function resolveProductSeriesHandle(node) {
  const tags = node.tags ?? [];
  const artist = resolveProductArtistHandle(tags, node.title);
  if (artist === COLLECTION_HANDLES.GIL_EZRA) {
    for (const [key, handle] of Object.entries(GIL_SERIES_FROM_SLUG)) {
      if (tags.includes(`series:${key}`)) return handle;
    }
    const slug = getMetafield(node.metafields?.nodes, 'product_slug');
    if (slug) {
      const m = slug.match(/^\d+-(she|solo|intimacy|thoughts)-/i);
      if (m) return GIL_SERIES_FROM_SLUG[m[1].toLowerCase()] ?? null;
    }
    const title = (node.title ?? '').toLowerCase();
    if (/\bshe\b/.test(title)) return COLLECTION_HANDLES.GIL_EZRA_SHE;
    if (/\bsolo\b/.test(title)) return COLLECTION_HANDLES.GIL_EZRA_SOLO;
    if (/\bintimacy\b/.test(title)) return COLLECTION_HANDLES.GIL_EZRA_INTIMACY;
    if (/\bthoughts\b/.test(title)) return COLLECTION_HANDLES.GIL_EZRA_THOUGHTS;
  }
  return null;
}

async function storefront(query, variables = {}) {
  const resp = await fetch(`https://${shop}/api/2026-01/graphql.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Storefront-Access-Token': token,
    },
    body: JSON.stringify({ query, variables }),
  });
  return resp.json();
}

async function main() {
  const q = `{
    products(first: 100) {
      nodes {
        title tags
        metafields(identifiers: [
          {namespace:"adi_s", key:"product_slug"},
          {namespace:"adi_s", key:"series"}
        ]) { key value }
      }
    }
  }`;
  const data = await storefront(q);
  const products = data.data?.products?.nodes ?? [];

  const byArtist = (artist) =>
    products.filter((p) => resolveProductArtistHandle(p.tags, p.title) === artist);

  const gil = byArtist(COLLECTION_HANDLES.GIL_EZRA);
  const itzik = byArtist(COLLECTION_HANDLES.ITZIK_MEVORAH);

  console.log('=== STORE FILTER SIMULATION ===');
  console.log(`All: ${products.length} | Gil: ${gil.length} | Itzik: ${itzik.length}`);

  const seriesCounts = {};
  for (const p of gil) {
    const s = resolveProductSeriesHandle({ ...p, metafields: { nodes: p.metafields } });
    seriesCounts[s ?? 'unassigned'] = (seriesCounts[s ?? 'unassigned'] ?? 0) + 1;
  }
  console.log('\nGil by series:');
  for (const [k, v] of Object.entries(seriesCounts)) console.log(`  ${k}: ${v}`);

  const expected = {
    [COLLECTION_HANDLES.GIL_EZRA_SHE]: 3,
    [COLLECTION_HANDLES.GIL_EZRA_SOLO]: 3,
    [COLLECTION_HANDLES.GIL_EZRA_INTIMACY]: 3,
    [COLLECTION_HANDLES.GIL_EZRA_THOUGHTS]: 3,
  };

  let ok = gil.length === 12 && Object.keys(seriesCounts).length === 4;
  for (const [handle, count] of Object.entries(expected)) {
    if (seriesCounts[handle] !== count) {
      ok = false;
      console.log(`  FAIL expected ${handle} = ${count}, got ${seriesCounts[handle] ?? 0}`);
    }
  }

  console.log(ok ? '\nPASS — Store filters will bucket Gil correctly.' : '\nFAIL — filter mismatch');
  process.exit(ok ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
