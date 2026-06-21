// Read-only Shopify connection check. Creates/changes nothing.
// Run: node --env-file=.env scripts/check-shop.mjs

const shop = process.env.SHOPIFY_STORE_DOMAIN;
const token = process.env.SHOPIFY_ADMIN_API_ACCESS_TOKEN;

if (!shop || !token) {
  console.error('Missing SHOPIFY_STORE_DOMAIN or SHOPIFY_ADMIN_API_ACCESS_TOKEN');
  process.exit(1);
}

const API_VERSION = '2026-01';
const query = `{
  shop { name myshopifyDomain primaryDomain { url } }
  products(first: 1) { nodes { id } }
}`;

const resp = await fetch(`https://${shop}/admin/api/${API_VERSION}/graphql.json`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
  body: JSON.stringify({ query }),
});

const json = await resp.json();

if (json.errors || json.data?.shop == null) {
  console.error('CONNECTION FAILED:', JSON.stringify(json, null, 2));
  process.exit(1);
}

const accessScopes = resp.headers.get('x-shopify-api-version') ?? API_VERSION;
console.log('CONNECTION OK');
console.log('  Shop name   :', json.data.shop.name);
console.log('  Domain      :', json.data.shop.myshopifyDomain);
console.log('  Storefront  :', json.data.shop.primaryDomain?.url);
console.log('  API version :', accessScopes);
