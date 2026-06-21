import { z } from 'zod/v4';

const TemplateTierSchema = z.object({
  component: z.string(),
  tier: z.enum(['A', 'B', 'C', 'commerce', 'pdp']),
  when: z.string(),
});

/**
 * Structured design system contract from `config/design-system.yaml`.
 * Mirrors guzmmelier-site/docs/design-system.md for agent consumption.
 */
export const DesignSystemSchema = z.object({
  version: z.literal('1'),
  galleryIdentity: z.object({
    name: z.string(),
    positioning: z.string(),
    emotionalTargets: z.array(z.string()).min(1),
    antiPatterns: z.array(z.string()),
  }),
  templates: z.object({
    standard: TemplateTierSchema,
    series: TemplateTierSchema,
    branded: TemplateTierSchema,
  }),
  imagery: z.object({
    artworkFit: z.enum(['contain', 'cover']),
    portraitFit: z.enum(['contain', 'cover']),
    artworkComponent: z.string(),
    defaultCardAspect: z.string(),
    storeCardAspect: z.string(),
    pdpAspect: z.string(),
    orientationRule: z.string(),
  }),
  layout: z.object({
    pageShell: z.string(),
    navOffset: z.string(),
    containers: z.object({
      wide: z.string(),
      narrow: z.string(),
    }),
    sectionSpacing: z.string(),
  }),
  typography: z.object({
    eyebrow: z.string(),
    pageTitle: z.string(),
    sectionTitle: z.string(),
  }),
  commerce: z.object({
    cta: z.object({
      addToCart: z.string(),
      inquirePdp: z.string(),
      inquireSection: z.string(),
      inquireCard: z.string(),
    }),
    priceOnRequest: z.string(),
    soldOutPdp: z.string(),
    soldCard: z.string(),
    inquireMechanism: z.string(),
  }),
  referencePages: z.array(
    z.object({
      path: z.string(),
      tier: z.string(),
      note: z.string(),
    }),
  ),
  brandedTierCriteria: z.array(z.string()),
  presentationAgent: z.object({
    peerGalleryResearch: z.boolean(),
    outputArtifacts: z.array(z.string()),
    pipelinePosition: z.string(),
  }),
});

export type DesignSystem = z.infer<typeof DesignSystemSchema>;
