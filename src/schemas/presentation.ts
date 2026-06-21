import { z } from 'zod/v4';
import { nullableOptional } from './_helpers.js';
import { ProductInput } from './shared.js';
import { ResearchReportSchema } from './research.js';
import { DesignSystemSchema } from './design-system.js';

/** Tier A/B/C from guzmmelier-site/docs/design-system.md */
export const ArtistPageTier = z.enum(['standard', 'series', 'branded']);

export const PresentationConfidence = z.enum(['high', 'medium', 'low']);

export const SeriesGroupSchema = z.object({
  groupSlug: z.string().describe('Series slug from product.yaml group field or suggested handle'),
  displayLabel: z.string().describe('Human label for tabs/filters, e.g. "One Line"'),
  accentTreatment: z
    .enum(['neutral', 'subtle-accent-bar', 'custom-palette'])
    .describe('Visual treatment for this series on cards'),
  sortOrder: z.number().int().nonnegative(),
  productCount: z.number().int().nonnegative(),
});

export const ComparableGallerySchema = z.object({
  name: z.string(),
  url: z.string().describe('Public URL — gallery or artist page'),
  whatToBorrow: z.string().describe('Specific UX principle to adapt, not pixels to copy'),
  whatToAvoid: z.string(),
});

/**
 * Input for the Presentation Agent — runs after Research, before Content.
 * Grounded in design-system.yaml + research_report.json + founder product folders.
 */
export const PresentationInputSchema = z.object({
  artistName: z.string(),
  artistSlug: z.string(),
  research: ResearchReportSchema,
  products: z.array(ProductInput),
  designSystem: DesignSystemSchema,
});

/**
 * Structured UX/UI brief for guzmmelier-site implementation.
 * BMAD-aligned: design direction → patterns → Cursor handoff.
 * Does NOT modify copy or Shopify payloads.
 */
export const PresentationBriefSchema = z.object({
  meta: z.object({
    designSystemVersion: z.literal('1'),
    confidence: PresentationConfidence,
    executiveSummary: z
      .string()
      .describe('2–4 sentences: recommended tier, why, and the single most important layout decision'),
  }),

  templateRecommendation: z.object({
    tier: ArtistPageTier,
    reactComponent: z
      .string()
      .describe(
        'Target component: ArtistDetailGeneric | ArtistDetailSeries (new) | ArtistDetail (branded)',
      ),
    requiresBespokeImplementation: z.boolean(),
    rationale: z.string(),
    flagshipComparable: nullableOptional(z.string()).describe(
      'Existing site page to mirror, e.g. /artists/itzik-mevorah — null if standard only',
    ),
  }),

  layoutArchitecture: z.object({
    heroPattern: z.enum([
      'portrait-led',
      'work-led',
      'split-editorial',
      'minimal-name',
    ]),
    heroImageSource: z.enum([
      'artist-portrait',
      'flagship-work',
      'studio-atmosphere',
      'collection-image',
    ]),
    sectionSequence: z
      .array(z.string())
      .describe(
        'Ordered section IDs, e.g. hero, about, series-tabs, collection-grid, closing-cta',
      ),
    scrollBehavior: z.enum(['static', 'reveal-on-scroll']),
    spacingDensity: z.enum(['spacious', 'balanced']),
  }),

  collectionPresentation: z.object({
    mode: z.enum(['flat-grid', 'series-tabs', 'series-sections']),
    seriesGroups: z.array(SeriesGroupSchema),
    gridAspect: z.string().describe('Tailwind aspect ratio token, e.g. 4/5'),
    cardDensity: z.enum(['spacious', 'balanced']),
    emptySeriesCopy: z.string(),
  }),

  imageryRules: z.object({
    artworkFit: z.enum(['contain', 'cover']),
    portraitFit: z.enum(['contain', 'cover']),
    dominantOrientation: z.enum(['horizontal', 'vertical', 'mixed', 'unknown']),
    orientationNotes: z.string(),
    useArtworkImageComponent: z.literal(true),
  }),

  colorAndMood: z.object({
    paletteMode: z.enum(['gallery-neutral', 'artist-accent', 'research-derived']),
    accentColors: z.array(
      z.object({
        name: z.string(),
        value: z.string().describe('Hex or HSL reference'),
        usage: z.string(),
      }),
    ),
    moodKeywords: z.array(z.string()),
    avoidPatterns: z.array(z.string()),
  }),

  commerceUX: z.object({
    primaryMode: z.enum(['inquire-heavy', 'shoppable', 'mixed']),
    pricedCount: z.number().int().nonnegative(),
    inquireCount: z.number().int().nonnegative(),
    ctaPrimary: z.string(),
    ctaSecondary: nullableOptional(z.string()),
    priceDisplayRule: z.string(),
    inquireMailtoSubject: z.string(),
  }),

  editorialEnhancements: z.object({
    recommendedEyebrow: nullableOptional(z.string()),
    pullQuoteRecommended: z.boolean(),
    pullQuoteSource: nullableOptional(z.string()).describe(
      'Only if a verified quote exists in research — never invent',
    ),
    aboutSectionSource: z.enum(['shopify-description', 'generated-story-preview', 'minimal']),
  }),

  referenceInspiration: z.object({
    guzmmelierAnchors: z.array(z.string()).describe('Paths on live site, e.g. /store'),
    comparableGalleries: z.array(ComparableGallerySchema),
    designLanguageNotes: z.string().describe(
      'How research pageMoodRecommendation and designLanguageImagery inform this page',
    ),
  }),

  implementationHandoff: z.object({
    cursorBrief: z
      .string()
      .describe(
        'Markdown-ready implementation paragraph for Cursor on guzmmelier-site staging branch',
      ),
    componentsToCreateOrExtend: z.array(z.string()),
    metafieldsToVerify: z.array(z.string()),
    stagingChecklist: z.array(z.string()),
    estimatedEffort: z.enum(['minimal', 'moderate', 'substantial']),
  }),

  risks: z.array(
    z.object({
      risk: z.string(),
      mitigation: z.string(),
    }),
  ),
});

export type PresentationInput = z.infer<typeof PresentationInputSchema>;
export type PresentationBrief = z.infer<typeof PresentationBriefSchema>;
