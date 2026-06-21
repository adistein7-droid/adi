const shop = process.env.SHOPIFY_STORE_DOMAIN;
const token = process.env.SHOPIFY_ADMIN_API_ACCESS_TOKEN;

async function gql(query, variables = {}) {
  const resp = await fetch(`https://${shop}/admin/api/2026-01/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
    body: JSON.stringify({ query, variables }),
  });
  const json = await resp.json();
  if (json.errors?.length) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

const data = await gql(`query {
  collectionByHandle(handle: "gil-ezra") {
    products(first: 20) {
      nodes {
        id title handle tags
        collections(first: 8) { nodes { handle } }
        metafields(first: 10, namespace: "adi_s") { nodes { key value } }
      }
    }
  }
}`);

for (const p of data.collectionByHandle.products.nodes) {
  const slug = p.metafields.nodes.find((m) => m.key === 'product_slug')?.value ?? '';
  const series = p.metafields.nodes.find((m) => m.key === 'series')?.value ?? '';
  console.log(`${slug.padEnd(16)} | ${p.title.slice(0, 42)}`);
  console.log(`  tags: ${p.tags.join(', ')}`);
  console.log(`  series mf: ${series || '(none)'}`);
  console.log(`  collections: ${p.collections.nodes.map((c) => c.handle).join(', ')}`);
  console.log('');
}
