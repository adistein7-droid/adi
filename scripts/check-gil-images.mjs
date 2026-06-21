const shop = process.env.SHOPIFY_STORE_DOMAIN;
const token = process.env.SHOPIFY_ADMIN_API_ACCESS_TOKEN;

async function gql(query, variables = {}) {
  const resp = await fetch(`https://${shop}/admin/api/2026-01/graphql.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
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
        id
        title
        handle
        status
        variants(first: 1) {
          nodes { id price compareAtPrice }
        }
        metafields(first: 10) {
          nodes { namespace key value }
        }
        media(first: 3) {
          nodes {
            ... on MediaImage {
              id
              image { url altText width height }
              status
            }
          }
        }
      }
    }
  }
}`);

for (const p of data.collectionByHandle?.products?.nodes ?? []) {
  const media = p.media?.nodes ?? [];
  const img = media[0]?.image;
  const price = p.variants?.nodes?.[0]?.price;
  const pm = p.metafields?.nodes?.find((m) => m.key === "purchase_mode")?.value;
  const cfp = p.metafields?.nodes?.find((m) => m.key === "contact_for_price")?.value;
  console.log("\n" + p.title);
  console.log("  slug metafield:", p.metafields?.nodes?.find((m) => m.key === "product_slug")?.value);
  console.log("  price:", price, "| purchase_mode:", pm, "| contact_for_price:", cfp);
  console.log("  media count:", media.length, "| status:", media[0]?.status ?? "none");
  if (img?.url) console.log("  url:", img.url.slice(0, 100));
  else console.log("  *** NO IMAGE ***");
}
