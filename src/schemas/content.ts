import { z } from 'zod/v4';
import { ProductCopy, SEOFields, ProductInput } from './shared.js';
import { ResearchReportSchema } from './research.js';

/**
 * Input for the Content Agent: the Research report plus founder-provided product data.
 * [Decision 1.2, Story 4.2]
 */
export const ContentInputSchema = z.object({
  research: ResearchReportSchema,
  founderInput: z.object({
    artistName: z.string(),
    products: z.array(ProductInput),
  }),
});

/**
 * Output of the Content Agent.
 * `factSources` is a verbatim pass-through of Research output — NEVER modified.
 * `generatedCopy` is new content the agent writes, bounded by factSources.
 * QA validates by scanning generatedCopy claims against factSources.verifiedFacts.
 * [Decision 1.2 #2, FR13–FR19]
 */
export const ContentPackageSchema = z.object({
  factSources: z
    .object({
      verifiedFacts: ResearchReportSchema.shape.verifiedFacts,
      inferredAnalysis: ResearchReportSchema.shape.inferredAnalysis,
    })
    .describe(
      'Pass-through from Research. NEVER modify these fields. Reference only when generating copy.',
    ),

  generatedCopy: z
    .object({
      artistStory: z
        .string()
        .describe(
          'Premium gallery voice. 2–4 paragraphs. Every factual claim must trace to factSources.verifiedFacts. Never invent exhibitions, awards, or biographical details. If specific facts are sparse, write around them with style/medium analysis from factSources.inferredAnalysis (clearly framed as interpretation).',
        ),
      artistShortBio: z
        .string()
        .describe('1–2 sentences. Same fact-discipline as artistStory.'),
      products: z.array(ProductCopy),
      artistSeo: SEOFields,
    })
    .describe(
      'Generated marketing copy. Every factual claim about the artist (biography, exhibitions, materials, dimensions, edition counts) MUST be supported by factSources.verifiedFacts. Inferences from factSources.inferredAnalysis must be framed as interpretation, not fact.',
    ),
});

export type ContentInput = z.infer<typeof ContentInputSchema>;
export type ContentPackage = z.infer<typeof ContentPackageSchema>;
