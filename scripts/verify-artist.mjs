/**
 * Verify Shopify catalog health for an artist (images, tags, series, publish).
 *
 *   node --env-file=.env scripts/verify-artist.mjs <handle>
 *   node --env-file=.env scripts/verify-artist.mjs gil-ezra
 */

import { gql } from './lib/shopify-admin.mjs';
import { loadArtistConfig } from './lib/load-artist-config.mjs';

const handle = process.argv.slice(2).find((a) => !a.startsWith('-'));

if (!handle) {
  console.error('Usage: verify-artist.mjs <artist-handle>');
  process.exit(1);
}

function seriesKeyFromSlug(slug, pattern) {
  if (!slug || !pattern) return null;
  const re = new RegExp(pattern, 'i');
  const m = slug.match(re);
  return m?.[1]?.toLowerCase() ?? null;
}

async function main() {
  const cfg = await loadArtistConfig(handle);
  const issues = [];

  console.log(`=== VERIFY: ${cfg.displayName} (${cfg.handle}) ===\n`);

  const pubData = await gql(`{ publications(first: 20) { nodes { id name } } }`);
  const headless = pubData.publications.nodes.find((p) => /headless/i.test(p.name));
  if (!headless) issues.push('Headless publication not found');

  const colData = await gql(
    `query($h: String!) {
      collectionByHandle(handle: $h) {
        id title
        products(first: 100) {
          nodes {
            id title handle status tags
            variants(first: 1) { nodes { price } }
            metafields(first: 15, namespace: "adi_s") { nodes { key value } }
            media(first: 3) {
              nodes {
                ... on MediaImage { status image { url width height } }
              }
            }
            resourcePublications(first: 10) {
              nodes { publication { name } isPublished }
            }
          }
        }
      }
    }`,
    { h: cfg.handle },
  );

  const collection = colData.collectionByHandle;
  if (!collection) {
    console.error(`Collection "${cfg.handle}" not found in Shopify.`);
    process.exit(1);
  }

  const products = collection.products?.nodes ?? [];
  console.log(`Collection: ${collection.title} — ${products.length} product(s)\n`);

  const seriesMap = Object.fromEntries((cfg.series ?? []).map((s) => [s.key, s]));
  const expectedHandles = [cfg.handle, ...(cfg.series ?? []).map((s) => s.handle)];

  for (const p of products) {
    const mfs = Object.fromEntries(p.metafields.nodes.map((m) => [m.key, m.value]));
    const slug = mfs.product_slug ?? '';
    const media = p.media?.nodes ?? [];
    const img = media[0]?.image;
    const price = p.variants?.nodes?.[0]?.price;
    const publishedToHeadless = p.resourcePublications?.nodes?.some(
      (rp) => /headless/i.test(rp.publication?.name ?? '') && rp.isPublished,
    );

    console.log(`${p.title}`);
    console.log(`  slug: ${slug || '(missing)'}`);
    console.log(`  status: ${p.status} | price: ${price ?? '—'} ${cfg.commerce?.currency ?? ''}`);
    console.log(`  purchase_mode: ${mfs.purchase_mode ?? '—'} | contact_for_price: ${mfs.contact_for_price ?? '—'}`);

    if (!img?.url) {
      issues.push(`${p.title}: no hero image`);
      console.log('  image: *** MISSING ***');
    } else {
      console.log(`  image: ${img.width}x${img.height} (${media[0]?.status ?? '?'})`);
      if ((img.width ?? 0) > (cfg.images?.maxWidth ?? 2400) * 1.5) {
        issues.push(`${p.title}: image very wide (${img.width}px) — may fail processing`);
      }
    }

    if (!publishedToHeadless) {
      issues.push(`${p.title}: not published to Headless`);
      console.log('  publish: *** NOT ON HEADLESS ***');
    } else {
      console.log('  publish: Headless ✓');
    }

    const hasArtistTag = p.tags.includes(cfg.tags.artist) || p.tags.includes(cfg.tags.display);
    if (!hasArtistTag) {
      issues.push(`${p.title}: missing artist tag`);
      console.log(`  tags: *** missing ${cfg.tags.artist} ***`);
    } else {
      console.log(`  tags: ${p.tags.filter((t) => t.startsWith('series:') || t.includes('series')).join(', ') || '(no series tags)'}`);
    }

    if (cfg.series?.length) {
      const expectedKey = seriesKeyFromSlug(slug, cfg.slugSeriesPattern);
      const seriesMf = mfs.series;
      const collSeriesMf = mfs.collection_series;
      if (expectedKey) {
        const expected = seriesMap[expectedKey];
        const ok =
          seriesMf === expectedKey &&
          collSeriesMf === expected.handle &&
          p.tags.includes(expected.tag);
        if (!ok) {
          issues.push(`${p.title}: series mismatch (expected ${expectedKey})`);
          console.log(`  series: *** expected ${expectedKey} / ${expected.handle} ***`);
        } else {
          console.log(`  series: ${expected.label} ✓`);
        }
      }
    }

    console.log('');
  }

  // Collection handles sanity
  const allCols = await gql(`{ collections(first: 100) { nodes { handle } } }`);
  const found = expectedHandles.filter((h) =>
    allCols.collections.nodes.some((c) => c.handle === h),
  );
  const missingCols = expectedHandles.filter((h) => !found.includes(h));
  if (missingCols.length) {
    issues.push(`Missing collections: ${missingCols.join(', ')}`);
    console.log(`Collections missing: ${missingCols.join(', ')}`);
  } else {
    console.log(`Collections OK: ${found.join(', ')}`);
  }

  console.log('\n=== SUMMARY ===');
  if (issues.length === 0) {
    console.log('PASS — no issues found.');
    return;
  }
  console.log(`FAIL — ${issues.length} issue(s):`);
  for (const i of issues) console.log(`  • ${i}`);
  process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
