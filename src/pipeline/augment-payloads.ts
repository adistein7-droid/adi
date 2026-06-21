import type { ShopifyPayloads } from '../schemas/shopify.js';
import type { ContentPackage } from '../schemas/content.js';
import type { ResearchReport } from '../schemas/research.js';

type Metafield = ShopifyPayloads['products'][number]['metafields'][number];

export interface AugmentDeps {
  contentPackage: ContentPackage;
  researchReport: ResearchReport;
  /** Metafield namespace, e.g. "adi_s". */
  namespace: string;
}

/** Upsert metafields by `${namespace}.${key}` — additions win over existing. */
function upsert(existing: Metafield[], additions: Metafield[]): Metafield[] {
  const map = new Map<string, Metafield>();
  for (const m of existing) map.set(`${m.namespace}.${m.key}`, m);
  for (const m of additions) map.set(`${m.namespace}.${m.key}`, m);
  return [...map.values()];
}

/**
 * Deterministically enrich Shopify payloads with the full artist contract that
 * the headless site reads. These structured fields (social links, palette, mood,
 * flags) are computed from verified research/content data rather than left to the
 * LLM executor, guaranteeing the site always gets well-formed JSON/booleans.
 *
 * Adds — to the artist collection:
 *   is_artist (boolean), short_bio (text), social_links (json),
 *   palette (json), mood_keywords (json)
 * Adds — to each product:
 *   contact_for_price (boolean)
 *
 * [Headless Shopify spec §4]
 */
export function augmentShopifyPayloads(
  payloads: ShopifyPayloads,
  deps: AugmentDeps,
): ShopifyPayloads {
  const { contentPackage, researchReport, namespace } = deps;
  const analysis = researchReport.inferredAnalysis;
  const verified = researchReport.verifiedFacts;

  const shortBio = contentPackage.generatedCopy.artistShortBio ?? '';
  const social = verified.publicSocialLinks ?? [];
  const palette = analysis.pageMoodRecommendation?.palette ?? [];
  const mood = analysis.pageMoodRecommendation?.moodKeywords ?? [];

  const artistMetafields = upsert(payloads.artistCollection.metafields, [
    { namespace, key: 'is_artist', type: 'boolean', value: 'true' },
    { namespace, key: 'short_bio', type: 'multi_line_text_field', value: shortBio },
    { namespace, key: 'social_links', type: 'json', value: JSON.stringify(social) },
    { namespace, key: 'palette', type: 'json', value: JSON.stringify(palette) },
    { namespace, key: 'mood_keywords', type: 'json', value: JSON.stringify(mood) },
  ]);

  const products = payloads.products.map((p) => ({
    ...p,
    metafields: upsert(p.metafields, [
      {
        namespace,
        key: 'contact_for_price',
        type: 'boolean',
        value: String(p.purchaseMode === 'contact_for_price'),
      },
    ]),
  }));

  return {
    ...payloads,
    artistCollection: { ...payloads.artistCollection, metafields: artistMetafields },
    products,
  };
}
