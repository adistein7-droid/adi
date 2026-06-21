/**
 * TubeFace → price 0 in Shopify, contact_for_price on site.
 *
 *   node --env-file=.env scripts/fix-tubeface-inquire.mjs [--apply]
 */

import { gql, errCheck } from './lib/shopify-admin.mjs';

const APPLY = process.argv.includes('--apply');
const COLLECTION = 'itzik-mevorah-tubeface';
const PRICE = '0.00';

async function main() {
  console.log(APPLY ? '=== FIX TUBEFACE INQUIRE PRICING (APPLY) ===' : '=== DRY RUN ===');

  const data = await gql(
    `query($h: String!) {
      collectionByHandle(handle: $h) {
        title
        products(first: 50) {
          nodes {
            id title tags
            variants(first: 1) { nodes { id price availableForSale } }
            metafields(first: 5, namespace: "adi_s") { nodes { key value } }
          }
        }
      }
    }`,
    { h: COLLECTION },
  );

  const col = data.collectionByHandle;
  if (!col) {
    console.error(`Collection not found: ${COLLECTION}`);
    process.exit(1);
  }

  console.log(`${col.title} — ${col.products.nodes.length} product(s)\n`);

  for (const p of col.products.nodes) {
    const variant = p.variants.nodes[0];
    const cfp = p.metafields.nodes.find((m) => m.key === 'contact_for_price')?.value;
    console.log(`  ${p.title.slice(0, 55)}`);
    console.log(`    price: ${variant?.price ?? '?'} → ${PRICE} | cfp: ${cfp} → true | available: ${variant?.availableForSale}`);

    if (!APPLY) continue;

    await gql(
      `mutation($input: ProductInput!) {
        productUpdate(input: $input) { userErrors { message } }
      }`,
      {
        input: {
          id: p.id,
          tags: [...new Set([...p.tags, 'TubeFace', 'artist:itzik-mevorah', 'Guzmmelier'])],
          metafields: [
            {
              namespace: 'adi_s',
              key: 'purchase_mode',
              type: 'single_line_text_field',
              value: 'contact_for_price',
            },
            { namespace: 'adi_s', key: 'contact_for_price', type: 'boolean', value: 'true' },
          ],
        },
      },
    );

    if (variant?.id) {
      const r = await gql(
        `mutation($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
          productVariantsBulkUpdate(productId: $productId, variants: $variants) {
            userErrors { message }
          }
        }`,
        { productId: p.id, variants: [{ id: variant.id, price: PRICE }] },
      );
      errCheck('productVariantsBulkUpdate', r.productVariantsBulkUpdate.userErrors);
    }
  }

  console.log('\nDone.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
