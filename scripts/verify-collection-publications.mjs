/**
 * Inspect which publications each Itzik collection (and sample products) are on.
 * Run: node --env-file=.env scripts/verify-collection-publications.mjs
 */

const shop = process.env.SHOPIFY_STORE_DOMAIN;
const token = process.env.SHOPIFY_ADMIN_API_ACCESS_TOKEN;
const API = '2026-01';

const HANDLES = [
  'itzik-mevorah',
  'itzik-mevorah-one-line',
  'itzik-mevorah-color-portrait',
  'itzik-mevorah-tubeface',
];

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

async function main() {
  const pubs = await gql(`{ publications(first: 20) { nodes { id name } } }`);
  console.log('=== Publications ===');
  for (const p of pubs.publications.nodes) console.log(`  ${p.name}: ${p.id}`);

  console.log('\n=== Collection publication status ===');
  for (const handle of HANDLES) {
    const data = await gql(
      `query($h: String!) {
        collectionByHandle(handle: $h) {
          id title handle
          resourcePublications(first: 20) {
            nodes {
              isPublished
              publication { id name }
            }
          }
        }
      }`,
      { h: handle },
    );
    const col = data.collectionByHandle;
    if (!col) {
      console.log(`\n${handle}: NOT FOUND`);
      continue;
    }
    console.log(`\n${handle} ("${col.title}")`);
    const published = col.resourcePublications.nodes.filter((n) => n.isPublished);
    if (published.length === 0) console.log('  (not published anywhere)');
    for (const n of published) console.log(`  ✓ ${n.publication.name}`);
    const unpublished = col.resourcePublications.nodes.filter((n) => !n.isPublished);
    for (const n of unpublished) console.log(`  ✗ ${n.publication.name} (listed but not published)`);
  }

  console.log('\n=== Sample product (first in main collection) ===');
  const sample = await gql(`{
    collectionByHandle(handle: "itzik-mevorah") {
      products(first: 1) {
        nodes {
          id title handle
          resourcePublications(first: 20) {
            nodes { isPublished publication { name } }
          }
        }
      }
    }
  }`);
  const prod = sample.collectionByHandle?.products.nodes[0];
  if (prod) {
    console.log(`${prod.title} (${prod.handle})`);
    for (const n of prod.resourcePublications.nodes.filter((x) => x.isPublished)) {
      console.log(`  ✓ ${n.publication.name}`);
    }
  }

  // Storefront API check if token available
  const sfToken = process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN ?? process.env.VITE_SHOPIFY_STOREFRONT_TOKEN;
  if (sfToken) {
    console.log('\n=== Storefront API (local token) ===');
    const sfResp = await fetch(`https://${shop}/api/${API}/graphql.json`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Storefront-Access-Token': sfToken,
      },
      body: JSON.stringify({
        query: `{ collections(first: 5) { nodes { handle title } } }`,
      }),
    });
    const sfJson = await sfResp.json();
    console.log(JSON.stringify(sfJson.data ?? sfJson.errors, null, 2));
  } else {
    console.log('\n(No SHOPIFY_STOREFRONT_ACCESS_TOKEN in .env — skip live Storefront check)');
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
