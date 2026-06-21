// Fix the one TubeFace product missing from itzik-mevorah collection.
// Run: node --env-file=.env scripts/fix-missing-tubeface.mjs

const shop = process.env.SHOPIFY_STORE_DOMAIN;
const token = process.env.SHOPIFY_ADMIN_API_ACCESS_TOKEN;

async function gql(query, variables = {}) {
  const resp = await fetch(`https://${shop}/admin/api/2026-01/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
    body: JSON.stringify({ query, variables }),
  });
  const json = await resp.json();
  if (json.errors) throw json.errors;
  return json.data;
}

const data = await gql(`{
  products(first: 5, query: "title:One-of-a-Kind Hand-Painted TubeFace") {
    nodes { id title vendor }
  }
  artist: collectionByHandle(handle: "itzik-mevorah") { id }
  popi: collectionByHandle(handle: "itzik-mevorah-popi") { id }
}`);

const product = data.products.nodes[0];
if (!product) {
  console.error('Product not found');
  process.exit(1);
}

console.log('Fixing:', product.title);

for (const col of [data.artist, data.popi]) {
  const r = await gql(
    `mutation Add($id: ID!, $productIds: [ID!]!) {
      collectionAddProducts(id: $id, productIds: $productIds) {
        userErrors { message }
      }
    }`,
    { id: col.id, productIds: [product.id] },
  );
  console.log('  added to collection:', r.collectionAddProducts.userErrors);
}

console.log('Done. Re-run: adi_s enhance --collection itzik-mevorah --input-dir inputs/itzik-mevorah --apply');
