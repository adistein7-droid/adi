/**
 * Apply series tags + adi_s metafields from artist config.
 */

import { gql } from './shopify-admin.mjs';

function seriesKeyFromSlug(slug, pattern) {
  if (!slug || !pattern) return null;
  const re = new RegExp(pattern, 'i');
  const m = slug.match(re);
  return m?.[1]?.toLowerCase() ?? null;
}

function buildSeriesMap(seriesList) {
  const map = {};
  for (const s of seriesList ?? []) {
    map[s.key] = s;
  }
  return map;
}

export async function tagArtistSeries(cfg, apply = false) {
  const seriesMap = buildSeriesMap(cfg.series);
  if (!Object.keys(seriesMap).length) {
    console.log('No series defined — skipping tag step.');
    return { tagged: 0, skipped: 0 };
  }

  const data = await gql(
    `query($h: String!) {
      collectionByHandle(handle: $h) {
        products(first: 100) {
          nodes {
            id title tags
            metafields(first: 10, namespace: "adi_s") { nodes { key value } }
          }
        }
      }
    }`,
    { h: cfg.handle },
  );

  const products = data.collectionByHandle?.products?.nodes ?? [];
  let tagged = 0;
  let skipped = 0;

  for (const p of products) {
    const slug = p.metafields.nodes.find((m) => m.key === 'product_slug')?.value;
    const key = seriesKeyFromSlug(slug, cfg.slugSeriesPattern);
    if (!key || !seriesMap[key]) {
      console.log(`skip (no series in slug): ${p.title} [${slug ?? 'no slug'}]`);
      skipped++;
      continue;
    }

    const s = seriesMap[key];
    const tags = [
      ...new Set([...p.tags, s.tag, s.tagLabel, cfg.tags.artist, cfg.tags.display, cfg.tags.gallery]),
    ];
    console.log(`${slug} → ${s.label} (${s.handle})`);

    if (!apply) {
      tagged++;
      continue;
    }

    await gql(
      `mutation($input: ProductInput!) {
        productUpdate(input: $input) { userErrors { message } }
      }`,
      {
        input: {
          id: p.id,
          tags,
          metafields: [
            { namespace: 'adi_s', key: 'series', type: 'single_line_text_field', value: key },
            {
              namespace: 'adi_s',
              key: 'collection_series',
              type: 'single_line_text_field',
              value: s.handle,
            },
          ],
        },
      },
    );
    tagged++;
  }

  return { tagged, skipped };
}
