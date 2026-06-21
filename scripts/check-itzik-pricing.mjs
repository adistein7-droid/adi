const shop = process.env.VITE_SHOPIFY_STORE_DOMAIN;
const token = process.env.VITE_SHOPIFY_STOREFRONT_TOKEN;

async function q(query) {
  const r = await fetch(`https://${shop}/api/2026-01/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Storefront-Access-Token': token },
    body: JSON.stringify({ query }),
  });
  return r.json();
}

for (const handle of ['itzik-mevorah-one-line', 'itzik-mevorah-color-portrait']) {
  const j = await q(`{
    collection(handle: "${handle}") {
      products(first: 5) {
        nodes {
          title handle
          priceRange { minVariantPrice { amount currencyCode } }
          metafields(identifiers: [
            {namespace:"adi_s", key:"contact_for_price"},
            {namespace:"adi_s", key:"purchase_mode"}
          ]) { key value }
        }
      }
    }
  }`);
  console.log('\n===', handle, '===');
  for (const p of j.data?.collection?.products?.nodes ?? []) {
    const mfs = Object.fromEntries((p.metafields ?? []).filter(Boolean).map((m) => [m.key, m.value]));
    console.log(p.title.slice(0, 50));
    console.log('  price:', p.priceRange.minVariantPrice.amount, p.priceRange.minVariantPrice.currencyCode);
    console.log('  contact_for_price:', mfs.contact_for_price ?? '(none)');
    console.log('  purchase_mode:', mfs.purchase_mode ?? '(none)');
  }
}
