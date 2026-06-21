/**
 * Publish Itzik collections to Guzmmelier Headless (Storefront API channel).
 * Also tags One Line products for tag-based Storefront fallback.
 *
 * Run: node --env-file=.env scripts/publish-collections-headless.mjs [--dry-run|--apply]
 */

const shop = process.env.SHOPIFY_STORE_DOMAIN;
const token = process.env.SHOPIFY_ADMIN_API_ACCESS_TOKEN;
const API = '2026-01';
const APPLY = process.argv.includes('--apply');
const DRY = !APPLY;

const COLLECTION_HANDLES = [
  'itzik-mevorah',
  'itzik-mevorah-one-line',
  'itzik-mevorah-color-portrait',
  'itzik-mevorah-tubeface',
];

/** Must match guzmmelier-site src/lib/shopify.ts tag fallback exactly. */
const ONE_LINE_TAG = 'one line drawing';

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

async function main() {
  console.log(DRY ? '=== DRY RUN ===' : '=== PUBLISH COLLECTIONS TO HEADLESS ===');

  const pubData = await gql(`{ publications(first: 20) { nodes { id name } } }`);
  console.log('\nPublications:');
  for (const p of pubData.publications.nodes) console.log(`  - ${p.name} (${p.id})`);

  const headless =
    pubData.publications.nodes.find((p) => /headless/i.test(p.name)) ??
    pubData.publications.nodes.find((p) => /guzmmelier/i.test(p.name) && /headless/i.test(p.name));

  if (!headless) {
    console.error('\nGuzmmelier Headless publication not found.');
    process.exit(1);
  }
  console.log(`\nTarget: ${headless.name} (${headless.id})`);

  console.log('\n1. Publish collections → Headless');
  for (const handle of COLLECTION_HANDLES) {
    const col = await gql(
      `query($h: String!) { collectionByHandle(handle: $h) { id title handle } }`,
      { h: handle },
    );
    if (!col.collectionByHandle) {
      console.log(`  skip (missing): ${handle}`);
      continue;
    }
    const { id, title } = col.collectionByHandle;
    if (DRY) {
      console.log(`  [dry-run] publish ${handle} ("${title}") → ${headless.name}`);
      continue;
    }
    const r = await gql(
      `mutation($id: ID!, $input: [PublicationInput!]!) {
        publishablePublish(id: $id, input: $input) {
          publishable { ... on Collection { id handle } }
          userErrors { field message }
        }
      }`,
      { id, input: [{ publicationId: headless.id }] },
    );
    errCheck(`publishablePublish(${headless.name})`, r.publishablePublish.userErrors);
    console.log(`  published: ${handle} → ${headless.name}`);
  }

  console.log('\n2. Tag One Line products for Storefront fallback');
  const oneLine = await gql(`{
    collectionByHandle(handle: "itzik-mevorah-one-line") {
      products(first: 50) { nodes { id title tags } }
    }
  }`);
  const products = oneLine.collectionByHandle?.products.nodes ?? [];
  for (const p of products) {
    const tags = p.tags ?? [];
    if (tags.some((t) => t.toLowerCase() === ONE_LINE_TAG.toLowerCase())) {
      console.log(`  ok tag: ${p.title.slice(0, 50)}`);
      continue;
    }
    const newTags = [...tags, ONE_LINE_TAG];
    if (DRY) {
      console.log(`  [dry-run] add tag "${ONE_LINE_TAG}" → ${p.title.slice(0, 50)}`);
      continue;
    }
    const r = await gql(
      `mutation($input: ProductInput!) {
        productUpdate(input: $input) { product { id } userErrors { message } }
      }`,
      { input: { id: p.id, tags: newTags } },
    );
    errCheck('productUpdate', r.productUpdate.userErrors);
    console.log(`  tagged: ${p.title.slice(0, 50)}`);
  }

  console.log('\nDone.');
  if (DRY) console.log('Re-run with --apply to execute.');
  else console.log('Re-test Storefront: collection(handle:"itzik-mevorah") should not be null.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
