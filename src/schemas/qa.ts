import { z } from 'zod/v4';
import { BrandRulesSchema } from './brand-rules.js';
import { nullableOptional } from './_helpers.js';
import { ContentPackageSchema } from './content.js';
import { ProductInput } from './shared.js';

/**
 * Input to the QA Agent: the content package, brand rules, and founder-provided
 * product data. `founderProducts` is the authoritative ground truth for
 * per-product facts (dimensions, material, editionInfo, purchaseMode, price).
 * QA must treat these as verified and never flag them as fabrication.
 * [Story 5.1, Bug fix: founderProducts was missing from QA input]
 */
export const QAInputSchema = z.object({
  contentPackage: ContentPackageSchema,
  brandRules: BrandRulesSchema,
  founderProducts: z
    .array(ProductInput)
    .describe(
      'Founder-provided product data. Every field here is verified ground truth. ' +
      'QA must NOT flag material, dimensions, editionInfo, price, or purchaseMode ' +
      'drawn from these entries as fabrication.',
    ),
});

/**
 * A single QA finding. `target` uses JSONPath-like notation to identify the field.
 * [Decision 1.2, FR20–FR25]
 */
export const QAFinding = z.object({
  target: z
    .string()
    .describe(
      'JSONPath-like reference, e.g. "generatedCopy.products[0].description".',
    ),
  category: z.enum(['fabrication', 'tone', 'completeness', 'mode_consistency', 'other']),
  severity: z.enum(['info', 'warning', 'block']),
  message: z.string().describe('Actionable explanation of the issue.'),
  suggestedFix: nullableOptional(z.string()),
});

/**
 * QA Agent output.
 * `blocked` status means downstream pipeline MUST NOT proceed (exit code 2).
 * `warning` allows progression — warnings surface in CLI review summary.
 * `pass` means clean. [FR26–FR27, Decision 4 #7]
 */
export const QAReportSchema = z.object({
  status: z
    .enum(['pass', 'warning', 'blocked'])
    .describe(
      'pass: no issues. warning: issues exist but downstream may proceed. blocked: severity=block found, downstream MUST NOT proceed.',
    ),
  findings: z.array(QAFinding),
  summary: z
    .string()
    .describe('One-paragraph human-readable summary for the CLI review output.'),
});

export type QAInput = z.infer<typeof QAInputSchema>;
export type QAReport = z.infer<typeof QAReportSchema>;
