import { z } from 'zod/v4';
import { nullableOptional } from './_helpers.js';
import { SocialLink, SourceQuote, PageMood, ProductInput } from './shared.js';

/**
 * Input fed to the Research Agent. Derived from the validated InputDirectory.
 * [Decision 1.2, Story 3.1]
 */
export const ResearchInputSchema = z.object({
  artistName: z.string(),
  socialLinks: z.array(SocialLink),
  founderNotes: nullableOptional(z.string()),
  products: z.array(ProductInput),
});

/**
 * Design-language imagery candidate discovered by the Research Agent via web_search.
 * Used by the Render step to build the Lovable design reference.
 * Never flows to Content, QA, or Shopify payloads. [Decision 5 #5, Decision 1.2 amendment]
 */
export const DesignLanguageImageSchema = z.object({
  url: z.string().describe('Full URL to the image, including https://'),
  sourceDescription: z.string().describe(
    'Brief human description, e.g. "Artist portrait at studio, 2024"',
  ),
  citation: z.string().describe(
    'Source attribution, e.g. "Instagram @elenavoss" or "elenavoss.com/about"',
  ),
  rationale: z.string().describe('Why this image is relevant to the design language'),
  type: z.enum(['portrait', 'studio', 'work_in_situ', 'editorial', 'other']),
  confidence: z.number().min(0).max(1).describe(
    "Research Agent's confidence this image fits the artist's design language",
  ),
});

/**
 * Output schema for the Research Agent.
 * Structural fact-vs-inference separation: `verifiedFacts` = traceable to founder input
 * or quoted public sources; `inferredAnalysis` = Research Agent's own interpretation.
 * QA validates copy against `verifiedFacts` only. [Decision 1.2 #2, FR11–FR12]
 *
 * Also includes `groupingSuggestions` — non-binding hints the agent may emit
 * when it notices products that could be grouped into a series.
 * Mark controls grouping exclusively via product.yaml `group` field.
 * [Architecture Amendment Decision 1.2 #7]
 */
export const ResearchReportSchema = z.object({
  verifiedFacts: z
    .object({
      artistName: z.string(),
      publicSocialLinks: z.array(SocialLink),
      quotedFromArtist: z.array(SourceQuote),
      founderProvidedNotes: nullableOptional(z.string()),
    })
    .describe(
      'Facts traceable to founder input or quoted directly from public artist materials. NEVER add unverified items here. If a biographical detail cannot be sourced, omit it.',
    ),

  inferredAnalysis: z
    .object({
      visualStyle: z
        .array(z.string())
        .describe('Style keywords inferred from visual evidence.'),
      collectorAppeal: z
        .string()
        .describe('Your interpretation of who this work appeals to and why.'),
      pageMoodRecommendation: PageMood,
      designLanguageImagery: z
        .array(DesignLanguageImageSchema)
        .describe(
          'Web-search-discovered candidate images for Lovable design-language reference. Empty array if zero usable candidates.',
        ),
    })
    .describe(
      "Your analysis based on observed visual evidence. These are clearly interpretations, not factual claims about the artist.",
    ),

  dataConfidence: z.enum(['high', 'medium', 'low']),
  lowConfidenceReasons: nullableOptional(z.array(z.string())).describe(
    'Required when dataConfidence is medium or low. Specific gaps that limit the report.',
  ),

  groupingSuggestions: nullableOptional(
    z.array(
      z.object({
        productSlugs: z.array(z.string()),
        rationale: z.string().describe(
          'Why these products may belong together in a series collection.',
        ),
      }),
    ),
  ).describe(
    'Non-binding suggestions only. Mark controls grouping exclusively via product.yaml. Never auto-assign group values.',
  ),
});

export type ResearchInput = z.infer<typeof ResearchInputSchema>;
export type ResearchReport = z.infer<typeof ResearchReportSchema>;
