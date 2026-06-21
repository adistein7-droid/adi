/**
 * Activate artist products and publish collections + products to
 * Guzmmelier Headless only (the channel staging/production site reads).
 *
 * Usage:
 *   node --env-file=.env scripts/publish-artist-headless.mjs <artist-handle> [--apply]
 *   node --env-file=.env scripts/publish-artist-headless.mjs gil-ezra --apply --prune-other-channels
 *   node --env-file=.env scripts/publish-artist-headless.mjs gil-ezra --apply --storefront-visible
 *
 * --storefront-visible  Also publish to Online Store + Lovable (required for current Storefront token).
 *
 * --prune-other-channels  Unpublish from Online Store (cleanup after over-broad publish).
 */

const shop = process.env.SHOPIFY_STORE_DOMAIN;
const token = process.env.SHOPIFY_ADMIN_API_ACCESS_TOKEN;
const API = '2026-01';
const APPLY = process.argv.includes('--apply');
const PRUNE = process.argv.includes('--prune-other-channels');
const STOREFRONT_VISIBLE = process.argv.includes('--storefront-visible');
const artistHandle = process.argv.slice(2).find((a) => !a.startsWith('-'));

if (!shop || !token) {
  console.error('Missing SHOPIFY env vars');
  process.exit(1);
}
if (!artistHandle) {
  console.error('Usage: publish-artist-headless.mjs <artist-handle> [--apply] [--prune-other-channels]');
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

function findHeadless(publications) {
  return (
    publications.find((p) => /headless/i.test(p.name)) ??
    publications.find((p) => /guzmmelier/i.test(p.name) && /headless/i.test(p.name)) ??
    null
  );
}

async function discoverCollectionHandles() {
  const data = await gql(`{ collections(first: 100) { nodes { handle } } }`);
  return data.collections.nodes
    .map((n) => n.handle)
    .filter((h) => h === artistHandle || h.startsWith(`${artistHandle}-`));
}

async function publishTo(pub, id, label) {
  const r = await gql(
    `mutation($id: ID!, $input: [PublicationInput!]!) {
      publishablePublish(id: $id, input: $input) { userErrors { message } }
    }`,
    { id, input: [{ publicationId: pub.id }] },
  );
  errCheck(`${label} → ${pub.name}`, r.publishablePublish.userErrors);
}

async function unpublishFrom(pub, id, label) {
  const r = await gql(
    `mutation($id: ID!, $input: [PublicationInput!]!) {
      publishableUnpublish(id: $id, input: $input) { userErrors { message } }
    }`,
    { id, input: [{ publicationId: pub.id }] },
  );
  errCheck(`${label} ↛ ${pub.name}`, r.publishableUnpublish.userErrors);
}

async function main() {
  console.log(APPLY ? `=== PUBLISH ${artistHandle} → HEADLESS ===` : '=== DRY RUN ===');

  const pubData = await gql(`{ publications(first: 20) { nodes { id name } } }`);
  const pubs = pubData.publications.nodes;
  const headless = findHeadless(pubs);
  if (!headless) {
    console.error('Guzmmelier Headless publication not found.');
    process.exit(1);
  }
  const extraPubNames = STOREFRONT_VISIBLE ? ['Online Store', 'Lovable'] : [];
  const extraPubs = pubs.filter((p) => extraPubNames.includes(p.name));
  const publishTargets = [headless, ...extraPubs];
  const pruneTargets = pubs.filter((p) => p.id !== headless.id && p.name === 'Online Store');

  console.log(`Target: ${publishTargets.map((p) => p.name).join(' + ')}`);
  if (PRUNE && pruneTargets.length) {
    console.log(`Prune: ${pruneTargets.map((p) => p.name).join(', ')}`);
  }

  const collectionHandles = await discoverCollectionHandles();
  console.log(`\nCollections (${collectionHandles.length}): ${collectionHandles.join(', ')}`);

  console.log('\n1. Publish collections → Headless');
  for (const handle of collectionHandles) {
    const col = await gql(`query($h: String!) { collectionByHandle(handle: $h) { id title } }`, {
      h: handle,
    });
    if (!col.collectionByHandle) continue;
    const { id, title } = col.collectionByHandle;
    if (!APPLY) {
      console.log(`  [dry-run] publish ${handle}`);
      continue;
    }
    for (const pub of publishTargets) await publishTo(pub, id, `collection ${handle}`);
    if (PRUNE) {
      for (const pub of pruneTargets) await unpublishFrom(pub, id, `collection ${handle}`);
    }
    console.log(`  ${handle} (${title})`);
  }

  console.log('\n2. Activate + publish products → Headless');
  const products = await gql(
    `query($h: String!) {
      collectionByHandle(handle: $h) {
        products(first: 50) { nodes { id title status } }
      }
    }`,
    { h: artistHandle },
  );
  const nodes = products.collectionByHandle?.products.nodes ?? [];
  console.log(`  ${nodes.length} product(s) in ${artistHandle}`);

  for (const p of nodes) {
    if (!APPLY) {
      console.log(`  [dry-run] ${p.title.slice(0, 55)} (${p.status})`);
      continue;
    }
    if (p.status !== 'ACTIVE') {
      const u = await gql(
        `mutation($input: ProductInput!) {
          productUpdate(input: $input) { userErrors { message } }
        }`,
        { input: { id: p.id, status: 'ACTIVE' } },
      );
      errCheck('productUpdate', u.productUpdate.userErrors);
    }
    for (const pub of publishTargets) await publishTo(pub, p.id, p.title);
    if (PRUNE) {
      for (const pub of pruneTargets) await unpublishFrom(pub, p.id, p.title);
    }
    console.log(`  ${p.title.slice(0, 55)}`);
  }

  console.log('\nDone.');
  if (!APPLY) console.log('Re-run with --apply to execute.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
