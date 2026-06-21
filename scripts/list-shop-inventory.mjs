// Read-only inventory of products and collections.
// Run: node --env-file=.env scripts/list-shop-inventory.mjs

const shop = process.env.SHOPIFY_STORE_DOMAIN;
const token = process.env.SHOPIFY_ADMIN_API_ACCESS_TOKEN;
if (!shop || !token) {
  console.error('Missing SHOPIFY env vars');
  process.exit(1);
}

const query = `{
  products(first: 50) {
    nodes {
      id title status vendor
      collections(first: 10) { nodes { handle title } }
    }
  }
  collections(first: 30) {
    nodes { handle title productsCount { count } }
  }
}`;

const resp = await fetch(`https://${shop}/admin/api/2026-01/graphql.json`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
  body: JSON.stringify({ query }),
});
const json = await resp.json();
if (json.errors) {
  console.error(JSON.stringify(json.errors, null, 2));
  process.exit(1);
}

const products = json.data.products.nodes;
const collections = json.data.collections.nodes;

console.log(`PRODUCTS (${products.length}):`);
for (const p of products) {
  const cols = p.collections.nodes.map((c) => c.handle).join(', ') || '(none)';
  console.log(`  [${p.status}] ${p.title}`);
  console.log(`    vendor: ${p.vendor ?? '-'} | collections: ${cols}`);
}

console.log(`\nCOLLECTIONS (${collections.length}):`);
for (const c of collections) {
  console.log(`  ${c.handle} (${c.productsCount.count}) — ${c.title}`);
}
