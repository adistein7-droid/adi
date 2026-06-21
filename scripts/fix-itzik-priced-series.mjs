/**
 * Set purchase_mode=priced + contact_for_price=false for Itzik One Line & Color Portrait.
 *
 *   node --env-file=.env scripts/fix-itzik-priced-series.mjs [--apply]
 */

import { gql, errCheck } from './lib/shopify-admin.mjs';

const APPLY = process.argv.includes('--apply');
const COLLECTIONS = ['itzik-mevorah-one-line', 'itzik-mevorah-color-portrait'];

async function main() {
  console.log(APPLY ? '=== FIX ITZIK PRICED SERIES (APPLY) ===' : '=== DRY RUN ===');

  for (const handle of COLLECTIONS) {
    const data = await gql(
      `query($h: String!) {
        collectionByHandle(handle: $h) {
          title
          products(first: 50) {
            nodes {
              id title
              variants(first: 1) { nodes { price } }
              metafields(first: 5, namespace: "adi_s") { nodes { key value } }
            }
          }
        }
      }`,
      { h: handle },
    );

    const col = data.collectionByHandle;
    if (!col) {
      console.log(`skip missing collection: ${handle}`);
      continue;
    }

    console.log(`\n${col.title} (${handle})`);

    for (const p of col.products.nodes) {
      const price = p.variants.nodes[0]?.price;
      const cfp = p.metafields.nodes.find((m) => m.key === 'contact_for_price')?.value;
      console.log(`  ${p.title.slice(0, 55)} — ${price} | cfp=${cfp}`);

      if (!APPLY) continue;

      const r = await gql(
        `mutation($input: ProductInput!) {
          productUpdate(input: $input) { userErrors { message } }
        }`,
        {
          input: {
            id: p.id,
            metafields: [
              { namespace: 'adi_s', key: 'purchase_mode', type: 'single_line_text_field', value: 'priced' },
              { namespace: 'adi_s', key: 'contact_for_price', type: 'boolean', value: 'false' },
            ],
          },
        },
      );
      errCheck('productUpdate', r.productUpdate.userErrors);
    }
  }

  console.log('\nDone.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
