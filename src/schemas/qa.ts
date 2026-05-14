import { z } from 'zod/v4';
import { nullableOptional } from './_helpers.js';
import { ContentPackageSchema } from './content.js';

/**
 * Input to the QA Agent: the content package plus brand rules.
 * [Decision 1.2, Story 5.1]
 */
export const QAInputSchema = z.object({
  contentPackage: ContentPackageSchema,
  brandRules: z.object({
    voicePrinciples: z.array(z.string()),
    bannedPhrases: z.array(z.string()),
    requiredCapabilities: z.array(z.string()),
  }),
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
