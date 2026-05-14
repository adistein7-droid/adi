import { z } from 'zod/v4';

/**
 * Brand voice and QA evaluation rules from `config/brand-rules.yaml`.
 * [Story 4.1, Decision 3]
 */
export const BrandRulesSchema = z.object({
  voicePrinciples: z.array(z.string()).min(1),
  bannedPhrases: z.array(z.string()),
  requiredCapabilities: z.array(z.string()),
});

export type BrandRules = z.infer<typeof BrandRulesSchema>;
