/**
 * Storefront API smoke test — same queries Lovable runs.
 * Add to .env: SHOPIFY_STOREFRONT_ACCESS_TOKEN=<your b9bc… token from Lovable .env>
 * Run: node --env-file=.env scripts/storefront-smoke-test.mjs
 */

const shop = process.env.SHOPIFY_STORE_DOMAIN ?? process.env.VITE_SHOPIFY_STORE_DOMAIN;
const token =
  process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN ?? process.env.VITE_SHOPIFY_STOREFRONT_TOKEN;
const API = process.argv.includes('--2024') ? '2024-10' : '2026-01';

const HANDLES = [
  'itzik-mevorah',
  'itzik-mevorah-one-line',
  'itzik-mevorah-color-portrait',
  'itzik-mevorah-tubeface',
];

if (!shop || !token) {
  console.error('Need SHOPIFY_STORE_DOMAIN + SHOPIFY_STOREFRONT_ACCESS_TOKEN in .env');
  process.exit(1);
}

async function storefront(query, variables = {}) {
  const resp = await fetch(`https://${shop}/api/${API}/graphql.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Storefront-Access-Token': token,
    },
    body: JSON.stringify({ query, variables }),
  });
  const json = await resp.json();
  return { status: resp.status, json };
}

async function main() {
  console.log(`=== Storefront smoke test (${API}) ===`);
  console.log(`Store: ${shop}`);
  console.log(`Token: ${token.slice(0, 6)}… (${token.length} chars)\n`);

  const { status, json } = await storefront(`{
    collections(first: 20) {
      nodes { handle title }
    }
    oneLine: collection(handle: "itzik-mevorah-one-line") {
      title
      products(first: 50) { nodes { handle title } }
    }
    products(first: 5) { nodes { handle } }
  }`);

  console.log(`HTTP ${status}`);
  if (json.errors) {
    console.log('ERRORS:', JSON.stringify(json.errors, null, 2));
  }

  const collections = json.data?.collections?.nodes ?? [];
  const oneLine = json.data?.oneLine;
  const productSample = json.data?.products?.nodes?.length ?? 0;

  console.log('\n--- collections(first:20) ---');
  console.log(JSON.stringify(collections, null, 2));

  console.log('\n--- collection(handle:"itzik-mevorah-one-line") ---');
  if (!oneLine) {
    console.log('null');
  } else {
    console.log(`title: ${oneLine.title}`);
    console.log(`product count: ${oneLine.products?.nodes?.length ?? 0}`);
    console.log('handles:', oneLine.products?.nodes?.map((p) => p.handle).join(', '));
  }

  console.log('\n--- products(first:5) sample count ---');
  console.log(productSample);

  console.log('\n=== PASS/FAIL ===');
  const collPass = collections.length > 0;
  const handlesFound = HANDLES.filter((h) => collections.some((c) => c.handle === h));
  const oneLinePass = (oneLine?.products?.nodes?.length ?? 0) === 10;
  const productsPass = productSample > 0;

  console.log(`collections not empty: ${collPass ? 'PASS' : 'FAIL'} (${collections.length} collections)`);
  console.log(`four itzik handles present: ${handlesFound.length === 4 ? 'PASS' : 'FAIL'} (${handlesFound.join(', ')})`);
  console.log(`one-line = 10 products: ${oneLinePass ? 'PASS' : 'FAIL'} (${oneLine?.products?.nodes?.length ?? 0})`);
  console.log(`products visible: ${productsPass ? 'PASS' : 'FAIL'}`);

  if (!collPass && productsPass) {
    console.log('\nNOTE: Products visible but collections [] → token likely tied to a different');
    console.log('sales channel than where collections are published. Check Lovable vs Headless channel.');
  }

  // Per-handle collection lookup
  console.log('\n--- per-handle collection(handle:) ---');
  for (const handle of HANDLES) {
    const r = await storefront(
      `query($h: String!) { collection(handle: $h) { title products(first: 1) { nodes { handle } } } }`,
      { h: handle },
    );
    const col = r.json.data?.collection;
    const countResp = await storefront(
      `query($h: String!) { collection(handle: $h) { products(first: 250) { nodes { handle } } } }`,
      { h: handle },
    );
    const count = countResp.json.data?.collection?.products?.nodes?.length ?? 0;
    console.log(`${handle}: ${col ? `"${col.title}" (${count} products)` : 'null'}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
