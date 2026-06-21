/**
 * Staging / Storefront audit — collections, products, series tags
 *   node --env-file=../guzmmelier-site/.env scripts/staging-audit.mjs
 */

const shop = process.env.VITE_SHOPIFY_STORE_DOMAIN ?? process.env.SHOPIFY_STORE_DOMAIN;
const token =
  process.env.VITE_SHOPIFY_STOREFRONT_TOKEN ?? process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN;

if (!shop || !token) {
  console.error('Need VITE_SHOPIFY_STORE_DOMAIN + VITE_SHOPIFY_STOREFRONT_TOKEN');
  process.exit(1);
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

const COLLECTIONS = [
  'itzik-mevorah',
  'itzik-mevorah-one-line',
  'itzik-mevorah-color-portrait',
  'itzik-mevorah-tubeface',
  'gil-ezra',
  'gil-ezra-she',
  'gil-ezra-solo',
  'gil-ezra-intimacy',
  'gil-ezra-thoughts',
  'clay-sculpture',
];

const issues = [];

async function main() {
  console.log('=== STOREFRONT AUDIT ===');
  console.log(`Store: ${shop}\n`);

  const all = await storefront(`{ products(first: 100) { nodes { handle title tags featuredImage { url } } } }`);
  if (all.errors?.length) {
    issues.push(`products query: ${all.errors[0].message}`);
  }
  const products = all.data?.products?.nodes ?? [];
  console.log(`Total products visible: ${products.length}`);

  const gil = products.filter((p) => p.tags?.some((t) => t.includes('gil') || t.includes('Gil')));
  const itzik = products.filter((p) => p.tags?.some((t) => t.includes('itzik') || t.includes('Itzik') || t.includes('TubeFace')));
  console.log(`  Gil-tagged: ${gil.length} | Itzik-tagged: ~${itzik.length}`);

  const noImage = products.filter((p) => !p.featuredImage?.url);
  if (noImage.length) {
    issues.push(`${noImage.length} products missing featured image`);
    for (const p of noImage.slice(0, 5)) console.log(`  no image: ${p.title}`);
  }

  console.log('\n--- Collections ---');
  for (const handle of COLLECTIONS) {
    const r = await storefront(
      `query($h: String!) {
        collection(handle: $h) {
          title
          products(first: 50) { nodes { handle title } }
        }
      }`,
      { h: handle },
    );
    const col = r.data?.collection;
    if (!col) {
      issues.push(`collection null: ${handle}`);
      console.log(`${handle}: NOT FOUND`);
    } else {
      const n = col.products?.nodes?.length ?? 0;
      console.log(`${handle}: "${col.title}" — ${n} products`);
      if (n === 0 && handle.startsWith('gil')) {
        issues.push(`${handle} has 0 products on Storefront`);
      }
    }
  }

  console.log('\n--- Gil series tag sample ---');
  for (const p of gil.slice(0, 4)) {
    const seriesTags = p.tags.filter((t) => t.startsWith('series:') || t.includes('series'));
    console.log(`  ${p.handle}: ${seriesTags.join(', ') || '(no series tag)'}`);
  }

  console.log('\n=== SUMMARY ===');
  if (issues.length === 0) {
    console.log('PASS — Storefront data looks good for staging.');
  } else {
    console.log(`FAIL — ${issues.length} issue(s):`);
    for (const i of issues) console.log(`  • ${i}`);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
