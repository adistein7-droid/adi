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

const HANDLES = ["itzik-mevorah", "gil-ezra", "gil-ezra-she"];

for (const handle of HANDLES) {
  const data = await gql(
    `query($h: String!) {
      collectionByHandle(handle: $h) {
        title
        resourcePublications(first: 10) {
          nodes { isPublished publication { name } }
        }
        products(first: 1) {
          nodes {
            title
            tags
            resourcePublications(first: 10) {
              nodes { isPublished publication { name } }
            }
          }
        }
      }
    }`,
    { h: handle },
  );
  const col = data.collectionByHandle;
  console.log(`\n=== ${handle} ===`);
  if (!col) {
    console.log("NOT FOUND");
    continue;
  }
  console.log("Collection pubs:");
  for (const n of col.resourcePublications.nodes) {
    console.log(`  ${n.isPublished ? "✓" : "✗"} ${n.publication.name}`);
  }
  const p = col.products.nodes[0];
  if (p) {
    console.log(`Sample product: ${p.title}`);
    console.log(`Tags: ${p.tags.join(", ")}`);
    console.log("Product pubs:");
    for (const n of p.resourcePublications.nodes) {
      console.log(`  ${n.isPublished ? "✓" : "✗"} ${n.publication.name}`);
    }
  }
}
