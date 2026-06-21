/**
 * Create clay-sculpture collection with all Gil Ezra products + publish Headless.
 *
 *   node --env-file=.env scripts/setup-clay-sculpture-collection.mjs [--apply]
 */

import { gql, errCheck } from './lib/shopify-admin.mjs';

const APPLY = process.argv.includes('--apply');
const HANDLE = 'clay-sculpture';
const TITLE = 'Clay Sculpture';
const SOURCE = 'gil-ezra';

async function findHeadless(publications) {
  return publications.find((p) => /headless/i.test(p.name)) ?? null;
}

async function main() {
  console.log(APPLY ? '=== SETUP CLAY SCULPTURE (APPLY) ===' : '=== DRY RUN ===');

  let col = await gql(`query($h: String!) { collectionByHandle(handle: $h) { id handle title } }`, {
    h: HANDLE,
  });

  if (!col.collectionByHandle) {
    console.log(`Create collection: ${HANDLE}`);
    if (APPLY) {
      const created = await gql(
        `mutation($input: CollectionInput!) {
          collectionCreate(input: $input) { collection { id handle } userErrors { message } }
        }`,
        {
          input: {
            handle: HANDLE,
            title: TITLE,
            descriptionHtml:
              '<p>Hand-built figurative sculpture in clay — unique originals by Gil Ezra, finished in glaze or acrylic.</p>',
          },
        },
      );
      errCheck('collectionCreate', created.collectionCreate.userErrors);
      col = { collectionByHandle: created.collectionCreate.collection };
    }
  } else {
    console.log(`Collection exists: ${col.collectionByHandle.title}`);
  }

  const source = await gql(
    `query($h: String!) {
      collectionByHandle(handle: $h) {
        products(first: 50) { nodes { id title } }
      }
    }`,
    { h: SOURCE },
  );

  const productIds = source.collectionByHandle?.products?.nodes?.map((p) => p.id) ?? [];
  console.log(`Gil Ezra products to add: ${productIds.length}`);

  if (APPLY && col.collectionByHandle?.id && productIds.length) {
    const add = await gql(
      `mutation($id: ID!, $productIds: [ID!]!) {
        collectionAddProducts(id: $id, productIds: $productIds) {
          userErrors { message }
        }
      }`,
      { id: col.collectionByHandle.id, productIds },
    );
    errCheck('collectionAddProducts', add.collectionAddProducts.userErrors);
  }

  if (APPLY && col.collectionByHandle?.id) {
    const pubData = await gql(`{ publications(first: 20) { nodes { id name } } }`);
    const headless = findHeadless(pubData.publications.nodes);
    const online = pubData.publications.nodes.find((p) => p.name === 'Online Store');
    const lovable = pubData.publications.nodes.find((p) => p.name === 'Lovable');
    for (const pub of [headless, online, lovable].filter(Boolean)) {
      const r = await gql(
        `mutation($id: ID!, $input: [PublicationInput!]!) {
          publishablePublish(id: $id, input: $input) { userErrors { message } }
        }`,
        { id: col.collectionByHandle.id, input: [{ publicationId: pub.id }] },
      );
      errCheck(`publish → ${pub.name}`, r.publishablePublish.userErrors);
      console.log(`Published to ${pub.name}`);
    }
  }

  console.log('\nDone.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
